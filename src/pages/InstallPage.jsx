import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n.jsx'
import { useSerial } from '../SerialContext.jsx'
import { loadManifest, loadParts } from '../firmware/catalog.js'
import { defaultEntry, entryId, findEntry, testLabel } from '../firmware/versions.js'
import { BootModeError, flashDevice } from '../serial/flasher.js'
import { forgetSlowBoards, hasSlowBoard, rememberSlowBaud, slowBaud } from '../serial/slowBoards.js'
import { useDetectedDevice } from '../hooks.js'
import WifiSetup from '../components/WifiSetup.jsx'
import VersionOptions from '../components/VersionOptions.jsx'

// onFlashed: the firmware is written and the port is open again (App switches to the monitor).
export default function InstallPage({ onFlashed = () => {} }) {
  const { t } = useLang()
  const { session, versions, versionsError, addLine, monitor, portState, device: connected } = useSerial()
  const detected = useDetectedDevice()
  const [picking, setPicking] = useState(false)
  const [adopted, setAdopted] = useState(null) // detected device that was taken over
  const [version, setVersion] = useState(null)
  const [manifest, setManifest] = useState(null)
  const [manifestError, setManifestError] = useState(null)
  const [deviceId, setDeviceId] = useState(() => {
    try {
      return localStorage.getItem('device') || null
    } catch {
      return null
    }
  })
  const [eraseAll, setEraseAll] = useState(false)
  const [phase, setPhase] = useState('idle') // idle | running | done | error
  const [status, setStatus] = useState('')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState(null)
  const [note, setNote] = useState(null) // what to do when the device did not come back by itself
  const [waiting, setWaiting] = useState(false) // for the BOOT and RESET buttons
  const [, setSlowChanged] = useState(0)
  const [log, setLog] = useState([])
  const [showWifi, setShowWifi] = useState(true)
  const [changeWifi, setChangeWifi] = useState(false)
  const logRef = useRef(null)

  // The device is back: what the note asks for is done.
  if (note && connected.version) setNote(null)

  // A newly detected device replaces the choice and closes the list. Once per connection, so that
  // another type can still be chosen by hand afterwards.
  const detectedId = detected ? detected.id : null
  if (phase !== 'running' && adopted !== detectedId) {
    setAdopted(detectedId)
    if (detectedId) {
      setDeviceId(detectedId)
      setPicking(false)
    }
  }

  const entry = findEntry(versions, version) || defaultEntry(versions)
  // Right after a change of the version the old manifest is still there: never install that one.
  const ready = manifest && entry && manifest.entryId === entryId(entry)

  useEffect(() => {
    if (!entry) return
    let cancelled = false
    loadManifest(entry)
      .then((m) => !cancelled && (setManifest(m), setManifestError(null)))
      .catch((e) => !cancelled && setManifestError(e.message))
    return () => {
      cancelled = true
    }
  }, [entry])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [log])

  const devices = manifest ? Object.entries(manifest.devices) : []
  const device = manifest && deviceId ? manifest.devices[deviceId] : null

  function chooseDevice(id) {
    setDeviceId(id)
    setPicking(false)
    try {
      localStorage.setItem('device', id)
    } catch {
      /* storage blocked */
    }
  }

  async function install() {
    if (!device || !ready) return
    const append = (s) => setLog((l) => [...l.slice(-500), s])
    setLog([])
    setError(null)
    setNote(null)
    setWaiting(false)
    setProgress(0)
    setPhase('running')
    setShowWifi(true)
    setChangeWifi(false)
    setPicking(false)
    try {
      await session.ensurePort()
      const parts = await loadParts(manifest, deviceId, (name) => setStatus(`${t('install.download')} ${name}…`))
      const label = entry.test ? `${manifest.version} ${testLabel(entry)}` : manifest.version
      append(`Firmware ${label} for ${device.label}: ${parts.map((p) => p.name).join(', ')}`)
      setStatus(t('install.connecting'))
      addLine(`— flashing ${device.label} ${label} —`, 'sys')
      let booted = null
      const usb = session.port.getInfo()
      const fullBaud = device.baud || 921600
      const remembered = slowBaud(deviceId, usb)
      const startBaud = remembered ? Math.min(remembered, fullBaud) : fullBaud
      append(remembered ? `Upload speed ${startBaud} baud, remembered for this board` : `Upload speed ${startBaud} baud`)
      const flash = (port) =>
        flashDevice(port, {
          parts,
          chip: device.chip || 'ESP32',
          baud: startBaud,
          flashMode: (device.flash && device.flash.mode) || 'dio',
          flashFreq: (device.flash && device.flash.freq) || '80m',
          eraseAll,
          log: append,
          onWait: setWaiting,
          onSlow: () => setStatus(t('install.slow')),
          progress: (fraction, label) => {
            setProgress(fraction)
            setStatus(label === 'erase' ? t('install.erasing') : label === 'done' ? t('install.reconnecting') : `${t('install.writing')} ${label}…`)
          },
        })
      const { baud } = await session.withPortReleased(flash, {
        reset: true,
        beforeReset: () => (booted = monitor.waitForBoot(15000)),
        log: append,
      })
      // Not before it worked: an unplugged cable looks the same. Any failure at the higher speed
      // counts (restart on reopening the port, timeouts, checksum errors), so the next install
      // starts at the speed that worked.
      if (baud < startBaud) rememberSlowBaud(deviceId, usb, baud)
      append(`Written at ${baud} baud`)
      const lost = session.reopenError
      if (lost) append(`Reopening the port failed: ${lost.name ? lost.name + ': ' : ''}${lost.message || lost}`)
      else if (!session.isOpen) append('The port closed again after the restart')
      // Show the start messages while they arrive. If the port did not open again, the note on
      // this page says what to do, so stay here.
      if (session.isOpen) onFlashed()
      const back = await booted
      setNote(!session.isOpen ? 'install.noReconnect' : back ? null : 'install.noBoot')
      setPhase('done')
      setStatus(t('install.done'))
    } catch (err) {
      setWaiting(false)
      if (err && err.name === 'NotFoundError') {
        // user closed the port chooser
        setPhase('idle')
        setStatus('')
        return
      }
      setPhase('error')
      setError({ message: err.message || String(err), boot: err instanceof BootModeError })
      append(String(err && err.stack ? err.stack : err))
    }
  }

  if (!versions) return <p className="muted">{t('install.loading')}</p>
  if (versions.length === 0)
    return (
      <div className="card">
        <p>{t('install.noFirmware')}</p>
        {versionsError && <p className="muted small">{versionsError}</p>}
      </div>
    )

  return (
    <div className="stack">
      <section className="card">
        <h2>{t('install.step1')}</h2>
        {manifestError && <p className="error">{manifestError}</p>}
        {device && !picking ? (
          <div className="chosen">
            <img src={`devices/${deviceId}.png`} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
            <div className="grow">
              <strong>{device.label}</strong>
              {detected && detected.id === deviceId && <div className="success small">{t('install.detected')}</div>}
            </div>
            <button className="secondary" onClick={() => setPicking(true)} disabled={phase === 'running'}>
              {t('install.changeDevice')}
            </button>
          </div>
        ) : (
          <div className="device-grid">
            {devices.map(([id, d]) => (
              <button
                key={id}
                className={`device ${id === deviceId ? 'selected' : ''}`}
                onClick={() => chooseDevice(id)}
                disabled={phase === 'running'}
                aria-pressed={id === deviceId}
              >
                <img src={`devices/${id}.png`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                <span>{d.label}</span>
              </button>
            ))}
          </div>
        )}
        {detected && device && detected.id !== deviceId && (
          <p className="note">{t('install.otherDevice').replace('{d}', detected.label)}</p>
        )}
      </section>

      <section className="card">
        <h2>{t('install.step2')}</h2>
        <div className="row wrap">
          <label className="inline">
            {t('install.version')}
            <select value={entryId(entry)} onChange={(e) => setVersion(e.target.value)} disabled={phase === 'running'}>
              <VersionOptions versions={versions} />
            </select>
          </label>
        </div>
        {entry.test && (
          <p className="note">
            {t('install.testNote')}{' '}
            <a href={entry.test.url} target="_blank" rel="noreferrer">
              {t('install.testLink')}
            </a>
          </p>
        )}
        <details>
          <summary>{t('install.options')}</summary>
          <label className="check">
            <input type="checkbox" checked={eraseAll} onChange={(e) => setEraseAll(e.target.checked)} disabled={phase === 'running'} />
            {t('install.erase')}
          </label>
          {hasSlowBoard(deviceId) && (
            <label className="check">
              <input
                type="checkbox"
                checked
                onChange={() => {
                  forgetSlowBoards(deviceId)
                  setSlowChanged((n) => n + 1)
                }}
                disabled={phase === 'running'}
              />
              {t('install.slowOption')}
            </label>
          )}
        </details>
      </section>

      <section className="card">
        <h2>{t('install.step3')}</h2>
        <button className="primary big" onClick={install} disabled={!device || !ready || phase === 'running'}>
          {phase === 'done' ? t('install.again') : phase === 'error' ? t('install.retry') : t('install.start')}
        </button>
        {!device && <p className="muted small">{t('install.selectDevice')}</p>}
        {phase !== 'idle' && (
          <div className="progress-wrap">
            <div className="progress" role="progressbar" aria-label={t('install.step3')} aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="muted">
              {status} {phase === 'running' && progress > 0 ? `${Math.round(progress * 100)}%` : ''}
            </p>
          </div>
        )}
        {phase === 'running' && waiting && (
          <p className="note" role="alert">
            {t('install.holdBoot')}
          </p>
        )}
        {phase === 'done' && note && <p className="note">{t(note)}</p>}
        {error && (
          <div className="error-box">
            <strong>{t('install.failed')}:</strong> {error.message}
            {error.boot && <p>{t('install.bootHelp')}</p>}
          </div>
        )}
        {log.length > 0 && (
          <details>
            <summary>{t('install.log')}</summary>
            <pre className="log small" ref={logRef}>
              {log.join('\n')}
            </pre>
          </details>
        )}
      </section>

      {phase === 'done' && showWifi && portState.isOpen && (
        <section className="card">
          <h2>{t('wifi.title')}</h2>
          {connected.phase === 'online' && !changeWifi ? (
            <div className="row wrap spread">
              <span className="success">{t('install.online')}</span>
              <div className="row wrap">
                <a className="button" href={`http://${connected.ip}/`} target="_blank" rel="noreferrer">
                  {t('status.open')} {connected.ip}
                </a>
                <button className="secondary" onClick={() => setChangeWifi(true)}>
                  {t('device.changeWifi')}
                </button>
              </div>
            </div>
          ) : (
            <WifiSetup waitForBoot onSkip={() => setShowWifi(false)} />
          )}
        </section>
      )}
    </div>
  )
}
