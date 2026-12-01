// Entries of index.json. A test build (pull request) has the same version number as a release,
// so entries are identified by their folder, never by the version.

export const entryId = (entry) => entry.path

export const findEntry = (versions, id) => (versions || []).find((v) => entryId(v) === id)

export const releases = (versions) => (versions || []).filter((v) => !v.test)

export const testBuilds = (versions) => (versions || []).filter((v) => v.test)

// Preselected entry. Never a test build, unless the site has nothing else.
export const defaultEntry = (versions) => releases(versions)[0] || (versions || [])[0]

export function testLabel(entry) {
  const { pr, title, commit, run } = entry.test
  const name = pr ? `PR #${pr}` : `Run ${run}`
  const text = title && title.length > 60 ? title.slice(0, 59) + '…' : title
  return [name, text ? ` – ${text}` : '', commit ? ` (${commit.slice(0, 7)})` : ''].join('')
}

// The entry the device really runs: same version and build ID. Without a build ID match the
// first one of this version (a release if there is one); the caller checks the build ID again.
export async function findRunningEntry(versions, version, define, buildId, loadManifest) {
  const candidates = [...releases(versions), ...testBuilds(versions)].filter((v) => v.version === version)
  if (buildId && candidates.length > 1) {
    for (const entry of candidates) {
      const manifest = await loadManifest(entry).catch(() => null)
      if (manifest && Object.values(manifest.devices).some((d) => d.define === define && d.buildId === buildId)) return entry
    }
  }
  return candidates[0] || null
}
