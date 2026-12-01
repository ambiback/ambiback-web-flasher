import { useState } from 'react'
import { useLang } from '../i18n.jsx'
import { useSerial } from '../SerialContext.jsx'
import { useDeviceCommand } from '../hooks.js'
import ConfirmDialog, { Dialog } from './ConfirmDialog.jsx'
import WifiSetup from './WifiSetup.jsx'

export function ActionMessage({ message }) {
  return (
    <p className={`small action-message ${message && message.error ? 'error' : 'muted'}`} role="status">
      {message ? message.text : ''}
    </p>
  )
}

export function FactoryResetButton({ command, disabled }) {
  const { t } = useLang()
  const [ask, setAsk] = useState(false)
  return (
    <>
      <button className="danger" onClick={() => setAsk(true)} disabled={disabled}>
        {t('action.factory')}
      </button>
      {ask && (
        <ConfirmDialog
          title={t('action.factoryTitle')}
          text={t('action.factoryText')}
          action={t('action.factoryConfirm')}
          onClose={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false)
            command.factoryReset()
          }}
        />
      )}
    </>
  )
}

// The commands that are useful while watching the log.
export default function DeviceActions() {
  const { t } = useLang()
  const { portState } = useSerial()
  const command = useDeviceCommand()
  const [wifi, setWifi] = useState(false)
  const disabled = !portState.isOpen || !!portState.busy || command.busy

  return (
    <div className="device-actions">
      <div className="row wrap">
        <button className="secondary" onClick={command.restart} disabled={disabled}>
          {t('action.restart')}
        </button>
        <button className="secondary" onClick={() => setWifi(true)} disabled={disabled}>
          {t('action.wifi')}
        </button>
        <FactoryResetButton command={command} disabled={disabled} />
      </div>
      <ActionMessage message={command.message} />
      {wifi && (
        <Dialog title={t('device.wifi')} onClose={() => setWifi(false)}>
          <WifiSetup onSkip={() => setWifi(false)} skipLabel={t('common.close')} />
        </Dialog>
      )}
    </div>
  )
}
