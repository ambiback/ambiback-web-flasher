#!/usr/bin/env node
// Copies AmbiBack firmware builds into public/firmware/ so the site serves them same-origin.
//
//   node scripts/fetch-firmware.mjs                    newest releases of ambiback/ambiback-firmware
//   node scripts/fetch-firmware.mjs --count 3          keep only the 3 newest versions
//   node scripts/fetch-firmware.mjs --zip build.zip    add a local ambiback-firmware-<version>.zip (CI artifact)
//   node scripts/fetch-firmware.mjs --run 1234567890   add the "ambiback-firmware" artifact of a workflow run (needs a token)
//   node scripts/fetch-firmware.mjs --prs              also the builds of pull requests with the label test-build (needs a token)
//
// GITHUB_TOKEN is used for API calls when set. Artifacts can only be downloaded with a token.

import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { BUILD_WORKFLOW, indexEntry, isTestFolder, prFolder, selectPulls, selectRun, sortEntries } from './prBuilds.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = join(root, 'public', 'firmware')

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : def
}
const all = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []))

const repo = opt('--repo', 'ambiback/ambiback-firmware')
const count = Number(opt('--count', '5'))
const zips = all('--zip')
const runs = all('--run')
const pulls = args.includes('--prs')
const skipReleases = args.includes('--no-releases') || zips.length > 0 || runs.length > 0

mkdirSync(outDir, { recursive: true })

// temp dir may be on another drive, so copy instead of rename
function moveDir(from, to) {
  cpSync(from, to, { recursive: true })
  rmSync(from, { recursive: true, force: true })
}

function extract(zipFile, dest) {
  mkdirSync(dest, { recursive: true })
  try {
    execFileSync('unzip', ['-q', '-o', zipFile, '-d', dest], { stdio: 'inherit' })
  } catch {
    execFileSync('tar', ['-xf', zipFile, '-C', dest], { stdio: 'inherit' })
  }
}

// Find the folder that holds manifest.json (zips may have one top-level folder).
function findManifestDir(dir) {
  if (existsSync(join(dir, 'manifest.json'))) return dir
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) {
      const found = findManifestDir(p)
      if (found) return found
    }
  }
  return null
}

function verify(dir, manifest) {
  if (manifest.schema !== 1) throw new Error('unsupported manifest schema ' + manifest.schema)
  for (const [id, device] of Object.entries(manifest.devices)) {
    for (const part of device.parts) {
      const file = join(dir, part.path)
      if (!existsSync(file)) throw new Error(`${id}: missing ${part.path}`)
      if (part.sha256) {
        const hash = createHash('sha256').update(readFileSync(file)).digest('hex')
        if (hash !== part.sha256.toLowerCase()) throw new Error(`${id}: checksum mismatch ${part.path}`)
      }
    }
  }
}

function addZip(zipFile, meta = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'ambiback-fw-'))
  try {
    extract(zipFile, tmp)
    const dir = findManifestDir(tmp)
    if (!dir) throw new Error('no manifest.json in ' + zipFile)
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
    verify(dir, manifest)
    if (meta.channel) manifest.channel = meta.channel
    if (meta.test) manifest.test = meta.test
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
    const dest = join(outDir, meta.folder || manifest.version)
    rmSync(dest, { recursive: true, force: true })
    moveDir(dir, dest)
    console.log(`added ${meta.folder || manifest.version} (${Object.keys(manifest.devices).length} devices)`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function download(url, file) {
  const headers = { 'User-Agent': 'ambiback-web-flasher' }
  if (process.env.GITHUB_TOKEN && url.startsWith('https://api.github.com')) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  writeFileSync(file, Buffer.from(await res.arrayBuffer()))
}

async function fetchReleases() {
  const headers = { 'User-Agent': 'ambiback-web-flasher', Accept: 'application/vnd.github+json' }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, { headers })
  if (!res.ok) throw new Error(`GitHub API ${res.status}`)
  const releases = (await res.json()).filter((r) => !r.draft)
  let taken = 0
  for (const r of releases) {
    if (taken >= count) break
    const asset = r.assets.find((a) => /^ambiback-firmware-.+\.zip$/.test(a.name))
    if (!asset) continue
    const tmp = mkdtempSync(join(tmpdir(), 'ambiback-dl-'))
    try {
      const file = join(tmp, asset.name)
      console.log(`downloading ${r.tag_name}: ${asset.name}`)
      await download(asset.browser_download_url, file)
      addZip(file, { channel: r.prerelease ? 'beta' : 'stable' })
      taken++
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  }
  if (taken === 0) console.log(`no release of ${repo} has an ambiback-firmware-*.zip asset yet`)
}

async function api(path) {
  const headers = { 'User-Agent': 'ambiback-web-flasher', Accept: 'application/vnd.github+json' }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, { headers })
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${path}`)
  return res.json()
}

// The artifact contains the same zip as a release. Downloading it needs a token, also for public repositories.
async function addArtifact(run, folder, test) {
  const { artifacts } = await api(`actions/runs/${run.id}/artifacts?name=ambiback-firmware`)
  const artifact = artifacts.find((a) => a.name === 'ambiback-firmware' && !a.expired)
  if (!artifact) throw new Error(`run ${run.id} has no ambiback-firmware artifact, or it has expired`)
  const tmp = mkdtempSync(join(tmpdir(), 'ambiback-run-'))
  try {
    const file = join(tmp, 'artifact.zip')
    await download(artifact.archive_download_url, file)
    const dir = join(tmp, 'artifact')
    extract(file, dir)
    const inner = readdirSync(dir).find((n) => n.endsWith('.zip'))
    addZip(inner ? join(dir, inner) : file, { channel: 'dev', folder, test })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function addRun(runId) {
  const run = await api(`actions/runs/${runId}`)
  await addArtifact(run, `run-${run.id}`, { run: run.id, title: run.display_title, commit: run.head_sha, url: run.html_url })
}

async function addPull(pull) {
  const branch = encodeURIComponent(pull.head.ref)
  const { workflow_runs: list } = await api(
    `actions/workflows/${BUILD_WORKFLOW}/runs?event=pull_request&status=success&branch=${branch}&per_page=50`
  )
  const run = selectRun(list, pull, repo)
  if (!run) throw new Error('no successful build')
  await addArtifact(run, prFolder(pull, run), {
    pr: pull.number,
    title: pull.title,
    commit: run.head_sha,
    url: pull.html_url,
  })
}

// A problem with a test build must never keep the releases from being published.
async function fetchPulls() {
  const warn = (text) => console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'warning: '}${text}`)
  let pulls
  try {
    pulls = []
    for (let page = 1; ; page++) {
      const part = await api(`pulls?state=open&per_page=100&page=${page}`)
      pulls.push(...part)
      if (part.length < 100) break
    }
  } catch (e) {
    return warn(`test builds not updated: ${e.message}`)
  }
  for (const pull of selectPulls(pulls, repo)) {
    try {
      await addPull(pull)
    } catch (e) {
      warn(`no test build for pull request ${pull.number}: ${e.message}`)
    }
  }
}

function writeIndex() {
  const entries = []
  for (const name of readdirSync(outDir)) {
    const file = join(outDir, name, 'manifest.json')
    if (existsSync(file)) entries.push(indexEntry(name, JSON.parse(readFileSync(file, 'utf8'))))
  }
  const versions = sortEntries(entries)
  writeFileSync(join(outDir, 'index.json'), JSON.stringify({ schema: 1, versions }, null, 2))
  console.log(`index.json: ${versions.map((v) => v.path.slice(0, -1)).join(', ') || '(empty)'}`)
}

// Test builds of closed or unlabeled pull requests and of older commits go away.
if (pulls) for (const name of readdirSync(outDir)) if (name.startsWith('pr-') && isTestFolder(name)) rmSync(join(outDir, name), { recursive: true, force: true })
for (const z of zips) addZip(resolve(z), { channel: 'dev' })
for (const r of runs) await addRun(r)
if (!skipReleases) await fetchReleases()
if (pulls) await fetchPulls()
writeIndex()
