import { useState } from 'react'
import { useLang } from '../i18n.jsx'
import { useSerial } from '../SerialContext.jsx'
import { useDetectedDevice } from '../hooks.js'
import { releases } from '../firmware/versions.js'

const KNOWN_VENDORS = { 0x10c4: 'Silicon Labs CP210x', 0x1a86: 'WCH CH340', 0x0403: 'FTDI', 0x303a: 'Espressif USB' }

export default function StatusCard({ onInstall }) {
  const { t } = useLang()
  const { session, portState, device, versions } = useSerial()
  const detected = useDetectedDevice()
  const [error, setError] = useState(null)

  async function connect() {
    setError(null)
    try {
      await session.requestPort()
      await session.open(115200)
    } catch (e) {
      if (e.name !== 'NotFoundError') setError(e.name === 'NetworkError' ? t('port.inUse') : e.message)
    }
  }

  const info = portState.info
  const usb =
    info && info.usbVendorId
      ? KNOWN_VENDORS[info.usbVendorId] || `USB ${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)}`
      : ''
  const open = portState.isOpen && !portState.busy
  const newest = (releases(versions)[0] || {}).version
  const update = open && device.version && newest && isNewer(newest, device.version)

  let dot = 'off'
  let title = t('port.none')
  let text = t('port.noneHint')
  if (portState.busy) {
    dot = 'busy'
    title = t('port.busy')
    text = t('port.busyHint')
  } else if (open) {
    dot = device.phase === 'online' ? 'on' : 'busy'
    title = detected ? detected.label : device.name || t('port.connected')
    text = t(`status.${device.phase}`)
  } else if (portState.hasPort) {
    title = t('port.closed')
    text = t('port.closedHint')
  }
  if (portState.error === 'disconnected') text = t('port.lost')

  return (
    <section className="status card" aria-label={t('status.label')}>
      {open && detected ? (
        <img className="status-pic" src={`devices/${detected.id}.png`} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
      ) : (
        <span className={`dot ${dot}`} aria-hidden="true" />
      )}
      <div className="status-main">
        <strong>{title}</strong>
        <div role="status">
          {open && detected && <span className={`dot small-dot ${dot}`} aria-hidden="true" />}
          {text}
        </div>
        {open && (
          <div className="muted small">
            {[device.version && `Firmware ${device.version}`, device.name !== title && device.name, usb, `${portState.baud} baud`]
              .filter(Boolean)
              .join(' · ')}
            {update && (
              <>
                {' · '}
                <button className="link" onClick={onInstall}>
                  {t('status.update').replace('{v}', newest)}
                </button>
              </>
            )}
          </div>
        )}
        {error && (
          <div className="error small" role="alert">
            {error}
          </div>
        )}
      </div>
      <div className="row wrap status-actions">
        {open && device.ip && (
          <a className="button" href={`http://${device.ip}/`} target="_blank" rel="noreferrer">
            {t('status.open')} {device.ip}
          </a>
        )}
        {!portState.isOpen && !portState.busy && <button onClick={connect}>{t('port.connect')}</button>}
        {portState.hasPort && !portState.busy && (
          <button className="secondary" onClick={() => session.forget()}>
            {t('port.disconnect')}
          </button>
        )}
      </div>
    </section>
  )
}

function isNewer(a, b) {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
  return false
}
