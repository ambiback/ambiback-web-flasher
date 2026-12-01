/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { SerialSession } from './serial/port.js'
import { LineSplitter } from './serial/lineSplitter.js'
import { ImprovClient } from './serial/improvClient.js'
import { infoCommand } from './serial/ambiCommands.js'
import { DeviceMonitor } from './serial/deviceMonitor.js'
import { CrashCollector } from './debug/crash.js'
import { LogStore } from './logStore.js'
import { findDeviceByDefine, loadIndex, loadManifest, loadSymbols } from './firmware/catalog.js'
import { findEntry, findRunningEntry } from './firmware/versions.js'

const SerialContext = createContext(null)

export function SerialProvider({ children }) {
  const [session] = useState(() => new SerialSession())
  const [log] = useState(() => new LogStore())
  const [improv] = useState(() => new ImprovClient(session))

  const [crashLog] = useState(() => new CrashCollector())
  const [monitor] = useState(
    () =>
      new DeviceMonitor(async (attempt) => {
        // Never in the middle of a Wi-Fi scan or setup, or while another program reads LED data.
        if (!session.isOpen || session.baud !== 115200 || improv.isBusy) return
        await session.write(infoCommand())
        // Firmware without %INFO: (Wroover Cam) answers to Improv.
        if (attempt >= 2) {
          await improv.getState(1200)
          await improv.getInfo(1200)
        }
      })
  )
  const device = useSyncExternalStore(monitor.subscribe, monitor.getState)
  const crashes = useSyncExternalStore(crashLog.subscribe, crashLog.getCrashes)

  const [portState, setPortState] = useState({ hasPort: false, isOpen: false, baud: 115200 })
  const [versions, setVersions] = useState(null)
  const [versionsError, setVersionsError] = useState(null)
  const [symbols, setSymbols] = useState(null) // { map, deviceId, entry }
  const logVersion = useSyncExternalStore(log.subscribe, log.getVersion)

  useEffect(() => {
    loadIndex()
      .then(setVersions)
      .catch((e) => {
        setVersions([])
        setVersionsError(e.message)
      })
  }, [])

  const loadSymbolsFor = useCallback(
    async (id, deviceId) => {
      const entry = findEntry(versions, id)
      if (!entry) throw new Error('Version ' + id + ' is not on this site')
      const manifest = await loadManifest(entry)
      const map = await loadSymbols(manifest, deviceId)
      if (!map) throw new Error('No symbol map for ' + deviceId)
      setSymbols({ map, deviceId, entry })
      crashLog.setContext({ symbols: map, version: entry.version, define: manifest.devices[deviceId].define, buildId: null }, true)
      return map
    },
    [versions, crashLog]
  )

  // Device known -> load the symbols of exactly this version, or none.
  const { version, define, buildId } = device
  useEffect(() => {
    if (!version || !define || !versions) return
    let cancelled = false
    crashLog.setContext({ symbols: null, version, define, buildId })
    const load = async () => {
      const entry = await findRunningEntry(versions, version, define, buildId, loadManifest)
      if (!entry) return null
      const manifest = await loadManifest(entry)
      const deviceId = findDeviceByDefine(manifest, define)
      const map = deviceId && (await loadSymbols(manifest, deviceId))
      return map ? { map, deviceId, entry } : null
    }
    load()
      .catch(() => null)
      .then((found) => {
        if (cancelled) return
        setSymbols(found)
        if (found) crashLog.setContext({ symbols: found.map, version, define, buildId })
      })
    return () => {
      cancelled = true
    }
  }, [version, define, buildId, versions, crashLog])

  // One log line when the address is known, instead of the raw answers to the status questions.
  const { ip, name } = device
  useEffect(() => {
    if (ip) log.add(`— ${name || 'AmbiBack'} ${version || ''}: http://${ip}/ —`, 'sys')
    // only when the address changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ip, log])

  useEffect(() => {
    const splitter = new LineSplitter((line) => {
      crashLog.feedLine(line)
      if (monitor.feedLine(line)) return
      if (/^IMPROV/.test(line)) return
      log.add(line)
    })
    improv.listen((s) => monitor.gotImprov(s))
    const offData = session.onData((bytes) => splitter.push(bytes))
    const offState = session.onState((s) => {
      setPortState(s)
      if (s.isOpen && !s.busy) {
        if (!monitor.running) monitor.start()
      } else if (monitor.running) {
        monitor.stop()
        crashLog.setContext(null)
        setSymbols(null)
      }
      if (s.error === 'disconnected') log.add('— device disconnected —', 'sys')
    })
    const onDisconnect = (e) => {
      if (e.target === session.port) session.forget()
    }
    if (navigator.serial) navigator.serial.addEventListener('disconnect', onDisconnect)
    // Dev only: lets tests feed fake serial data (window.__ambiback.feed('text\n')).
    if (import.meta.env.DEV) {
      window.__ambiback = {
        feed: (text) => {
          const bytes = new TextEncoder().encode(text)
          for (const fn of session.dataListeners) fn(bytes)
        },
      }
    }
    return () => {
      offData()
      offState()
      if (navigator.serial) navigator.serial.removeEventListener('disconnect', onDisconnect)
    }
  }, [session, log, improv, monitor, crashLog])

  const value = {
    session,
    improv,
    portState,
    versions,
    versionsError,
    device,
    monitor,
    crashes,
    crashLog,
    symbols,
    loadSymbolsFor,
    log,
    logVersion,
    addLine: (text, kind) => log.add(text, kind),
  }
  return <SerialContext.Provider value={value}>{children}</SerialContext.Provider>
}

export const useSerial = () => useContext(SerialContext)
