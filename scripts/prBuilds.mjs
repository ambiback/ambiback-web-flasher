// Selection of the pull request builds that are published as test builds (no I/O, see test/prBuilds.test.js).

export const TEST_LABEL = 'test-build'
export const BUILD_WORKFLOW = 'release-builds.yml'

// Only labeled pull requests from branches of the repository itself. Builds of forks contain
// code nobody has checked and must never be published here, even if somebody sets the label.
export function selectPulls(pulls, repo, label = TEST_LABEL) {
  return pulls.filter(
    (p) => p.state === 'open' && p.labels.some((l) => l.name === label) && p.head.repo && p.head.repo.full_name === repo
  )
}

// Newest successful build of the pull request. A fork can have a branch of the same name, and the
// name can have been used by an older pull request.
export function selectRun(runs, pull, repo) {
  const own = runs.filter(
    (r) =>
      r.event === 'pull_request' &&
      r.conclusion === 'success' &&
      r.head_branch === pull.head.ref &&
      r.head_repository &&
      r.head_repository.full_name === repo &&
      r.created_at >= pull.created_at
  )
  return own.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null
}

// The folder has the run in its name: a new build never mixes with cached files of the old one.
export const prFolder = (pull, run) => `pr-${pull.number}-${run.id}`

export const isTestFolder = (name) => /^(pr-\d+|run)-\d+$/.test(name)

function compareVersions(a, b) {
  const pa = a.split(/[.-]/).map((x) => (isNaN(x) ? x : Number(x)))
  const pb = b.split(/[.-]/).map((x) => (isNaN(x) ? x : Number(x)))
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if (pa[i] === pb[i]) continue
    if (pa[i] === undefined) return -1
    if (pb[i] === undefined) return 1
    return pa[i] < pb[i] ? -1 : 1
  }
  return 0
}

// Entry of index.json for a manifest in the folder `name`.
export function indexEntry(name, m) {
  const entry = { version: m.version, date: m.date || null, channel: m.channel || 'stable', core: m.core || null, path: `${name}/` }
  if (m.test) entry.test = m.test
  return entry
}

// Releases first (newest first), then the test builds (newest pull request first).
export function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (!a.test !== !b.test) return a.test ? 1 : -1
    if (a.test) return (b.test.pr || 0) - (a.test.pr || 0) || (a.path < b.path ? 1 : -1)
    return compareVersions(b.version, a.version)
  })
}
