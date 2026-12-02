import { useState } from 'react'
import { useLang } from './i18n.jsx'
import StatusCard from './components/StatusCard.jsx'
import { useSerial } from './SerialContext.jsx'
import { isWebSerialSupported } from './serial/port.js'
import InstallPage from './pages/InstallPage.jsx'
import MonitorPage from './pages/MonitorPage.jsx'
import DevicePage from './pages/DevicePage.jsx'

const TABS = [
  { id: 'install', label: 'tab.install', Page: InstallPage },
  { id: 'monitor', label: 'tab.monitor', Page: MonitorPage },
  { id: 'device', label: 'tab.device', Page: DevicePage },
]

function initialTab() {
  const id = window.location.hash.replace('#', '')
  return TABS.some((t) => t.id === id) ? id : 'install'
}

export default function App() {
  const { t, lang, setLang } = useLang()
  const [tab, setTab] = useState(initialTab)
  const { crashes } = useSerial()
  const supported = isWebSerialSupported()

  function choose(id) {
    setTab(id)
    window.history.replaceState(null, '', '#' + id)
  }

  const Page = TABS.find((x) => x.id === tab).Page

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>{t('app.title')}</h1>
          <p className="muted">{t('app.tagline')}</p>
        </div>
        <div className="lang">
          {['en', 'de'].map((l) => (
            <button key={l} className={l === lang ? 'active' : ''} onClick={() => setLang(l)} aria-pressed={l === lang}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {!window.isSecureContext && <div className="error-box">{t('browser.insecure')}</div>}
      {!supported && <div className="error-box">{t('browser.unsupported')}</div>}

      {supported && (
        <>
          <StatusCard onInstall={() => choose('install')} />
          {crashes.length > 0 && tab !== 'monitor' && (
            <div className="error-box crash-banner" role="alert">
              <span>{t('crash.banner')}</span>
              <button onClick={() => choose('monitor')}>{t('crash.show')}</button>
            </div>
          )}
          <nav className="tabs" role="tablist">
            {TABS.map((x) => (
              <button key={x.id} role="tab" aria-selected={tab === x.id} className={tab === x.id ? 'active' : ''} onClick={() => choose(x.id)}>
                {t(x.label)}
              </button>
            ))}
          </nav>
          <main>
            {/* The install page stays mounted: its progress must survive a look at the monitor. */}
            <div hidden={tab !== 'install'}>
              <InstallPage onFlashed={() => choose('monitor')} />
            </div>
            {tab !== 'install' && <Page />}
          </main>
        </>
      )}

      <Help />

      <footer className="footer muted small">
        {t('footer.desktop')} <a href="https://github.com/ambiback/ambiback-flasher">AmbiBack USB Flasher</a> ·{' '}
        <a href="https://github.com/ambiback/ambiback-firmware">AmbiBack {t('footer.firmware')}</a> ·{' '}
        <a href="https://github.com/ambiback/ambiback-web-flasher">Source</a> · v{__APP_VERSION__}
      </footer>
    </div>
  )
}

function Help() {
  const { t } = useLang()
  return (
    <details className="card help">
      <summary>{t('help.title')}</summary>
      <ul>
        <li>{t('help.drivers')}</li>
        <li>{t('help.port')}</li>
        <li>{t('help.boot')}</li>
        <li>{t('help.privacy')}</li>
      </ul>
    </details>
  )
}
