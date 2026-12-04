// Finds out which device is connected and whether it is on Wi-Fi: reads the serial lines and
// asks with %INFO: (and Improv for firmware without %INFO:) until the IP address is known.
// No React here; components read getState() through useSyncExternalStore.
import { parseBanner } from './ambiCommands.js'

// DeviceType of the %info: answer (AMBIBACK_NAME) -> ESP32_DEVICE_TYPE name
const TYPE_TO_DEFINE = {
  AmbiBack_Cam_wr_Controller: 'ESP32_WROOVER_CAM',
  AmbiBack_Cam_tt_Controller: 'ESP32_TTGO_CAM',
  AmbiBack_Cam_tm_Controller: 'ESP32_TTGO_CAM_MIC',
  AmbiBack_Cam_pl_Controller: 'ESP32_TTGO_CAM_PLUS',
  AmbiBack_Cam_jr_Controller: 'ESP32_TTGO_CAM_JOURNAL',
  AmbiBack_Cam_m5_Controller: 'ESP32_M5ST_CAM',
  AmbiBack_Cam_5x_Controller: 'ESP32_M5ST_CAM_X',
  AmbiBack_Cam_5tx_Controller: 'ESP32_M5ST_CAM_TIMER_X',
  AmbiBack_Cam_5s3_Controller: 'ESP32_M5ST_CAMS3_5MP',
  AmbiBack_Pc_M5AL_Controller: 'ESP32_M5ST_ATOMLITE',
  AmbiBack_Pc_M5AX_Controller: 'ESP32_M5ST_ATOMMATRIX',
  AmbiBack_Pc_Controller: 'ESP32_NAKED',
  AmbiBack_Bridge_Controller: 'ESP32_BRIDGE',
  AmbiBack_Led_M5A1_Controller: 'ESP32_AMBIBACK_LEDV1',
}

const EMPTY = {
  phase: 'idle', // idle | asking | offline | online | silent
  version: null,
  buildId: null,
  define: null,
  name: null,
  id: null,
  mac: null,
  ip: null,
}

const FIRST_DELAY = 300
const POLL_FAST = 3000
const POLL_SLOW = 15000
const POLL_ONLINE = 30000 // notices when the Wi-Fi connection is gone
const FAST_POLLS = 20
const SILENT_AFTER = 4

export function validIp(text) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text || '')
  if (!m || m.slice(1).some((n) => Number(n) > 255) || m[1] === '0') return null
  return text
}

const INFO_FIELD = /^\s*"(\w+)"\s*:\s*"(.*)",?\s*$/

export class DeviceMonitor {
  // ask(attempt) sends the questions to the device and may return a promise.
  constructor(ask, timers = { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) }) {
    this.ask = ask
    this.timers = timers
    this.state = EMPTY
    this.listeners = new Set()
    this.bootWaiters = new Set()
    this.running = false
    this.info = null // fields of a %info: answer being received
    this.subscribe = (fn) => {
      this.listeners.add(fn)
      return () => this.listeners.delete(fn)
    }
    this.getState = () => this.state
  }

  set(patch) {
    if (Object.keys(patch).every((k) => this.state[k] === patch[k])) return
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn()
  }

  start() {
    this.stopTimer()
    this.running = true
    this.polls = 0
    this.unanswered = 0
    this.info = null
    this.set({ ...EMPTY, phase: 'asking' })
    this.schedule(FIRST_DELAY)
  }

  stop() {
    this.stopTimer()
    this.running = false
    this.info = null
    this.set(EMPTY)
  }

  // Ask again now, for example after the Wi-Fi settings changed.
  refresh() {
    if (!this.running) return
    this.polls = 0
    this.unanswered = 0
    this.set({ ip: null, phase: 'asking' })
    this.schedule(FIRST_DELAY)
  }

  stopTimer() {
    if (this.timer) this.timers.clear(this.timer)
    this.timer = null
  }

  schedule(ms) {
    this.stopTimer()
    this.timer = this.timers.set(() => this.poll(), ms)
  }

  poll() {
    this.timer = null
    if (!this.running) return
    if (this.unanswered >= SILENT_AFTER && !this.state.ip) this.set({ phase: 'silent' })
    this.polls++
    this.unanswered++
    this.info = null
    Promise.resolve(this.ask(this.unanswered)).catch(() => {})
    this.schedule(this.state.ip && this.state.define ? POLL_ONLINE : this.polls < FAST_POLLS ? POLL_FAST : POLL_SLOW)
  }

  gotIp(ip) {
    const good = validIp(ip)
    if (good) {
      this.set({ ip: good, phase: 'online' })
      // The log may tell the IP before the device answered which type it is: keep asking then.
      if (this.running && this.state.define) this.schedule(POLL_ONLINE)
    } else this.set({ ip: null, phase: 'offline' })
  }

  // Answer of the Improv client
  gotImprov({ version, name, url, state }) {
    if (!this.running) return
    this.unanswered = 0
    if (version) this.set({ version })
    if (name) this.set({ name })
    if (url) {
      const m = /^https?:\/\/([\d.]+)/.exec(url)
      if (m) this.gotIp(m[1])
    } else if (state !== undefined) this.gotIp(null)
  }

  booted() {
    this.polls = 0
    this.unanswered = 0
    this.info = null
    this.set({ ip: null, phase: 'asking' })
    if (this.running) this.schedule(POLL_FAST)
    for (const fn of [...this.bootWaiters]) fn(true)
  }

  // Resolves true when the device starts again, false when it did not within ms.
  waitForBoot(ms) {
    return new Promise((resolve) => {
      const done = (v) => {
        this.timers.clear(timer)
        this.bootWaiters.delete(done)
        resolve(v)
      }
      const timer = this.timers.set(() => done(false), ms)
      this.bootWaiters.add(done)
    })
  }

  // Returns true when the line belongs to an answer to our question and need not be shown.
  feedLine(line) {
    const banner = parseBanner(line)
    if (banner) {
      this.set({ version: banner.version, buildId: banner.buildId, define: banner.define })
      this.booted()
      return false
    }
    if (/^rst:0x[0-9a-f]+ \(/i.test(line.trim())) {
      this.booted()
      return false
    }
    if (/%info:\s*\{/.test(line)) {
      this.info = {}
      return true
    }
    if (this.info) {
      const m = INFO_FIELD.exec(line)
      if (m) {
        this.info[m[1]] = m[2]
        if (m[1] === 'Finished') this.finishInfo()
        return true
      }
    }
    if (/^\s*\}\s*$/.test(line) && this.infoTail) {
      this.infoTail = false
      return true
    }
    const ip = /Got IP: ([\d.]+)/.exec(line)
    if (ip) this.gotIp(ip[1])
    else if (/Lost IP|STA Disconnected/i.test(line) && this.state.ip) this.refresh()
    return false
  }

  finishInfo() {
    const i = this.info
    this.info = null
    this.infoTail = true
    if (!this.running || !i.DeviceType) return
    this.unanswered = 0
    const define = TYPE_TO_DEFINE[i.DeviceType] || this.state.define
    // Another firmware than the banner said: its build ID no longer applies.
    const same = define === this.state.define && i.DeviceVersion === this.state.version
    this.set({
      define,
      version: i.DeviceVersion || this.state.version,
      buildId: same ? this.state.buildId : null,
      name: i.DeviceName || null,
      id: i.DeviceID || null,
      mac: i.DeviceMAC || null,
    })
    this.gotIp(i.DeviceIP)
  }
}

