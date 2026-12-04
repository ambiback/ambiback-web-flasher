import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BaudChangeError, BootModeError, flashDevice, Loader } from '../src/serial/flasher.js'
import { forgetSlowBoards, hasSlowBoard, rememberSlowBaud, slowBaud } from '../src/serial/slowBoards.js'

const terminal = { clean() {}, write() {}, writeLine() {} }

function loader(transport = {}) {
  return new Loader({
    transport: {
      tracing: false,
      getInfo: () => '',
      getPid: () => 0xea60,
      getVid: () => 0x10c4,
      connect: async () => {},
      disconnect: async () => {},
      readLoop() {},
      drainInput: async () => {},
      changeBaudrate: async () => true,
      setSignals: async () => {},
      peek: () => new Uint8Array(0),
      flushInput() {},
      ...transport,
    },
    baudrate: 921600,
    romBaudrate: 115200,
    terminal,
  })
}

const run = async (fail, baud = 921600) => {
  const calls = []
  let slow = 0
  const opts = { baud, log() {}, onSlow: () => slow++ }
  const result = await flashDevice({}, opts, async (_, o) => {
    calls.push([o.baud, o.waitMs])
    const err = fail(o)
    if (err) throw err
  }).catch((e) => e)
  return { calls, slow, result }
}

test('board restarts at the speed change: straight to 115200, waiting for the buttons', async () => {
  const { calls, slow, result } = await run((o) => o.baud > 115200 && new BaudChangeError('x'))
  assert.deepEqual(calls, [[921600, 0], [115200, 60000]])
  assert.equal(slow, 1)
  assert.deepEqual(result, { baud: 115200 })
})

test('other errors still try the speeds one after the other', async () => {
  const { calls, slow } = await run((o) => o.baud > 115200 && new Error('x'))
  assert.deepEqual(calls.map((c) => c[0]), [921600, 460800, 115200])
  assert.equal(slow, 0)
})

test('remembered board: only 115200; no boot mode ends the attempt', async () => {
  const { calls, result } = await run(() => new BootModeError('x'), 115200)
  assert.deepEqual(calls, [[115200, 60000]])
  assert.ok(result instanceof BootModeError)
})

test('esptool-js: no answer after the speed change becomes a BaudChangeError', async () => {
  const l = loader()
  l.command = async () => [0, new Uint8Array(4)]
  l.isResponsive = async () => false
  await assert.rejects(l.changeBaud(), BaudChangeError)
})

test('esptool-js: the speed change works', async () => {
  const l = loader()
  l.command = async () => [0, new Uint8Array(4)]
  l.isResponsive = async () => true
  await l.changeBaud()
})

test('waits for the buttons without resetting the board', async () => {
  let signals = 0
  let waits = 0
  let signalsAtWait = 0
  const l = loader({ setSignals: async () => signals++ })
  l.waitMs = 60000
  let ended = false
  l.onWait = (on) => {
    if (!on) return (ended = true)
    waits++
    signalsAtWait = signals
  }
  l.sync = async () => {
    if (waits && l.tries > 4) return [1]
    throw new Error('timeout')
  }
  l.identifyChip = async () => ({})
  l.applyDetectedChip = () => {}
  await l.connect('default_reset', 2)
  assert.equal(waits, 1)
  assert.equal(signals, signalsAtWait)
  assert.equal(l.tries, 5)
  assert.equal(ended, true)
})

test('gives up waiting for the buttons', async () => {
  const l = loader()
  l.waitMs = 20
  l.sync = () => new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5))
  await assert.rejects(l.connect('default_reset', 1), BootModeError)
})

function fakeStorage(t, store) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => (before ? Object.defineProperty(globalThis, 'localStorage', before) : delete globalThis.localStorage))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] },
  })
}

test('slow boards are remembered per device and USB chip, with the speed that worked', (t) => {
  fakeStorage(t, {})
  const usb = { usbVendorId: 1, usbProductId: 2 }
  assert.equal(slowBaud('bridge', usb), null)
  rememberSlowBaud('bridge', usb, 460800)
  assert.equal(slowBaud('bridge', usb), 460800)
  assert.equal(slowBaud('m5camtx', usb), null)
  assert.equal(slowBaud('bridge', { usbVendorId: 1, usbProductId: 3 }), null)
  assert.equal(hasSlowBoard('bridge'), true)
  forgetSlowBoards('bridge')
  assert.equal(hasSlowBoard('bridge'), false)
})

test('boards remembered by an older version still flash at 115200 baud', (t) => {
  const store = { slowBoards: JSON.stringify(['bridge@1:2']) }
  fakeStorage(t, store)
  assert.equal(slowBaud('bridge', { usbVendorId: 1, usbProductId: 2 }), 115200)
  rememberSlowBaud('naked', { usbVendorId: 1, usbProductId: 2 }, 460800)
  assert.equal(store.slowBoards, undefined)
  assert.equal(slowBaud('bridge', { usbVendorId: 1, usbProductId: 2 }), 115200)
})

test('a board that only failed with a timeout reports the lower speed that worked', async () => {
  const { result } = await run((o) => o.baud > 460800 && new Error('Timeout'))
  assert.equal(result.baud, 460800)
})

test('chip check: firmware chip from the manifest, classic ESP32 when missing', async () => {
  const { chipMismatch } = await import('../src/serial/flasher.js')
  assert.equal(chipMismatch('ESP32'), null)
  assert.equal(chipMismatch('ESP32-S3', 'ESP32-S3'), null)
  assert.match(chipMismatch('ESP32-S3'), /classic ESP32, but the board is a ESP32-S3/)
  assert.match(chipMismatch('ESP32', 'ESP32-S3'), /for the ESP32-S3, but the board is a ESP32/)
  assert.equal(chipMismatch(undefined, 'ESP32-S3'), null)
})
