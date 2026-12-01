import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexEntry, isTestFolder, prFolder, selectPulls, selectRun, sortEntries } from '../scripts/prBuilds.mjs'
import { defaultEntry, findRunningEntry, testLabel } from '../src/firmware/versions.js'

const REPO = 'ambiback/ambiback-firmware'
const pull = (o) => ({
  number: 4,
  state: 'open',
  labels: [{ name: 'test-build' }],
  created_at: '2026-11-28T22:00:00Z',
  head: { ref: 'feature', repo: { full_name: REPO } },
  ...o,
})
const run = (o) => ({
  id: 10,
  event: 'pull_request',
  conclusion: 'success',
  head_branch: 'feature',
  head_repository: { full_name: REPO },
  created_at: '2026-11-28T22:30:00Z',
  ...o,
})

test('only labeled, open pull requests of own branches', () => {
  const list = [
    pull(),
    pull({ labels: [] }),
    pull({ state: 'closed' }),
    pull({ head: { ref: 'feature', repo: { full_name: 'someone/ambiback-firmware' } } }),
    pull({ head: { ref: 'feature', repo: null } }),
  ]
  assert.deepEqual(selectPulls(list, REPO), [list[0]])
})

test('newest successful own build', () => {
  const newest = run({ id: 12, created_at: '2026-11-29T10:00:00Z' })
  const later = '2026-12-01T00:00:00Z'
  const runs = [
    run(),
    newest,
    run({ created_at: later, conclusion: 'failure' }),
    run({ created_at: later, event: 'workflow_dispatch' }),
    run({ created_at: later, head_branch: 'other' }),
    run({ created_at: later, head_repository: { full_name: 'someone/ambiback-firmware' } }),
    run({ created_at: later, head_repository: null }),
  ]
  assert.equal(selectRun(runs, pull(), REPO), newest)
  assert.equal(selectRun([run({ created_at: '2026-01-01T00:00:00Z' })], pull(), REPO), null)
})

test('test build does not replace the release of the same version', async () => {
  const manifest = (buildId, testInfo) => ({ version: '0.5.231', devices: { x: { define: 'D', buildId } }, test: testInfo })
  const manifests = {
    'pr-4-10/': manifest('b2', { pr: 4, title: 'Fix', commit: '9919d47943553dd2' }),
    '0.5.231/': manifest('b1'),
    '0.5.99/': { ...manifest('b0'), version: '0.5.99' },
  }
  const load = async (e) => manifests[e.path]
  const entries = sortEntries(Object.entries(manifests).map(([p, m]) => indexEntry(p.slice(0, -1), m)))
  assert.deepEqual(entries.map((e) => e.path), ['0.5.231/', '0.5.99/', 'pr-4-10/'])
  assert.equal(defaultEntry(entries).path, '0.5.231/')
  assert.equal(testLabel(entries[2]), 'PR #4 – Fix (9919d47)')
  const running = async (id) => (await findRunningEntry(entries, '0.5.231', 'D', id, load)).path
  assert.equal(await running('b2'), 'pr-4-10/')
  assert.equal(await running('b1'), '0.5.231/')
  assert.equal(await running(null), '0.5.231/')
  assert.equal(await running('unknown'), '0.5.231/')
  assert.equal(await findRunningEntry(entries, '9.9', 'D', 'b1', load), null)
})

test('folders', () => {
  assert.equal(prFolder(pull(), run()), 'pr-4-10')
  assert.ok(isTestFolder('pr-4-10') && isTestFolder('run-5') && !isTestFolder('0.5.231'))
})
