import { ESPLoader, Transport } from 'esptool-js'
import { RELEASE_STEP_MS, StepTimeoutError, withTimeout } from './port.js'

// Lower speeds to try when the high upload speed fails (bad cable, slow USB bridge).
const FALLBACK_BAUDS = [460800, 115200]

// Speed of the ESP32 ROM: needs no second opening of the port.
export const ROM_BAUD = 115200
const WAIT_MS = 60000

export class BootModeError extends Error {}

// esptool-js CHIP_NAME of the board must match the chip of the firmware (manifest device.chip,
// "ESP32" or "ESP32-S3"; manifests before 0.5.235 have no chip: classic ESP32).
// Returns the error text, or null when they match.
export function chipMismatch(boardChip, firmwareChip = 'ESP32') {
  if (!boardChip || boardChip === firmwareChip) return null
  return `This firmware is for the ${firmwareChip === 'ESP32' ? 'classic ESP32' : firmwareChip}, but the board is a ${boardChip}.`
}
export class BaudChangeError extends Error {}

// Web Serial cannot change the speed of an open port. esptool-js closes and reopens it, which
// restarts boards whose DTR/RTS lines change then. esptool-js would reconnect right away, but a
// board without automatic boot mode needs its buttons again: let flashDevice() handle that.
export class Loader extends ESPLoader {
  waitMs = 0 // how long to wait for the user to press the buttons
  onWait = () => {} // (true) press the buttons now, (false) done

  async connect(mode, attempts, detecting = true) {
    // Only changeBaud() connects without detecting the chip.
    if (!detecting) throw new BaudChangeError('The board restarted when the speed was changed')
    this.tries = 0
    this.automatic = attempts
    this.deadline = Date.now() + this.waitMs
    await super.connect(mode, this.waitMs ? Infinity : attempts, detecting)
    if (this.tries > attempts) this.onWait(false)
  }

  async _connectAttempt(mode, resetStrategy) {
    const waiting = this.waitMs > 0 && this.tries >= this.automatic
    if (waiting && Date.now() > this.deadline) throw new BootModeError('The ESP32 did not enter the flash mode')
    if (waiting && this.tries === this.automatic) this.onWait(true)
    this.tries++
    // While the user presses the buttons, a reset by us would end the flash mode again.
    return super._connectAttempt(mode, waiting ? null : resetStrategy)
  }
}

/**
 * Write all parts of one device image.
 * @param {SerialPort} port  closed port (esptool-js opens it)
 * @param {object} opts { parts: [{address, data, name}], chip, baud, flashMode, flashFreq, eraseAll, log, progress, onWait, onSlow }
 *   onWait(true/false) the user has to press the buttons; onSlow() the board cannot change the speed
 *   progress(fraction 0..1, label)
 */
export async function flashDevice(port, opts, flash = flashOnce) {
  const bauds = [opts.baud, ...FALLBACK_BAUDS.filter((b) => b < opts.baud)]
  let lastError = null
  let slow = opts.baud <= ROM_BAUD
  for (const baud of bauds) {
    if (slow && baud !== bauds.at(-1)) continue
    try {
      await flash(port, { ...opts, baud, waitMs: slow ? WAIT_MS : 0 })
      return { baud }
    } catch (err) {
      lastError = err
      if (err instanceof BootModeError) throw err
      if (err instanceof BaudChangeError) {
        slow = true
        opts.onSlow?.()
      }
      opts.log(`Flashing at ${baud} baud failed: ${err.message || err}`)
    }
  }
  throw lastError
}

async function flashOnce(port, { parts, chip: firmwareChip, baud, flashMode, flashFreq, eraseAll, log, progress, waitMs, onWait }) {
  const terminal = {
    clean() {},
    writeLine: (s) => log(s),
    write: (s) => log(s),
  }
  const transport = new Transport(port, false)
  const loader = new Loader({ transport, baudrate: baud, romBaudrate: ROM_BAUD, terminal })
  loader.waitMs = waitMs
  if (onWait) loader.onWait = onWait
  try {
    let chip
    try {
      chip = await loader.main('default_reset')
    } catch (err) {
      // The stub was running: the boot mode was right, a lower speed may help.
      if (err instanceof BaudChangeError || loader.IS_STUB) throw err
      throw new BootModeError(err.message || String(err))
    }
    log(`Chip: ${chip}, upload speed ${baud} baud`)
    // Chip family check: CHIP_NAME is "ESP32" for the classic ESP32 (D0WD, PICO-D4, …), "ESP32-S3" for the S3
    const mismatch = chipMismatch(loader.chip && loader.chip.CHIP_NAME, firmwareChip)
    if (mismatch) throw new BootModeError(mismatch)

    const total = parts.reduce((n, p) => n + p.data.length, 0)
    const before = parts.map((_, i) => parts.slice(0, i).reduce((n, p) => n + p.data.length, 0))
    if (eraseAll) {
      progress(0, 'erase')
      log('Erasing the whole flash…')
      await loader.eraseFlash()
    }
    await loader.writeFlash({
      fileArray: parts.map((p) => ({ data: p.data, address: p.address })),
      flashMode,
      flashFreq,
      flashSize: 'keep',
      eraseAll: false,
      compress: true,
      reportProgress: (fileIndex, written, size) => {
        const done = before[fileIndex] + (written / size) * parts[fileIndex].data.length
        progress(done / total, parts[fileIndex].name)
      },
    })
    progress(1, 'done')
    // No loader.after('hard_reset'): it only releases RTS and does not reset the chip.
    // SerialSession.withPortReleased({ reset: true }) does it when the port is open for reading again.
  } finally {
    // esptool-js waits without a limit until its reader lets go of the port.
    try {
      await withTimeout(transport.disconnect(), RELEASE_STEP_MS, 'Releasing the port')
    } catch (err) {
      if (err instanceof StepTimeoutError) log(err.message)
      /* else already closed */
    }
  }
}
