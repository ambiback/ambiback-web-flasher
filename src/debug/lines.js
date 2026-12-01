// Line table of a firmware build (lines.json, format: ambiback-firmware docs/crash-symbols.md).
// addr, file and line are stored as differences to the previous row.

export function parseLines(doc) {
  if (!doc || doc.schema !== 1) return null
  const n = doc.addr.length
  if (doc.file.length !== n || doc.line.length !== n) return null
  const addr = new Uint32Array(n)
  const file = new Uint32Array(n)
  const line = new Uint32Array(n)
  for (let i = 0, a = 0, f = 0, l = 0; i < n; i++) {
    addr[i] = a += doc.addr[i]
    file[i] = f += doc.file[i]
    line[i] = l += doc.line[i]
  }
  return { buildId: doc.buildId, files: doc.files, addr, file, line }
}

// "file:line" of a code address, null when the build has no line for it.
export function lookupLine(table, pc) {
  let lo = 0
  let hi = table.addr.length // first row with an address > pc
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (table.addr[mid] <= pc) lo = mid + 1
    else hi = mid
  }
  const i = lo - 1
  return i < 0 || table.file[i] === 0 ? null : `${table.files[table.file[i]]}:${table.line[i]}`
}
