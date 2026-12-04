import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SerialSession, StepTimeoutError, withTimeout } from '../src/serial/port.js'

// Like a SerialPort: open() fails when already open, close() fails while a reader holds the stream.
class FakePort {
  constructor() {
    this.readable = null
    this.failOpen = 0
    this.signals = []
    this.connected = true
  }
  getInfo() {
    return { usbVendorId: 1, usbProductId: 2 }
  }
  async open() {
    if (this.readable) throw new DOMException('already open', 'InvalidStateError')
    if (this.failOpen-- > 0) throw new DOMException('in use', 'NetworkError')
    this.readable = new ReadableStream({ start: (c) => (this.ctl = c) })
  }
  async close() {
    if (!this.readable) throw new DOMException('closed', 'InvalidStateError')
    if (this.readable.locked) throw new TypeError('locked')
    this.readable = null
  }
  async setSignals(s) {
    this.signals.push([s.dataTerminalReady, s.requestToSend])
  }
}

const tick = () => new Promise((r) => setTimeout(r, 5))

async function setup() {
  const session = new SerialSession(async () => {})
  const port = new FakePort()
  const got = []
  const states = []
  session.onData((d) => got.push(...d))
  session.onState((s) => states.push(s))
  session.port = port
  await session.open()
  return { session, port, got, states }
}

test('after flashing: opens again, resets and receives', async () => {
  const { session, port, got } = await setup()
  await session.withPortReleased(
    async (p) => {
      assert.equal(p.readable, null)
      await p.open()
      await p.close()
      p.failOpen = 3 // Windows has not released it yet
    },
    { reset: true }
  )
  assert.equal(session.isOpen, true)
  assert.deepEqual(port.signals, [[false, true], [false, false]])
  port.ctl.enqueue(new Uint8Array([7]))
  await tick()
  assert.deepEqual(got, [7])
  await session.close()
})

test('after flashing: port left open by the other owner', async () => {
  const { session } = await setup()
  await session.withPortReleased((p) => p.open())
  assert.equal(session.isOpen, true)
  await session.close()
})

test('after flashing: the port comes back as a new object', async (t) => {
  const { session, got } = await setup()
  const next = new FakePort()
  t.mock.getter(globalThis, 'navigator', () => ({ serial: { getPorts: async () => [next] } }))
  await session.withPortReleased(async (p) => {
    p.connected = false
  }, { reset: true })
  assert.equal(session.port, next)
  next.ctl.enqueue(new Uint8Array([1]))
  await tick()
  assert.deepEqual(got, [1])
  await session.close()
})

test('failed flashing: opens again, no reset, error stays', async () => {
  const { session, port } = await setup()
  await assert.rejects(session.withPortReleased(() => Promise.reject(new Error('bad')), { reset: true }), /bad/)
  assert.equal(session.isOpen, true)
  assert.equal(port.signals.length, 0)
  await session.close()
})

test('gives up when the port stays blocked', async () => {
  const { session, port, states } = await setup()
  await session.withPortReleased(async () => (port.failOpen = 1000))
  assert.equal(session.isOpen, false)
  assert.equal(states.at(-1).error, 'reopen')
})

test('lost device: the port is released and can be opened again', async () => {
  const { session, port, states } = await setup()
  port.ctl.error(new DOMException('lost', 'NetworkError'))
  await tick()
  assert.equal(session.isOpen, false)
  assert.equal(port.readable, null)
  assert.equal(states.at(-1).error, 'disconnected')
  await session.open()
  assert.equal(session.isOpen, true)
  await session.close()
})

test('nobody else can open the port while flashing, also after a disconnect event', async () => {
  const { session, port, states } = await setup()
  await session.withPortReleased(async () => {
    await assert.rejects(session.open(), /busy/)
    session.emitState()
    assert.equal(states.at(-1).busy, true)
    await assert.rejects(session.hardReset(), /busy/)
  })
  assert.equal(states.at(-1).busy, false)
  assert.equal(port.signals.length, 0)
  await session.close()
})

test('device unplugged while flashing: the new port is used', async (t) => {
  const { session, states } = await setup()
  const next = new FakePort()
  t.mock.getter(globalThis, 'navigator', () => ({ serial: { getPorts: async () => [next] } }))
  await session.withPortReleased(async () => {
    await session.forget() // what the disconnect event does
    assert.equal(states.at(-1).busy, true)
  })
  assert.equal(session.port, next)
  assert.equal(session.isOpen, true)
  await session.close()
})

test('beforeReset is called with the port open and before the reset', async () => {
  const { session, port } = await setup()
  let seen = null
  await session.withPortReleased(async () => {}, {
    reset: true,
    beforeReset: () => (seen = [session.isOpen, port.signals.length]),
  })
  assert.deepEqual(seen, [true, 0])
  await session.close()
})

test('lost device: connecting again waits until the port is released', async () => {
  const { session, port, states } = await setup()
  const close = port.close.bind(port)
  port.close = async () => {
    await tick()
    await close()
  }
  port.ctl.error(new DOMException('lost', 'NetworkError'))
  await new Promise((r) => setTimeout(r, 1))
  await session.open()
  assert.equal(session.isOpen, true)
  assert.equal(states.at(-1).error, undefined)
  await session.close()
})

test('after flashing: each step is logged', async () => {
  const { session } = await setup()
  const log = []
  await session.withPortReleased(async () => {}, { reset: true, log: (s) => log.push(s) })
  assert.deepEqual(log, ['Opening the port again', 'Port open, restarting the device', 'Restart sent'])
  await session.close()
})

test('after flashing: a restart that never finishes does not hang the page', async () => {
  const { session, port, states } = await setup()
  session.resetStepMs = 20
  const log = []
  await session.withPortReleased(
    async () => {
      port.setSignals = () => new Promise(() => {}) // the USB driver does not answer
    },
    { reset: true, log: (s) => log.push(s) }
  )
  assert.ok(session.reopenError instanceof StepTimeoutError)
  assert.match(session.reopenError.message, /Restarting the device/)
  assert.equal(states.at(-1).error, 'reopen')
  assert.equal(log.at(-1), 'Port open, restarting the device')
  await session.close()
})

test('withTimeout: passes results and errors through, rejects a call that hangs', async () => {
  assert.equal(await withTimeout(Promise.resolve(3), 50, 'x'), 3)
  await assert.rejects(withTimeout(Promise.reject(new Error('bad')), 50, 'x'), /bad/)
  await assert.rejects(withTimeout(new Promise(() => {}), 10, 'Step'), (e) => e instanceof StepTimeoutError && /Step: no result/.test(e.message))
})
