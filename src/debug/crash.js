// Collects the lines of an ESP32 crash from the serial log and turns them into a readable report.
import { extractAddresses, formatAddr, isCodeAddress, resolve } from './backtrace.js'

const START_RE =
  /Guru Meditation Error|abort\(\) was called|assert failed:|assertion ".*" failed|stack overflow in task|Stack smashing protect failure|Task watchdog got triggered|Brownout detector was triggered|CORRUPT HEAP|\*\*\*ERROR\*\*\*/i
const END_RE = /^Rebooting\.\.\.|^rst:0x|\[AmbiBack\] version=/
const MAX_LINES = 120
const MAX_CRASHES = 20

// What happened, as a key for the translated text.
export function crashKind(text) {
  if (/stack overflow|Stack canary/i.test(text)) return 'stack'
  if (/Stack smashing|CORRUPT HEAP/i.test(text)) return 'corrupt'
  if (/Task watchdog|Interrupt wdt|wdt timeout/i.test(text)) return 'watchdog'
  if (/Brownout/i.test(text)) return 'brownout'
  if (/LoadProhibited|StoreProhibited/i.test(text)) return 'memory'
  if (/IllegalInstruction|InstrFetchProhibited|Cache disabled/i.test(text)) return 'instruction'
  if (/IntegerDivideByZero/i.test(text)) return 'divide'
  if (/abort\(\)|assert/i.test(text)) return 'abort'
  return 'other'
}

export class CrashCollector {
  constructor() {
    this.crashes = []
    this.current = null
    this.nextId = 1
    this.context = null // { symbols, version, buildId, define } of the running firmware
    this.listeners = new Set()
    this.subscribe = (fn) => {
      this.listeners.add(fn)
      return () => this.listeners.delete(fn)
    }
    this.getCrashes = () => this.crashes
  }

  emit() {
    this.crashes = [...this.crashes]
    for (const fn of this.listeners) fn()
  }

  // Firmware information. A crash keeps the firmware it happened on, also after a new flash;
  // crashes without it are completed when the device reports it after its restart.
  // force: symbols chosen by hand replace the ones of every crash.
  setContext(context, force = false) {
    this.context = context
    if (!context) {
      // New firmware is being installed: older crashes must not be decoded with its symbols.
      this.crashes = this.crashes.map((c) => (c.context ? c : { ...c, context: {} }))
      this.current = null
      this.emit()
      return
    }
    let changed = false
    this.crashes = this.crashes.map((c) => {
      if (!force && c.context && c.context.symbols) return c
      if (!force && c.context && !sameFirmware(c.context, context)) return c
      changed = true
      return { ...c, context: force && c.context && c.context.buildId ? { ...c.context, symbols: context.symbols } : context }
    })
    if (changed) {
      if (this.current) this.current = this.crashes.find((c) => c.id === this.current.id) || null
      this.emit()
    }
  }

  clear() {
    this.crashes = []
    this.current = null
    this.emit()
  }

  feedLine(line) {
    const text = line.trim()
    if (this.current && END_RE.test(text)) {
      this.current = null
      return
    }
    // A watchdog message without a reset may be followed by a real crash.
    if (this.current && /Task watchdog/i.test(this.current.reason) && /Guru Meditation/.test(text)) this.current = null
    if (!this.current) {
      if (!START_RE.test(text)) return
      this.current = { id: this.nextId++, time: new Date(), reason: text, lines: [], addresses: [], context: this.context, done: false }
      this.crashes = [...this.crashes.slice(-(MAX_CRASHES - 1)), this.current]
    }
    const c = this.current
    const afterTrace = c.addresses.length > 0 && !/^Backtrace:/i.test(text)
    // After the backtrace only its footer belongs to the crash; debug output may follow right away.
    if (afterTrace && text && !/^ELF file SHA256|CORRUPTED/i.test(text)) {
      this.current = null
      if (START_RE.test(text)) this.feedLine(line)
      return
    }
    const next = { ...c, lines: text ? [...c.lines, text] : c.lines }
    if (/^Backtrace:/i.test(text)) next.addresses = [...c.addresses, ...extractAddresses(text)]
    this.crashes = this.crashes.map((x) => (x.id === c.id ? next : x))
    this.current = next.lines.length >= MAX_LINES || /^ELF file SHA256/i.test(text) ? null : next
    this.emit()
  }
}

function sameFirmware(a, b) {
  return a.version === b.version && a.define === b.define && (!a.buildId || !b.buildId || a.buildId === b.buildId)
}

// Stack frames, innermost first.
export function crashFrames(crash) {
  const map = crash.context && crash.context.symbols
  return crash.addresses
    .filter(isCodeAddress)
    .map((addr) => resolve(map, addr))
}

// PC and friends from the register dump.
export function crashFacts(crash) {
  const all = crash.lines.join('\n')
  const core = /Core\s+(\d)\s+panic/.exec(all)
  const cause = /\(([A-Za-z ]+)\)\. Exception was unhandled/.exec(all)
  const addr = /EXCVADDR\s*:\s*(0x[0-9a-f]+)/i.exec(all)
  const task = /stack overflow in task (\S+)/i.exec(all) || /watchpoint triggered \(([^)]+)\)/i.exec(all)
  return {
    kind: crashKind(all),
    core: core ? core[1] : null,
    cause: cause ? cause[1].trim() : null,
    address: addr ? addr[1] : null,
    task: task ? task[1] : null,
  }
}

// Are the names sure to belong to the running build?
export function symbolTrust(crash) {
  const c = crash.context
  if (!c || !c.symbols) return 'none'
  if (!c.buildId) return 'unconfirmed'
  return c.buildId === c.symbols.buildId ? 'exact' : 'mismatch'
}

// Plain text for copying into a bug report.
export function crashText(crash) {
  const c = crash.context || {}
  const frames = crashFrames(crash)
  const trust = symbolTrust(crash)
  return [
    'AmbiBack crash report',
    `Time: ${crash.time.toISOString()}`,
    `Firmware: ${c.version || 'unknown'}, device ${c.define || 'unknown'}, build ${c.buildId || 'unknown'}`,
    `Reason: ${crash.reason}`,
    trust === 'mismatch' ? 'WARNING: symbols are from another build, names may be wrong' : null,
    trust === 'unconfirmed' ? 'Note: build ID not seen, names may be wrong' : null,
    '',
    'Stack (innermost first):',
    ...frames.map(
      (f, i) =>
        `#${i} ${formatAddr(f.addr)} ${f.sym ? `${f.sym.name} +0x${f.sym.offset.toString(16)}` : '??'}${f.location ? ` ${f.exact ? 'at' : 'in function starting at'} ${f.location}` : ''}`
    ),
    '',
    'Raw output:',
    ...crash.lines,
  ]
    .filter((x) => x !== null)
    .join('\n')
}
