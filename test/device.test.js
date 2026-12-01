import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DeviceMonitor, validIp } from '../src/serial/deviceMonitor.js'
import { CrashCollector, crashFacts, crashFrames, crashText, symbolTrust } from '../src/debug/crash.js'
import { parseLines, lookupLine } from '../src/debug/lines.js'
import { redact } from '../src/logStore.js'

function fakeTimers() {
  let pending = []
  return {
    set: (f, ms) => {
      const x = { f, ms }
      pending.push(x)
      return x
    },
    clear: (x) => (pending = pending.filter((p) => p !== x)),
    fire: () => pending.pop().f(),
  }
}

const INFO = (ip) => [
  '%info: {',
  '\t"DeviceType": "AmbiBack_Pc_Controller",',
  '\t"DeviceVersion": "0.5.231",',
  '\t"DeviceID": "ab",',
  '\t"DeviceMAC": "AA:BB",',
  '\t"DeviceName": "Wohn"zimmer",',
  `\t"DeviceIP": "${ip}",`,
  '\t"LedStatus": "2",',
  '\t"Finished": "1"',
  '}',
]

test('device info: asks after connecting, hides the answer, finds the IP', () => {
  const timers = fakeTimers()
  let asked = 0
  const m = new DeviceMonitor(() => asked++, timers)
  m.start()
  assert.equal(m.getState().phase, 'asking')
  timers.fire()
  assert.equal(asked, 1)
  for (const l of INFO('0.0.0.0')) assert.equal(m.feedLine(l), true, l)
  assert.equal(m.getState().phase, 'offline')
  assert.equal(m.getState().define, 'ESP32_NAKED')
  assert.equal(m.getState().name, 'Wohn"zimmer')
  timers.fire()
  INFO('192.168.1.20').forEach((l) => m.feedLine(l))
  assert.equal(m.getState().ip, '192.168.1.20')
  assert.equal(m.feedLine('normal output'), false)
})

test('device info: debug output between the answer lines stays visible', () => {
  const m = new DeviceMonitor(() => {}, fakeTimers())
  m.start()
  const [first, ...rest] = INFO('10.0.0.5')
  m.feedLine(first)
  assert.equal(m.feedLine('WiFiEv: something'), false)
  rest.forEach((l) => m.feedLine(l))
  assert.equal(m.getState().ip, '10.0.0.5')
})

test('a restart forgets the IP and wakes waiters; build ID comes from the banner', async () => {
  const m = new DeviceMonitor(() => {}, fakeTimers())
  m.start()
  m.feedLine('WiFiEv: Got IP: 192.168.1.7')
  assert.equal(m.getState().phase, 'online')
  const boot = m.waitForBoot(8000)
  m.feedLine('rst:0x1 (POWERON_RESET),boot:0x13')
  assert.equal(await boot, true)
  assert.equal(m.getState().ip, null)
  m.feedLine('[AmbiBack] version=0.5.231 build=b1 device=ESP32_NAKED')
  INFO('192.168.1.7').forEach((l) => m.feedLine(l))
  assert.equal(m.getState().buildId, 'b1')
})

test('no answer ends in silent, losing Wi-Fi ends in offline', () => {
  const timers = fakeTimers()
  const m = new DeviceMonitor(() => {}, timers)
  m.start()
  for (let i = 0; i < 5; i++) timers.fire()
  assert.equal(m.getState().phase, 'silent')
  INFO('192.168.1.7').forEach((l) => m.feedLine(l))
  INFO('0.0.0.0').forEach((l) => m.feedLine(l))
  assert.equal(m.getState().phase, 'offline')
  assert.equal(m.getState().ip, null)
})

test('IP from the log before the type is known: keeps asking fast', () => {
  const delays = []
  let next
  const m = new DeviceMonitor(() => {}, { set: (f, ms) => (delays.push(ms), (next = f)), clear: () => {} })
  m.start()
  next()
  m.feedLine('WiFiEv: Got IP: 192.168.1.7')
  assert.equal(delays.at(-1), 3000)
  next()
  assert.equal(delays.at(-1), 3000)
  INFO('192.168.1.7').forEach((l) => m.feedLine(l))
  assert.equal(m.getState().define, 'ESP32_NAKED')
  assert.equal(delays.at(-1), 30000)
})

test('valid IP', () => {
  assert.equal(validIp('0.0.0.0'), null)
  assert.equal(validIp('192.168.1.300'), null)
  assert.equal(validIp('192.168.1.3'), '192.168.1.3')
})

const CRASH = [
  "Guru Meditation Error: Core  1 panic'ed (LoadProhibited). Exception was unhandled.",
  '',
  'Core  1 register dump:',
  'PC      : 0x400d0010  PS      : 0x00060730  A0      : 0x800d1000  A1      : 0x3ffb2000',
  'EXCVADDR: 0x00000000  LBEG    : 0x4000c349',
  'Backtrace: 0x400d0010:0x3ffb2000 0x400d1005:0x3ffb2020',
  '',
  'ELF file SHA256: abc',
  '',
  'Rebooting...',
]
const symbols = {
  buildId: 'b1',
  symbols: [
    [0x400d0000, 0x20, 'LEDHelper::Run()', 'AmbiBack.Controller/ledhelper.cpp:10'],
    [0x400d1000, 0x20, 'loop()', 'AmbiBack.Controller/AmbiBack.Controller.ino:5'],
  ],
}
const ctx = (o) => ({ symbols, version: '1', define: 'D', buildId: 'b1', ...o })

test('crash report', () => {
  const c = new CrashCollector()
  c.setContext(ctx())
  for (const l of [...CRASH, 'normal output']) c.feedLine(l)
  assert.equal(c.getCrashes().length, 1)
  const [crash] = c.getCrashes()
  assert.deepEqual(
    crashFrames(crash).map((f) => f.sym.name),
    ['LEDHelper::Run()', 'loop()']
  )
  assert.deepEqual(crashFacts(crash), { kind: 'memory', core: '1', cause: 'LoadProhibited', address: '0x00000000', task: null })
  assert.equal(symbolTrust(crash), 'exact')
  assert.match(crashText(crash), /#0 0x400d0010 LEDHelper::Run\(\) \+0x10/)
  assert.ok(!crash.lines.includes('normal output'))
})

test('a crash without symbols is completed when the device reports its firmware', () => {
  const c = new CrashCollector()
  CRASH.forEach((l) => c.feedLine(l))
  c.setContext(ctx({ symbols: null }))
  c.setContext(ctx())
  assert.equal(symbolTrust(c.getCrashes()[0]), 'exact')
})

test('a new flash never decodes older crashes with its symbols', () => {
  const c = new CrashCollector()
  CRASH.forEach((l) => c.feedLine(l))
  c.setContext(null)
  c.setContext(ctx())
  assert.equal(symbolTrust(c.getCrashes()[0]), 'none')
})

test('symbols of another build are marked; several crashes are kept apart', () => {
  const c = new CrashCollector()
  c.setContext(ctx({ buildId: 'other' }))
  for (const l of [...CRASH, ...CRASH]) c.feedLine(l)
  assert.equal(c.getCrashes().length, 2)
  assert.equal(symbolTrust(c.getCrashes()[1]), 'mismatch')
})

test('Wi-Fi keys never reach the log', () => {
  assert.equal(redact("found WifiSSID 'a' with Key 'se'cret' "), "found WifiSSID 'a' with Key '***' ")
})

// Example of ambiback-firmware docs/crash-symbols.md
const LINES = {
  schema: 1,
  buildId: 'b1',
  files: ['', 'xtensa/xtensa_vectors.S', 'AmbiBack.Controller/ledhelper.cpp'],
  addr: [1074266112, 3, 5],
  file: [1, 1, -2],
  line: [105, 737, -842],
}

test('line table', () => {
  const t = parseLines(LINES)
  assert.equal(lookupLine(t, 0x4007ffff), null)
  assert.equal(lookupLine(t, 0x40080002), 'xtensa/xtensa_vectors.S:105')
  assert.equal(lookupLine(t, 0x40080003), 'AmbiBack.Controller/ledhelper.cpp:842')
  assert.equal(lookupLine(t, 0x40080007), 'AmbiBack.Controller/ledhelper.cpp:842')
  assert.equal(lookupLine(t, 0x40080008), null)
  assert.equal(parseLines({ ...LINES, schema: 2 }), null)
  assert.equal(parseLines({ ...LINES, line: [1] }), null)
})

test('crash report uses exact lines and falls back to the function start', () => {
  const lines = parseLines({ ...LINES, addr: [0x400d0000, 0x10, 0x10], line: [1, 41, -42] })
  const c = new CrashCollector()
  c.setContext(ctx({ symbols: { ...symbols, lines } }))
  CRASH.forEach((l) => c.feedLine(l))
  const [a, b] = crashFrames(c.getCrashes()[0])
  assert.deepEqual([a.location, a.exact], ['AmbiBack.Controller/ledhelper.cpp:42', true])
  assert.deepEqual([b.location, b.exact], ['AmbiBack.Controller/AmbiBack.Controller.ino:5', false])
  const text = crashText(c.getCrashes()[0])
  assert.match(text, /#0 0x400d0010 LEDHelper::Run\(\) \+0x10 at AmbiBack.Controller\/ledhelper.cpp:42/)
  assert.match(text, /#1 .* in function starting at /)
})
