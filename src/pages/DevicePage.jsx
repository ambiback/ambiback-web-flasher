import { useState } from 'react'
import { useLang } from '../i18n.jsx'
import { useSerial } from '../SerialContext.jsx'
import WifiSetup from '../components/WifiSetup.jsx'
import { useDetectedDevice, useDeviceCommand } from '../hooks.js'
import { ActionMessage, FactoryResetButton } from '../components/DeviceActions.jsx'

export default function DevicePage() {
  const { t } = useLang()
  const { portState, device, monitor } = useSerial()
  const detected = useDetectedDevice()
  const command = useDeviceCommand()
  const [editWifi, setEditWifi] = useState(false)

  if (!portState.isOpen || portState.busy)
    return (
      <section className="card empty">
        <h2>{portState.busy ? t('port.busy') : t('port.none')}</h2>
        <p className="muted">{portState.busy ? t('port.busyHint') : t('device.needPort')}</p>
      </section>
    )

  const rows = [
    [t('device.row.type'), detected && detected.label],
    [t('device.row.name'), device.name],
    [t('device.row.firmware'), device.version],
    ['Build', device.buildId],
    ['ID', device.id],
    ['MAC', device.mac],
    [t('device.row.ip'), device.ip],
  ].filter(([, v]) => v)

  return (
    <div className="stack">
      <section className="card">
        <div className="row wrap spread">
          <h2>{t('device.about')}</h2>
          <button className="secondary" onClick={() => monitor.refresh()}>
            {t('device.refresh')}
          </button>
        </div>
        {rows.length ? (
          <dl className="kv">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="muted">{t(`status.${device.phase}`)}</p>
        )}
      </section>

      <section className="card">
        <h2>{t('device.wifi')}</h2>
        {device.phase === 'online' && !editWifi ? (
          <div className="row wrap spread">
            <span>{t('status.online')}</span>
            <button className="secondary" onClick={() => setEditWifi(true)}>
              {t('device.changeWifi')}
            </button>
          </div>
        ) : (
          <WifiSetup onSkip={editWifi ? () => setEditWifi(false) : undefined} skipLabel={t('common.close')} />
        )}
      </section>

      <section className="card">
        <h2>{t('device.actions')}</h2>
        <ul className="actions">
          <ActionRow title={t('action.restart')} text={t('action.restartText')}>
            <button className="secondary" onClick={command.restart} disabled={command.busy}>
              {t('action.restart')}
            </button>
          </ActionRow>
          <ActionRow title={t('action.ledTest')} text={t('action.ledTestText')}>
            <button className="secondary" onClick={command.ledTest} disabled={command.busy}>
              {t('action.ledTestRun')}
            </button>
          </ActionRow>
          <ActionRow title={t('action.restartCmd')} text={t('action.restartCmdText')}>
            <button className="secondary" onClick={command.restartCommand} disabled={command.busy}>
              {t('action.restart')}
            </button>
          </ActionRow>
          <ActionRow title={t('action.factory')} text={t('action.factoryHint')}>
            <FactoryResetButton command={command} disabled={command.busy} />
          </ActionRow>
        </ul>
        <ActionMessage message={command.message} />
      </section>
    </div>
  )
}

function ActionRow({ title, text, children }) {
  return (
    <li>
      <div>
        <strong>{title}</strong>
        <div className="muted small">{text}</div>
      </div>
      {children}
    </li>
  )
}
