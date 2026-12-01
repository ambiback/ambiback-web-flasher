/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useMemo, useState } from 'react'

const texts = {
  'app.title': ['AmbiBack Web Flasher', 'AmbiBack Web Flasher'],
  'app.tagline': [
    'Install AmbiBack firmware over USB, right in the browser.',
    'AmbiBack-Firmware per USB installieren, direkt im Browser.',
  ],
  'tab.install': ['Install', 'Installieren'],
  'tab.monitor': ['Serial monitor', 'Serieller Monitor'],
  'tab.device': ['Device', 'Gerät'],
  'browser.unsupported': [
    'This browser cannot access USB serial ports. Please use Chrome, Edge or Opera on a desktop computer (Windows, macOS, Linux, ChromeOS).',
    'Dieser Browser kann nicht auf serielle USB-Ports zugreifen. Bitte Chrome, Edge oder Opera auf einem Desktop-Computer verwenden (Windows, macOS, Linux, ChromeOS).',
  ],
  'browser.insecure': [
    'Web Serial needs a secure page (https or localhost).',
    'Web Serial braucht eine sichere Seite (https oder localhost).',
  ],
  'port.connect': ['Connect device', 'Gerät verbinden'],
  'port.disconnect': ['Disconnect', 'Trennen'],
  'port.none': ['No device connected', 'Kein Gerät verbunden'],
  'port.connected': ['Connected', 'Verbunden'],
  'port.closed': ['Port selected, closed', 'Port gewählt, geschlossen'],
  'port.busy': ['Flashing…', 'Flashen…'],
  'port.lost': ['The device was unplugged.', 'Das Gerät wurde abgesteckt.'],
  'install.step1': ['1. Choose your device', '1. Gerät wählen'],
  'install.step2': ['2. Choose the firmware version', '2. Firmware-Version wählen'],
  'install.step3': ['3. Install', '3. Installieren'],
  'install.loading': ['Loading firmware list…', 'Firmware-Liste wird geladen…'],
  'install.noFirmware': [
    'No firmware builds are published on this site yet.',
    'Auf dieser Seite sind noch keine Firmware-Builds veröffentlicht.',
  ],
  'install.version': ['Version', 'Version'],
  'install.testBuilds': ['Test builds (not released)', 'Testversionen (nicht veröffentlicht)'],
  'install.testNote': [
    'This is an untested build of a change that is still being worked on. Install it only to try that change out. You can go back to a release here at any time.',
    'Das ist ein ungetesteter Build einer Änderung, an der noch gearbeitet wird. Nur installieren, um diese Änderung auszuprobieren. Zurück zu einer veröffentlichten Version geht hier jederzeit.',
  ],
  'install.testLink': ['Show the change', 'Änderung ansehen'],
  'install.latest': ['newest', 'neueste'],
  'install.erase': [
    'Erase the whole flash first (removes all saved settings, including Wi-Fi)',
    'Zuerst den ganzen Flash löschen (entfernt alle Einstellungen, auch WLAN)',
  ],
  'install.start': ['Install firmware', 'Firmware installieren'],
  'install.selectDevice': ['Choose a device first.', 'Bitte zuerst ein Gerät wählen.'],
  'install.download': ['Downloading', 'Lade herunter'],
  'install.connecting': ['Connecting to the ESP32…', 'Verbinde mit dem ESP32…'],
  'install.writing': ['Writing', 'Schreibe'],
  'install.erasing': ['Erasing flash…', 'Lösche Flash…'],
  'install.done': ['Firmware installed.', 'Firmware installiert.'],
  'install.reconnecting': ['Written. Restarting the device and reconnecting…', 'Geschrieben. Gerät wird neu gestartet und verbunden…'],
  'install.noReconnect': [
    'The firmware is installed, but the USB port could not be opened again. Unplug the device, plug it in and press “Connect device”.',
    'Die Firmware ist installiert, aber der USB-Port ließ sich nicht wieder öffnen. Gerät ab- und wieder anstecken und „Gerät verbinden“ drücken.',
  ],
  'install.noBoot': [
    'The firmware is installed, but the device did not restart by itself. Press its RESET button, the page is already listening.',
    'Die Firmware ist installiert, aber das Gerät hat nicht von selbst neu gestartet. RESET am Gerät drücken, die Seite empfängt schon.',
  ],
  'install.slow': ['The board restarted when the speed was changed. Continuing slowly…', 'Das Board hat beim Wechsel der Geschwindigkeit neu gestartet. Langsam weiter…'],
  'install.holdBoot': [
    'Now hold the BOOT (IO0) button, press and release RESET (EN), then release BOOT. The page is waiting and continues by itself.',
    'Jetzt BOOT (IO0) halten, RESET (EN) kurz drücken, dann BOOT loslassen. Die Seite wartet und macht von selbst weiter.',
  ],
  'install.slowOption': [
    'Write slowly (115200 baud), because this board restarted at a higher speed. Untick to try the higher speed again',
    'Langsam schreiben (115200 Baud), weil das Board bei höherer Geschwindigkeit neu gestartet hat. Abwählen, um es wieder schneller zu versuchen',
  ],
  'install.failed': ['Installation failed', 'Installation fehlgeschlagen'],
  'install.bootHelp': [
    'The ESP32 did not answer. Hold the BOOT (IO0) button, press and release RESET (EN), release BOOT, then try again. Check that the USB cable carries data and that the USB driver (CP210x or CH340) is installed.',
    'Der ESP32 hat nicht geantwortet. BOOT-Taste (IO0) halten, RESET (EN) kurz drücken, BOOT loslassen und erneut versuchen. Prüfen, ob das USB-Kabel Daten überträgt und der USB-Treiber (CP210x oder CH340) installiert ist.',
  ],
  'install.log': ['Details', 'Details'],
  'install.again': ['Install again', 'Erneut installieren'],
  'wifi.title': ['4. Connect to Wi-Fi', '4. Mit WLAN verbinden'],
  'wifi.checking': ['Waiting for the device to start…', 'Warte auf den Start des Geräts…'],
  'wifi.ssid': ['Network (SSID)', 'Netzwerk (SSID)'],
  'wifi.password': ['Password', 'Passwort'],
  'wifi.scan': ['Search networks', 'Netzwerke suchen'],
  'wifi.scanning': ['Searching…', 'Suche…'],
  'wifi.connect': ['Connect', 'Verbinden'],
  'wifi.connecting': ['Connecting… this can take up to 30 seconds.', 'Verbinde… das kann bis zu 30 Sekunden dauern.'],
  'wifi.skip': ['Skip', 'Überspringen'],
  'wifi.ok': ['The device is connected.', 'Das Gerät ist verbunden.'],
  'wifi.open': ['Open the device', 'Gerät öffnen'],
  'wifi.legacy': [
    'This firmware has no Improv support. The settings were sent with the AmbiBack serial command; check the serial monitor for the result.',
    'Diese Firmware unterstützt Improv nicht. Die Daten wurden mit dem AmbiBack-Seriellbefehl gesendet; das Ergebnis steht im seriellen Monitor.',
  ],
  'wifi.failed': ['Wi-Fi setup failed', 'WLAN-Einrichtung fehlgeschlagen'],
  'wifi.ui': ['Control it with the AmbiBack UI', 'Mit der AmbiBack-Oberfläche steuern'],
  'monitor.baud': ['Baud rate', 'Baudrate'],
  'monitor.filter': ['Filter', 'Filter'],
  'monitor.pause': ['Pause', 'Pause'],
  'monitor.resume': ['Resume', 'Weiter'],
  'monitor.clear': ['Clear', 'Leeren'],
  'monitor.save': ['Save log', 'Log speichern'],
  'monitor.time': ['Timestamps', 'Zeitstempel'],
  'monitor.autoscroll': ['Auto scroll', 'Automatisch scrollen'],
  'monitor.empty': [
    'Connect a device to see its output.',
    'Gerät verbinden, um seine Ausgabe zu sehen.',
  ],
  'symbols.title': ['Crash decoding', 'Absturz-Auswertung'],
  'symbols.none': [
    'No symbol map loaded. It loads automatically when the device prints its version at boot, or choose one here.',
    'Keine Symboltabelle geladen. Sie wird automatisch geladen, wenn das Gerät beim Start seine Version ausgibt, oder hier wählen.',
  ],
  'symbols.loaded': ['Symbols loaded for', 'Symbole geladen für'],
  'symbols.mismatch': [
    'The build ID of the device differs from the symbol map; decoded names may be wrong.',
    'Die Build-ID des Geräts passt nicht zur Symboltabelle; die Namen können falsch sein.',
  ],
  'symbols.load': ['Load', 'Laden'],
  'symbols.unknown': ['unknown', 'unbekannt'],
  'device.wifi': ['Wi-Fi settings', 'WLAN-Einstellungen'],
  'device.needPort': ['Connect a device above to see its information and change its settings.', 'Oben ein Gerät verbinden, um seine Informationen zu sehen und Einstellungen zu ändern.'],
  'help.title': ['Help', 'Hilfe'],
  'help.drivers': [
    'Windows needs a USB driver for most boards: Silicon Labs CP210x or WCH CH340/CH9102. macOS and Linux usually have them built in.',
    'Windows braucht für die meisten Boards einen USB-Treiber: Silicon Labs CP210x oder WCH CH340/CH9102. macOS und Linux bringen ihn meist mit.',
  ],
  'help.port': [
    'If no port shows up in the list: use another cable (many are charge-only), another USB port, and close other programs that use the port (Arduino IDE, AmbiBack USB Flasher, serial terminals).',
    'Wenn kein Port in der Liste erscheint: anderes Kabel (viele laden nur), anderen USB-Port verwenden und andere Programme schließen, die den Port nutzen (Arduino IDE, AmbiBack USB Flasher, Terminal-Programme).',
  ],
  'help.boot': [
    'Some camera boards have no automatic boot mode. Hold BOOT (IO0), tap RESET, release BOOT, then start the installation.',
    'Manche Kamera-Boards haben keinen automatischen Boot-Modus. BOOT (IO0) halten, RESET kurz drücken, BOOT loslassen, dann die Installation starten.',
  ],
  'help.privacy': [
    'Everything runs in your browser. Wi-Fi passwords go straight to the device over USB and are not sent anywhere else.',
    'Alles läuft im Browser. WLAN-Passwörter gehen direkt per USB an das Gerät und werden nirgendwo sonst hin gesendet.',
  ],
  'common.cancel': ['Cancel', 'Abbrechen'],
  'common.close': ['Close', 'Schließen'],
  'port.noneHint': ['Plug the ESP32 into the computer and connect it here.', 'ESP32 an den Computer anschließen und hier verbinden.'],
  'port.closedHint': ['The port is not open. Connect the device again.', 'Der Port ist nicht geöffnet. Gerät erneut verbinden.'],
  'port.busyHint': ['Do not unplug the device.', 'Das Gerät nicht abstecken.'],
  'port.inUse': ['The port could not be opened. Another program may be using it (Arduino IDE, AmbiBack USB Flasher, another browser tab).', 'Der Port ließ sich nicht öffnen. Vielleicht nutzt ihn ein anderes Programm (Arduino IDE, AmbiBack USB Flasher, anderer Browser-Tab).'],
  'status.label': ['Device status', 'Gerätestatus'],
  'status.idle': ['Connected', 'Verbunden'],
  'status.asking': ['Asking the device…', 'Gerät wird abgefragt…'],
  'status.offline': ['Not connected to Wi-Fi yet', 'Noch nicht mit dem WLAN verbunden'],
  'status.online': ['Connected to Wi-Fi', 'Mit dem WLAN verbunden'],
  'status.silent': ['No answer. The device may run other firmware or still be starting.', 'Keine Antwort. Auf dem Gerät läuft vielleicht andere Firmware, oder es startet noch.'],
  'status.open': ['Open', 'Öffnen:'],
  'status.update': ['Update to {v}', 'Auf {v} aktualisieren'],
  'install.changeDevice': ['Change device', 'Anderes Gerät'],
  'install.detected': ['Detected on the USB port', 'Am USB-Port erkannt'],
  'install.otherDevice': ['The connected device reports “{d}”. Install other firmware only if you are sure.', 'Das angeschlossene Gerät meldet „{d}“. Andere Firmware nur installieren, wenn das wirklich gewollt ist.'],
  'install.options': ['Options', 'Optionen'],
  'install.online': ['The device is connected to Wi-Fi.', 'Das Gerät ist mit dem WLAN verbunden.'],
  'install.retry': ['Try again', 'Erneut versuchen'],
  'monitor.noMatch': ['No line matches the filter.', 'Keine Zeile passt zum Filter.'],
  'monitor.waiting': ['Connected. Restart the device to see its start messages.', 'Verbunden. Nach einem Neustart erscheinen die Startmeldungen.'],
  'action.restart': ['Restart device', 'Gerät neu starten'],
  'action.restartText': ['Resets the ESP32 over USB. Settings are kept.', 'Setzt den ESP32 über USB zurück. Einstellungen bleiben erhalten.'],
  'action.restartCmd': ['Restart by command', 'Neustart per Befehl'],
  'action.restartCmdText': ['For boards whose USB adapter cannot reset the ESP32.', 'Für Boards, deren USB-Adapter den ESP32 nicht zurücksetzen kann.'],
  'action.ledTest': ['LED test', 'LED-Test'],
  'action.ledTestText': ['Lights up the connected strip with a grey gradient.', 'Zeigt einen Grauverlauf auf dem angeschlossenen Streifen.'],
  'action.ledTestRun': ['Start LED test', 'LED-Test starten'],
  'action.wifi': ['Set up Wi-Fi…', 'WLAN einrichten…'],
  'action.factory': ['Reset settings…', 'Einstellungen zurücksetzen…'],
  'action.factoryHint': ['Removes all settings, including Wi-Fi. The firmware stays.', 'Löscht alle Einstellungen, auch das WLAN. Die Firmware bleibt.'],
  'action.factoryTitle': ['Reset all settings?', 'Alle Einstellungen zurücksetzen?'],
  'action.factoryText': ['Wi-Fi, LED setup and all other settings on the device are deleted. This cannot be undone. The firmware stays installed.', 'WLAN, LED-Einrichtung und alle anderen Einstellungen des Geräts werden gelöscht. Das lässt sich nicht rückgängig machen. Die Firmware bleibt installiert.'],
  'action.factoryConfirm': ['Reset settings', 'Einstellungen zurücksetzen'],
  'action.factoryDone': ['Settings reset. The device has restarted.', 'Einstellungen zurückgesetzt. Das Gerät hat neu gestartet.'],
  'action.sending': ['Sending…', 'Sende…'],
  'action.sent': ['Command sent.', 'Befehl gesendet.'],
  'action.restarted': ['The device has restarted.', 'Das Gerät hat neu gestartet.'],
  'action.noReaction': ['Sent, but no restart was seen. This firmware may not support the command.', 'Gesendet, aber kein Neustart erkannt. Diese Firmware unterstützt den Befehl vielleicht nicht.'],
  'device.about': ['Device information', 'Geräteinformationen'],
  'device.refresh': ['Refresh', 'Aktualisieren'],
  'device.changeWifi': ['Change Wi-Fi', 'WLAN ändern'],
  'device.actions': ['Actions', 'Aktionen'],
  'device.row.type': ['Type', 'Typ'],
  'device.row.name': ['Name', 'Name'],
  'device.row.firmware': ['Firmware', 'Firmware'],
  'device.row.ip': ['IP address', 'IP-Adresse'],
  'crash.title': ['Crash', 'Absturz'],
  'crash.banner': ['The device crashed.', 'Das Gerät ist abgestürzt.'],
  'crash.show': ['Show report', 'Bericht anzeigen'],
  'crash.choose': ['Choose crash', 'Absturz wählen'],
  'crash.address': ['Address', 'Adresse'],
  'crash.stack': ['Call stack, newest call first', 'Aufrufliste, neuester Aufruf zuerst'],
  'crash.unknownFn': ['unknown function', 'unbekannte Funktion'],
  'crash.noSource': ['no source information', 'keine Quellinformation'],
  'crash.noStack': ['The device printed no call stack for this crash.', 'Das Gerät hat zu diesem Absturz keine Aufrufliste ausgegeben.'],
  'crash.start': ['function start', 'Funktionsanfang'],
  'crash.lineNote': ['Where “function start” is noted, this build has no exact line for the address.', 'Wo „Funktionsanfang“ steht, hat dieser Build keine genaue Zeile zu der Adresse.'],
  'crash.noSymbols': ['No debug symbols for this firmware yet. Names appear when the device reports a version published on this site, or choose one below under “Crash decoding”.', 'Noch keine Debug-Symbole für diese Firmware. Die Namen erscheinen, sobald das Gerät eine hier veröffentlichte Version meldet. Alternativ unten unter „Absturz-Auswertung“ wählen.'],
  'crash.unconfirmed': ['The build was not confirmed; names may be wrong for self-built firmware.', 'Der Build wurde nicht bestätigt; bei selbst gebauter Firmware können die Namen falsch sein.'],
  'crash.raw': ['Raw output and registers', 'Rohausgabe und Register'],
  'crash.copy': ['Copy report', 'Bericht kopieren'],
  'crash.copied': ['Copied.', 'Kopiert.'],
  'crash.copyFailed': ['Copying failed.', 'Kopieren fehlgeschlagen.'],
  'crash.clear': ['Clear crashes', 'Abstürze verwerfen'],
  'crash.kind.stack': ['stack overflow', 'Stapelüberlauf'],
  'crash.help.stack': ['A task used more stack memory than it has.', 'Ein Task hat mehr Stack-Speicher benutzt, als er hat.'],
  'crash.kind.corrupt': ['memory corruption', 'Speicher beschädigt'],
  'crash.help.corrupt': ['Something wrote past the end of its memory.', 'Etwas hat über das Ende seines Speichers hinaus geschrieben.'],
  'crash.kind.watchdog': ['watchdog timeout', 'Watchdog-Zeitüberschreitung'],
  'crash.help.watchdog': ['Code ran too long without giving other tasks time.', 'Code lief zu lange, ohne anderen Tasks Zeit zu geben.'],
  'crash.kind.brownout': ['supply voltage too low', 'Versorgungsspannung zu niedrig'],
  'crash.help.brownout': ['Check the power supply, the USB cable and the LED strip.', 'Netzteil, USB-Kabel und LED-Streifen prüfen.'],
  'crash.kind.memory': ['invalid memory access', 'ungültiger Speicherzugriff'],
  'crash.help.memory': ['The code read or wrote an invalid address, often a null pointer.', 'Der Code hat eine ungültige Adresse gelesen oder beschrieben, oft einen Nullzeiger.'],
  'crash.kind.instruction': ['invalid code executed', 'ungültiger Code ausgeführt'],
  'crash.help.instruction': ['The processor jumped to an invalid address or instruction.', 'Der Prozessor ist zu einer ungültigen Adresse oder Anweisung gesprungen.'],
  'crash.kind.divide': ['division by zero', 'Division durch null'],
  'crash.help.divide': ['The code divided an integer by zero.', 'Der Code hat eine ganze Zahl durch null geteilt.'],
  'crash.kind.abort': ['program aborted', 'Programm abgebrochen'],
  'crash.help.abort': ['The firmware stopped itself because a check failed.', 'Die Firmware hat sich selbst beendet, weil eine Prüfung fehlschlug.'],
  'crash.kind.other': ['unexpected error', 'unerwarteter Fehler'],
  'crash.help.other': ['See the call stack and the raw output.', 'Siehe Aufrufliste und Rohausgabe.'],
  'footer.desktop': ['Developers: build your own firmware with the', 'Entwickler: eigene Firmware bauen mit dem'],
  'footer.firmware': ['firmware', 'Firmware'],
}

const LangContext = createContext({ lang: 'en', setLang: () => {}, t: (k) => k })

function initialLang() {
  try {
    const saved = localStorage.getItem('lang')
    if (saved === 'en' || saved === 'de') return saved
  } catch {
    /* storage blocked */
  }
  return (navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en'
}

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(initialLang)
  const value = useMemo(() => {
    const idx = lang === 'de' ? 1 : 0
    return {
      lang,
      setLang: (l) => {
        setLangState(l)
        try {
          localStorage.setItem('lang', l)
        } catch {
          /* storage blocked */
        }
      },
      t: (key) => (texts[key] ? texts[key][idx] : key),
    }
  }, [lang])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export const useLang = () => useContext(LangContext)
