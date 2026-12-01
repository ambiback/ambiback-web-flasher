import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ImprovClient } from '../src/serial/improvClient.js'

const client = (write) => new ImprovClient({ onData: () => () => {}, write })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// The test runner fails a test when a rejection stays unhandled.
test('no answer: timeout, nothing left waiting', async () => {
  const c = client(async () => {})
  await assert.rejects(c.getState(20), /timeout/)
  assert.equal(c.isBusy, false)
})

test('the port is closed: fails at once, not busy, no second error later', async () => {
  const c = client(async () => {
    throw new Error('Port is not open')
  })
  await assert.rejects(c.getState(20), /not open/)
  assert.equal(c.isBusy, false)
  await wait(40)
})

test('the write hangs: timeout in time, a late failure is harmless', async () => {
  const c = client(() => wait(60).then(() => Promise.reject(new Error('lost'))))
  const start = Date.now()
  await assert.rejects(c.getState(20), /timeout/)
  assert.ok(Date.now() - start < 55)
  assert.equal(c.isBusy, false)
  await wait(70)
})

test('an answer during the write counts', async () => {
  const c = client(() => wait(40))
  const p = c.getState(1000)
  c.handle({ type: 1, data: [2] })
  assert.equal(await p, 2)
  await wait(50)
})
