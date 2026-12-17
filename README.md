# AmbiBack Web Flasher

**English** · [Deutsch](README.de.md)

Install [AmbiBack](https://github.com/ambiback) firmware on an ESP32 over USB, right in the browser. No Arduino IDE, no esptool and no Windows program needed.

**Open it:** https://ambiback.github.io/ambiback-web-flasher/

![Install page](docs/screenshots/install.png)

## Status

- New project. Tested on real hardware (a plain ESP32 with a CP210x USB chip and an M5Stack camera board): flashing, falling back to a lower speed and remembering it for the board, restarting, and switching to the serial monitor with the start messages. The device status, Wi-Fi setup and the crash report have so far **only been tested with a simulated device**. [Testers wanted](https://github.com/ambiback/ambiback-web-flasher/issues/16). How the firmware itself works on your board goes into [this firmware issue](https://github.com/ambiback/ambiback-firmware/issues/30).
- AmbiBack devices have not been on sale for around five years. This tool is for DIY use, with no product support. More at [ambiback.de](https://www.ambiback.de/).

## What you need

- **Chrome, Edge or Opera on a desktop computer** (Windows, macOS, Linux or ChromeOS). Firefox, Safari and phones/tablets cannot access USB serial ports from a web page.
- A USB **data** cable (many cables only charge).
- On Windows the USB driver of your board: [Silicon Labs CP210x](https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers) or [WCH CH340/CH9102](https://www.wch-ic.com/downloads/CH341SER_EXE.html). macOS and Linux usually have them built in.

## Install the firmware

1. Plug the ESP32 into the computer.
2. Open the web flasher and pick your device from the pictures. If AmbiBack firmware already runs on it, press **Connect device** and the page detects and selects the type by itself.
3. Keep the newest version, or pick an older one. **Test builds** at the end of the list are unreleased changes, see [below](#test-builds).
4. Press **Install firmware** and choose the USB port in the browser's list.
5. Wait until the firmware is written. The page restarts the device, reconnects and switches to the **Serial monitor**, where the start messages appear. If reconnecting does not work, it stays on **Install** and says what to do.
6. Press **Set up Wi-Fi…** in the monitor, enter your Wi-Fi name and password, press **Connect**. The same form is also on **Install**, below the progress. The page shows the address of the device when it is online. If the device still knows your Wi-Fi, it goes online by itself.

![After the installation](docs/screenshots/install-done.png)

Tick **Erase the whole flash first** only if the device behaves strangely after an update. It removes all saved settings, including Wi-Fi.

## Test builds

Under **Test builds** the version list shows builds of open pull requests of ambiback-firmware, to try out a change over USB without downloading anything. They are untested. To go back, install the newest release the same way.

![Test build selected](docs/screenshots/test-build.png)

Maintainers: give the pull request the label `test-build`. Its newest successful build appears a few minutes after the build finishes (only if the firmware repository has the secret `WEB_FLASHER_DISPATCH_TOKEN`, otherwise within about an hour), or at once after **Run workflow** on [Deploy to GitHub Pages](https://github.com/ambiback/ambiback-web-flasher/actions/workflows/deploy.yml). It disappears when the label is removed or the pull request is closed. Builds of forks are never published. Artifacts expire after 30 days; push or re-run the build then.

## Device status

After **Connect device** the page asks the device what it is. The bar at the top shows type, name, firmware version and Wi-Fi state on every tab. The same happens after an installation. As soon as the device has an address, the **Open** button leads to its web interface. After a restart the page waits until the device is back on Wi-Fi and finds the address again.

## Serial monitor

The **Serial monitor** tab shows what the device prints. You can filter, pause, show timestamps and save the log as a text file. You can also restart the device, set up Wi-Fi and reset all settings (asks first). Wi-Fi passwords in debug output are masked.

### Crash report

When the device crashes, a report appears with the cause in plain words and the call stack with function names and source files. **Copy report** copies it for a bug report. Firmware newer than 0.5.231 gives the exact source line of each call. For older firmware, and for precompiled Espressif Wi-Fi code, the report shows where the function starts and says so.

This works automatically for firmware published on this site: the page recognizes version and device and loads the matching symbols. If the build differs, the report says so. Under **Crash decoding** you can choose version and device by hand.

![Crash report](docs/screenshots/monitor-crash.png)

## Device tab

- **Device information**: type, name, firmware, build, ID, MAC and IP address
- **Wi-Fi settings**: set or change Wi-Fi at any time
- **Actions**: restart, LED test, restart by command, reset settings (asks first)

![Device tab](docs/screenshots/device.png)

## Troubleshooting

| Problem | What to do |
|---|---|
| The port list is empty | Try another cable and USB port. Install the CP210x or CH340 driver (Windows). Close other programs that use the port: Arduino IDE, AmbiBack USB Flasher, serial terminals. |
| "The ESP32 did not answer" | Some camera boards have no automatic boot mode. Hold **BOOT** (IO0), press and release **RESET** (EN), release **BOOT**, then start again. |
| The page asks for **BOOT** and **RESET** again | The board restarted when the browser changed the speed. Press the buttons as shown; the page waits for a minute. It then writes at 115200 baud, also next time. **Options** lets you try the higher speed again. |
| Flashing stops in the middle | The flasher retries at lower speeds by itself and starts at the speed that worked next time. If it still fails, try a shorter cable or a USB port directly on the computer. |
| "The USB port could not be opened again" | The firmware is installed. Close other programs that use the port, unplug the device, plug it in and press **Connect device**. |
| "The device did not restart by itself" | The firmware is installed. Press **RESET** on the device. |
| Wi-Fi does not connect | Check name and password (case matters). The ESP32 only supports 2.4 GHz networks. |
| "This browser cannot access USB serial ports" | Use Chrome, Edge or Opera on a desktop computer. |

Everything runs in your browser. The Wi-Fi password goes straight to the device over USB and is not sent anywhere else.

## How it works

- Firmware is built by the GitHub Actions of [ambiback-firmware](https://github.com/ambiback/ambiback-firmware) for all 13 device types and published as `ambiback-firmware-<version>.zip` on each release.
- The deploy workflow of this repository copies the newest releases into the site (`public/firmware/`), so the browser loads them from the same origin. Each file is checked against the SHA-256 in the manifest before flashing.
- Flashing uses [esptool-js](https://github.com/espressif/esptool-js) over [Web Serial](https://developer.mozilla.org/docs/Web/API/Web_Serial_API).
- Wi-Fi setup uses [Improv Wi-Fi Serial](https://www.improv-wifi.com/serial/). Older firmware without Improv gets the AmbiBack `%WIFI:` serial command instead.

Want to build your own firmware with your own options? Use the Windows [AmbiBack USB Flasher](https://github.com/ambiback/ambiback-flasher).

## Development

Requires Node.js 20 or newer.

```sh
npm install
npm run dev          # http://localhost:5173
npm test             # protocol unit tests
npm run lint
npm run build
```

Firmware for local testing:

```sh
node scripts/fetch-firmware.mjs                    # newest firmware releases
node scripts/fetch-firmware.mjs --zip ambiback-firmware-0.5.231.zip   # a CI artifact you downloaded
node scripts/fetch-firmware.mjs --run <run-id>     # artifact of an ambiback-firmware workflow run (needs GITHUB_TOKEN)
node scripts/fetch-firmware.mjs --prs              # also the test builds of pull requests (needs GITHUB_TOKEN)
```

In development builds, `window.__ambiback.feed('text\n')` feeds fake serial output into the monitor.

| Folder | Content |
|---|---|
| `src/serial/` | Web Serial session, esptool-js wrapper, AmbiBack commands, Improv |
| `src/debug/` | Backtrace decoding |
| `src/firmware/` | Firmware index, manifests, downloads with checksum check |
| `src/pages/` | Install, Serial monitor, Device |
| `scripts/fetch-firmware.mjs` | Copies firmware builds into `public/firmware/` |
| `test/` | Unit tests (`node --test`) |

The serial protocol is described in [ambiback-firmware/docs/serial-protocol.md](https://github.com/ambiback/ambiback-firmware/blob/main/docs/serial-protocol.md).

## License

GPL-3.0, see [LICENSE](LICENSE). Third-party components: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
