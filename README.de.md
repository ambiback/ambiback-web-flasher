# AmbiBack Web Flasher

[English](README.md) · **Deutsch**

[AmbiBack](https://github.com/ambiback)-Firmware per USB auf einen ESP32 installieren, direkt im Browser. Ohne Arduino IDE, ohne esptool und ohne Windows-Programm.

**Öffnen:** https://ambiback.github.io/ambiback-web-flasher/

![Installationsseite](docs/screenshots/install.png)

## Status

- Neues Projekt. Mit echter Hardware getestet (ein einfaches ESP32 mit CP210x-USB-Chip und ein M5Stack-Kamera-Board): Flashen, Ausweichen auf eine niedrigere Geschwindigkeit samt Merken fürs Board, Neustart und der Wechsel zum Seriellen Monitor mit den Startmeldungen. Gerätestatus, WLAN-Einrichtung und Absturzbericht wurden bisher **nur mit einem simulierten Gerät getestet**. [Tester gesucht](https://github.com/ambiback/ambiback-web-flasher/issues/16). Wie die Firmware selbst auf deinem Board läuft, gehört in [dieses Firmware-Issue](https://github.com/ambiback/ambiback-firmware/issues/30).
- AmbiBack-Geräte werden seit etwa fünf Jahren nicht mehr verkauft. Das Tool ist für DIY-Nutzung gedacht, ohne Produkt-Support. Mehr unter [ambiback.de](https://www.ambiback.de/).

## Voraussetzungen

- **Chrome, Edge oder Opera auf einem Desktop-Computer** (Windows, macOS, Linux oder ChromeOS). Firefox, Safari sowie Smartphones und Tablets können von einer Webseite aus nicht auf serielle USB-Ports zugreifen.
- Ein USB-**Daten**kabel (viele Kabel laden nur).
- Unter Windows der USB-Treiber des Boards: [Silicon Labs CP210x](https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers) oder [WCH CH340/CH9102](https://www.wch-ic.com/downloads/CH341SER_EXE.html). macOS und Linux bringen ihn meist mit.

## Firmware installieren

1. ESP32 an den Computer anschließen.
2. Web Flasher öffnen und das Gerät anhand der Bilder wählen. Läuft darauf schon AmbiBack-Firmware, **Gerät verbinden** drücken, dann erkennt die Seite den Typ und wählt ihn aus.
3. Die neueste Version lassen oder eine ältere wählen. **Testversionen** am Ende der Liste sind unveröffentlichte Änderungen, siehe [unten](#testversionen).
4. **Firmware installieren** drücken und den USB-Port in der Liste des Browsers wählen.
5. Warten, bis die Firmware geschrieben ist. Die Seite startet das Gerät neu, verbindet sich wieder und wechselt zum **Seriellen Monitor**, wo die Startmeldungen erscheinen. Klappt das Verbinden nicht, bleibt sie auf **Installieren** und sagt, was zu tun ist.
6. Im Monitor **WLAN einrichten…** drücken, WLAN-Name und Passwort eingeben, **Verbinden** drücken. Dasselbe Formular steht auch auf **Installieren** unter dem Fortschritt. Die Seite zeigt die Adresse des Geräts, sobald es online ist. Kennt das Gerät das WLAN noch, geht es von selbst online.

![Nach der Installation](docs/screenshots/install-done.png)

**Zuerst den ganzen Flash löschen** nur ankreuzen, wenn sich das Gerät nach einem Update seltsam verhält. Dabei gehen alle Einstellungen verloren, auch das WLAN.

## Testversionen

Unter **Testversionen** zeigt die Versionsliste Builds offener Pull Requests von ambiback-firmware. So lässt sich eine Änderung per USB ausprobieren, ohne etwas herunterzuladen. Sie sind ungetestet. Zurück geht es, indem man genauso die neueste veröffentlichte Version installiert.

![Testversion ausgewählt](docs/screenshots/test-build.png)

Für Maintainer: dem Pull Request das Label `test-build` geben. Der neueste erfolgreiche Build erscheint wenige Minuten nach Ende des Builds (nur wenn das Firmware-Repository das Secret `WEB_FLASHER_DISPATCH_TOKEN` hat, sonst innerhalb von etwa einer Stunde), oder sofort nach **Run workflow** bei [Deploy to GitHub Pages](https://github.com/ambiback/ambiback-web-flasher/actions/workflows/deploy.yml). Er verschwindet, wenn das Label entfernt oder der Pull Request geschlossen wird. Builds aus Forks werden nie veröffentlicht. Artefakte laufen nach 30 Tagen ab, dann neu pushen oder den Build erneut starten.

## Gerätestatus

Nach **Gerät verbinden** fragt die Seite das Gerät ab. Die Leiste oben zeigt auf jedem Reiter Typ, Name, Firmware-Version und WLAN-Zustand. Nach einer Installation geschieht das von selbst. Sobald das Gerät eine Adresse hat, führt **Öffnen** zu seiner Weboberfläche. Nach einem Neustart wartet die Seite, bis das Gerät wieder im WLAN ist, und findet die Adresse erneut.

## Serieller Monitor

Der Reiter **Serieller Monitor** zeigt, was das Gerät ausgibt. Filtern, Pausieren, Zeitstempel und Speichern als Textdatei sind möglich. Auch Neustart, WLAN-Einrichtung und das Zurücksetzen aller Einstellungen (mit Rückfrage) gehen von hier aus. WLAN-Passwörter in Debug-Ausgaben werden unkenntlich gemacht.

### Absturzbericht

Stürzt das Gerät ab, erscheint ein Bericht mit verständlicher Ursache und der Aufrufliste mit Funktionsnamen und Quelldateien. **Bericht kopieren** kopiert ihn für eine Fehlermeldung. Bei Firmware nach 0.5.231 steht zu jedem Aufruf die genaue Quellzeile. Bei älterer Firmware und beim vorkompilierten WLAN-Code von Espressif zeigt der Bericht den Anfang der Funktion und schreibt das dazu.

Bei Firmware von dieser Seite geht das automatisch: Die Seite erkennt Version und Gerät und lädt die passenden Symbole. Weicht der Build ab, steht das im Bericht. Unter **Absturz-Auswertung** lassen sich Version und Gerät von Hand wählen.

![Absturzbericht](docs/screenshots/monitor-crash.png)

## Reiter Gerät

- **Geräteinformationen**: Typ, Name, Firmware, Build, ID, MAC- und IP-Adresse
- **WLAN-Einstellungen**: WLAN jederzeit setzen oder ändern
- **Aktionen**: Neustart, LED-Test, Neustart per Befehl, Einstellungen zurücksetzen (mit Rückfrage)

![Reiter Gerät](docs/screenshots/device.png)

## Fehlerbehebung

| Problem | Lösung |
|---|---|
| Die Port-Liste ist leer | Anderes Kabel und anderen USB-Port probieren. CP210x- oder CH340-Treiber installieren (Windows). Andere Programme schließen, die den Port nutzen: Arduino IDE, AmbiBack USB Flasher, Terminal-Programme. |
| „Der ESP32 hat nicht geantwortet“ | Manche Kamera-Boards haben keinen automatischen Boot-Modus. **BOOT** (IO0) halten, **RESET** (EN) kurz drücken, **BOOT** loslassen, dann neu starten. |
| Die Seite verlangt noch einmal **BOOT** und **RESET** | Das Board hat neu gestartet, als der Browser die Geschwindigkeit gewechselt hat. Tasten wie angezeigt drücken, die Seite wartet eine Minute. Sie schreibt dann mit 115200 Baud, auch beim nächsten Mal. Unter **Optionen** lässt sich die höhere Geschwindigkeit wieder versuchen. |
| Flashen bricht mittendrin ab | Der Flasher versucht es von selbst mit niedrigerer Geschwindigkeit und beginnt beim nächsten Mal mit der, die funktioniert hat. Hilft das nicht, ein kürzeres Kabel oder einen USB-Port direkt am Computer nehmen. |
| „Der USB-Port ließ sich nicht wieder öffnen“ | Die Firmware ist installiert. Andere Programme schließen, die den Port nutzen, Gerät ab- und wieder anstecken und **Gerät verbinden** drücken. |
| „Das Gerät hat nicht von selbst neu gestartet“ | Die Firmware ist installiert. **RESET** am Gerät drücken. |
| WLAN verbindet nicht | Name und Passwort prüfen (Groß-/Kleinschreibung). Der ESP32 kann nur 2,4-GHz-Netze. |
| „Dieser Browser kann nicht auf serielle USB-Ports zugreifen“ | Chrome, Edge oder Opera auf einem Desktop-Computer verwenden. |

Alles läuft im Browser. Das WLAN-Passwort geht per USB direkt an das Gerät und wird nirgendwo sonst hin gesendet.

## Funktionsweise

- Die Firmware wird von den GitHub Actions von [ambiback-firmware](https://github.com/ambiback/ambiback-firmware) für alle 13 Gerätetypen gebaut und bei jedem Release als `ambiback-firmware-<version>.zip` veröffentlicht.
- Der Deploy-Workflow dieses Repositorys kopiert die neuesten Releases in die Seite (`public/firmware/`), damit der Browser sie vom selben Ursprung lädt. Jede Datei wird vor dem Flashen gegen die SHA-256-Prüfsumme im Manifest geprüft.
- Geflasht wird mit [esptool-js](https://github.com/espressif/esptool-js) über [Web Serial](https://developer.mozilla.org/docs/Web/API/Web_Serial_API).
- Die WLAN-Einrichtung nutzt [Improv Wi-Fi Serial](https://www.improv-wifi.com/serial/). Ältere Firmware ohne Improv bekommt stattdessen den AmbiBack-Seriellbefehl `%WIFI:`.

Eigene Firmware mit eigenen Optionen bauen? Dafür gibt es den Windows-[AmbiBack USB Flasher](https://github.com/ambiback/ambiback-flasher).

## Entwicklung

Siehe [README.md](README.md#development).

## Lizenz

GPL-3.0, siehe [LICENSE](LICENSE). Fremdkomponenten: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
