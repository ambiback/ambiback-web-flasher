import { useLang } from '../i18n.jsx'
import { defaultEntry, entryId, releases, testBuilds, testLabel } from '../firmware/versions.js'

// Content of a version <select>: releases, then the test builds in their own group.
export default function VersionOptions({ versions }) {
  const { t } = useLang()
  const tests = testBuilds(versions)
  const newest = defaultEntry(versions)
  return (
    <>
      {releases(versions).map((v) => (
        <option key={entryId(v)} value={entryId(v)}>
          {v.version}
          {v.date ? ` (${v.date})` : ''}
          {v === newest ? ` – ${t('install.latest')}` : ''}
        </option>
      ))}
      {tests.length > 0 && (
        <optgroup label={t('install.testBuilds')}>
          {tests.map((v) => (
            <option key={entryId(v)} value={entryId(v)}>
              {testLabel(v)}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}
