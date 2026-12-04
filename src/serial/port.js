// One Web Serial port shared by all features. Only one owner reads at a time:
// the session's own read loop, or esptool-js while flashing (withPortReleased).

// USB-to-serial bridges found on ESP32 boards, plus Espressif native USB.
export const USB_FILTERS = [
  { usbVendorId: 0x10c4 }, // Silicon Labs CP210x
  { usbVendorId: 0x1a86 }, // WCH CH340/CH9102
  { usbVendorId: 0x0403 }, // FTDI
  { usbVendorId: 0x303a }, // Espressif
]

export const isWebSerialSupported = () => typeof navigator !== 'undefined' && 'serial' in navigator

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export class StepTimeoutError extends Error {
  name = 'StepTimeoutError'
}

// Web Serial calls can wait forever (a stream that stays locked, a USB driver that does not answer).
// Rejects with StepTimeoutError after ms; the original call keeps running in the background.
export function withTimeout(promise, ms, what) {
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new StepTimeoutError(`${what}: no result after ${ms / 1000} s`)), ms)
  })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

// Time limits of the steps after flashing
export const RELEASE_STEP_MS = 3000
export const REOPEN_STEP_MS = 5000
export const RESET_STEP_MS = 3000

export class SerialSession {
  constructor(wait = sleep) {
    this.sleep = wait
    this.reopenStepMs = REOPEN_STEP_MS
    this.resetStepMs = RESET_STEP_MS
    this.port = null
    this.baud = 115200
    this.isOpen = false
    this.busy = false // another owner has the port (withPortReleased)
    this.reader = null
    this.readLoopDone = null
    this.dataListeners = new Set()
    this.stateListeners = new Set()
  }

  onData(fn) {
    this.dataListeners.add(fn)
    return () => this.dataListeners.delete(fn)
  }

  onState(fn) {
    this.stateListeners.add(fn)
    return () => this.stateListeners.delete(fn)
  }

  emitState(extra = {}) {
    const info = this.port ? this.port.getInfo() : null
    const state = { hasPort: !!this.port, isOpen: this.isOpen, baud: this.baud, busy: this.busy, info, ...extra }
    for (const fn of this.stateListeners) fn(state)
  }

  async requestPort() {
    const port = await navigator.serial.requestPort({ filters: USB_FILTERS })
    if (this.port && this.port !== port) await this.forget()
    this.port = port
    this.emitState()
    return port
  }

  async ensurePort() {
    if (!this.port) await this.requestPort()
    return this.port
  }

  async open(baud = this.baud) {
    if (this.busy) throw new Error('The port is busy')
    await this.openNow(baud)
  }

  async openNow(baud) {
    await this.ensurePort()
    if (this.isOpen) {
      if (baud === this.baud) return
      await this.close()
    }
    await this.readLoopDone // may still be releasing a lost device
    this.baud = baud
    await this.port.open({ baudRate: baud, bufferSize: 8192 })
    this.isOpen = true
    this.busy = false
    this.readLoopDone = this.readLoop()
    this.emitState()
  }

  async readLoop() {
    while (this.isOpen && this.port && this.port.readable) {
      this.reader = this.port.readable.getReader()
      try {
        for (;;) {
          const { value, done } = await this.reader.read()
          if (done) break
          if (value && value.length) for (const fn of this.dataListeners) fn(value)
        }
      } catch (err) {
        // Framing/parity errors are recoverable; a lost device is not.
        if (err && err.name === 'NetworkError') break
      } finally {
        this.reader.releaseLock()
        this.reader = null
      }
    }
    // Not stopped by close(): the device is gone. Release the port, else it cannot be opened again.
    if (this.isOpen) {
      this.isOpen = false
      await this.port?.close().catch(() => {})
      this.emitState({ error: 'disconnected' })
    }
  }

  async close() {
    if (!this.port || !this.isOpen) {
      await this.readLoopDone
      return
    }
    this.isOpen = false
    try {
      if (this.reader) await this.reader.cancel()
    } catch {
      /* already closed */
    }
    await this.readLoopDone
    try {
      await this.port.close()
    } catch {
      /* already closed */
    }
    this.emitState()
  }

  async forget() {
    const port = this.port
    await this.close()
    if (this.port === port) this.port = null
    this.emitState()
  }

  async write(bytes) {
    // One writer at a time: the status questions and a user command may overlap.
    const run = (this.writing || Promise.resolve()).then(() => this.writeNow(bytes))
    this.writing = run.catch(() => {})
    return run
  }

  async writeNow(bytes) {
    if (!this.isOpen) throw new Error('Port is not open')
    const writer = this.port.writable.getWriter()
    try {
      await writer.write(bytes)
    } finally {
      writer.releaseLock()
    }
  }

  // Reset into the normal firmware (EN low pulse with IO0 high) on boards with the
  // usual DTR/RTS auto-reset circuit.
  async hardReset() {
    if (!this.isOpen) await this.open()
    await this.port.setSignals({ dataTerminalReady: false, requestToSend: true })
    await this.sleep(120)
    await this.port.setSignals({ dataTerminalReady: false, requestToSend: false })
  }

  // Opens the port again after another owner used it. Windows may need a moment to release it, and
  // some boards drop off the USB bus on a reset: then the port comes back as a new object.
  async reopen(baud, info, tries = 20) {
    for (let i = 0; ; i++) {
      try {
        await this.findPort(info)
        await withTimeout(this.openNow(baud), this.reopenStepMs, 'Opening the port')
        return
      } catch (err) {
        if (i + 1 >= tries) throw err
        // Still open on the browser side, although its owner is done with it
        if (err && err.name === 'InvalidStateError' && this.port) await this.port.close().catch(() => {})
        await this.sleep(500)
      }
    }
  }

  async findPort(info) {
    if (this.port && this.port.connected !== false) return
    const ports = await navigator.serial.getPorts()
    const same = ports.filter((p) => {
      const i = p.getInfo()
      return p.connected !== false && i.usbVendorId === info.usbVendorId && i.usbProductId === info.usbProductId
    })
    // With two boards of the same kind it is not clear which one it is.
    if (same.length !== 1) throw new Error('The device is not connected')
    this.port = same[0]
  }

  // Close our reader, let fn use the raw port (esptool-js opens it itself), then reopen.
  // With reset the device starts again while we are already listening, so nothing is missed;
  // beforeReset is called right before that. log(text) reports each step, so a hanging step shows
  // in the install log.
  async withPortReleased(fn, { baud = 115200, reset = false, beforeReset, log = () => {} } = {}) {
    await this.ensurePort()
    const info = this.port.getInfo()
    await this.close()
    this.busy = true
    this.emitState()
    let ok = false
    this.reopenError = null
    try {
      const result = await fn(this.port)
      ok = true
      return result
    } finally {
      try {
        // After a failure do not keep the user waiting for the error message.
        if (ok) log('Opening the port again')
        await this.reopen(baud, info, ok ? 20 : 4)
        if (ok && reset) {
          log('Port open, restarting the device')
          beforeReset?.()
          await withTimeout(this.hardReset(), this.resetStepMs, 'Restarting the device')
          log('Restart sent')
        }
      } catch (err) {
        this.reopenError = err // shown in the install log
        this.busy = false
        this.emitState({ error: 'reopen' })
      }
    }
  }
}
