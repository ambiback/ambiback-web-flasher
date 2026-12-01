import { useState } from 'react'
import { useLang } from '../i18n.jsx'
import { useSerial } from '../SerialContext.jsx'
import { formatAddr } from '../debug/backtrace.js'
import { crashFacts, crashFrames, crashText, symbolTrust } from '../debug/crash.js'

export default function CrashReport() {
  const { t } = useLang()
  const { crashes, crashLog } = useSerial()
  const [chosen, setChosen] = useState(null) // crash id, null = newest
  const [copied, setCopied] = useState(null)
  if (crashes.length === 0) return null

  const crash = crashes.find((c) => c.id === chosen) || crashes[crashes.length - 1]
  const frames = crashFrames(crash)
  const facts = crashFacts(crash)
  const trust = symbolTrust(crash)
  const context = crash.context || {}

  async function copy() {
    try {
      await navigator.clipboard.writeText(crashText(crash))
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
    setTimeout(() => setCopied(null), 2500)
  }

  return (
    <section className="card crash-report" aria-label={t('crash.title')}>
      <div className="row wrap spread">
        <h2>
          {t('crash.title')}: {t(`crash.kind.${facts.kind}`)}
        </h2>
        {crashes.length > 1 && (
          <select aria-label={t('crash.choose')} value={crash.id} onChange={(e) => setChosen(Number(e.target.value))}>
            {[...crashes].reverse().map((c) => (
              <option key={c.id} value={c.id}>
                {c.time.toLocaleTimeString()} · {t(`crash.kind.${crashFacts(c).kind}`)}
              </option>
            ))}
          </select>
        )}
      </div>
      <p>{t(`crash.help.${facts.kind}`)}</p>
      <p className="muted small">
        {[
          crash.time.toLocaleTimeString(),
          context.version && `Firmware ${context.version}`,
          facts.cause,
          facts.core && `Core ${facts.core}`,
          facts.task && `Task ${facts.task}`,
          facts.address && `${t('crash.address')} ${facts.address}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {frames.length > 0 && (
        <>
          <h3>{t('crash.stack')}</h3>
          <ol className="frames" start={0}>
            {frames.map((f, i) => (
              <li key={i} className={isOwnCode(f.location) ? 'own' : ''}>
                <span className="fn">{f.sym ? f.sym.name : formatAddr(f.addr)}</span>
                <span className="muted small">
                  {f.sym || f.location
                    ? `${f.location || t('crash.noSource')}${f.location && !f.exact ? ` (${t('crash.start')})` : ''} · ${formatAddr(f.addr)}${f.sym ? ` (+0x${f.sym.offset.toString(16)})` : ''}`
                    : t('crash.unknownFn')}
                </span>
              </li>
            ))}
          </ol>
          {frames.some((f) => f.location && !f.exact) && <p className="muted small">{t('crash.lineNote')}</p>}
        </>
      )}
      {frames.length === 0 && <p className="muted">{t('crash.noStack')}</p>}
      {frames.length > 0 && trust === 'none' && <p className="note">{t('crash.noSymbols')}</p>}
      {trust === 'mismatch' && <p className="note">{t('symbols.mismatch')}</p>}
      {trust === 'unconfirmed' && <p className="note">{t('crash.unconfirmed')}</p>}
      <details>
        <summary>{t('crash.raw')}</summary>
        <pre className="log small">{crash.lines.join('\n')}</pre>
      </details>
      <div className="row wrap crash-buttons">
        <button onClick={copy}>{t('crash.copy')}</button>
        <button className="secondary" onClick={() => crashLog.clear()}>
          {t('crash.clear')}
        </button>
        <span role="status" className="small">
          {copied === 'ok' && t('crash.copied')}
          {copied === 'failed' && t('crash.copyFailed')}
        </span>
      </div>
    </section>
  )
}

// Firmware sources, not libraries or the ESP32 core.
function isOwnCode(location) {
  return !!location && location.startsWith('AmbiBack.Controller/')
}
