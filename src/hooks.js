import { useEffect, useState } from 'react'
import { useLang } from './i18n.jsx'
import { useSerial } from './SerialContext.jsx'
import { findDeviceByDefine, loadManifest } from './firmware/catalog.js'
import { defaultEntry } from './firmware/versions.js'
import { factoryDefaultCommand, ledTestCommand, rebootCommand } from './serial/ambiCommands.js'

// Manifest entry of the connected device (for its name and picture).
export function useDetectedDevice() {
  const { device, versions } = useSerial()
  const [found, setFound] = useState(null)
  const { define } = device
  useEffect(() => {
    if (!define || !versions || !versions.length) return
    let cancelled = false
    loadManifest(defaultEntry(versions))
      .then((m) => {
        const id = findDeviceByDefine(m, define)
        if (!cancelled) setFound(id ? { id, define, label: m.devices[id].label } : null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [define, versions])
  return found && found.define === define ? found : null
}

// Runs a device command; with expectBoot the message says whether the device really restarted.
export function useDeviceCommand() {
  const { t } = useLang()
  const { session, monitor, addLine } = useSerial()
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function run(label, fn, expectBoot) {
    setBusy(true)
    setMessage({ text: t('action.sending') })
    try {
      if (!session.isOpen) await session.open(115200)
      addLine(`→ ${label}`, 'sys')
      const booted = expectBoot ? monitor.waitForBoot(8000) : null
      await fn()
      if (!expectBoot) setMessage({ text: t('action.sent') })
      else if (await booted) setMessage({ text: t(expectBoot) })
      else setMessage({ error: true, text: t('action.noReaction') })
    } catch (e) {
      setMessage(e && e.name === 'NotFoundError' ? null : { error: true, text: e.message })
    }
    setBusy(false)
  }

  return {
    busy,
    message,
    restart: () => run(t('action.restart'), () => session.hardReset(), 'action.restarted'),
    restartCommand: () => run('%REBOOT:', () => session.write(rebootCommand()), 'action.restarted'),
    ledTest: () => run('%LEDDATA:', () => session.write(ledTestCommand())),
    factoryReset: () => run('%FACTORYDEFAULT:', () => session.write(factoryDefaultCommand()), 'action.factoryDone'),
  }
}
