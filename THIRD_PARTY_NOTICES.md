# Third-party notices

## Bundled into the site

| Component | Author | License |
|---|---|---|
| [esptool-js](https://github.com/espressif/esptool-js) | Espressif Systems | Apache-2.0 |
| [pako](https://github.com/nodeca/pako) (used by esptool-js) | Andrei Tuputcyn, Vitaly Puzrin | MIT and Zlib |
| [atob-lite](https://github.com/hughsk/atob-lite) (used by esptool-js) | Hugh Kennedy | MIT |
| [React](https://react.dev/), React DOM | Meta Platforms, Inc. and affiliates | MIT |

## Served by the site, not part of this repository

The firmware files under `firmware/` are copied from the releases of [ambiback-firmware](https://github.com/ambiback/ambiback-firmware) (GPL-3.0) at deploy time. They contain the ESP32 Arduino core and the libraries listed in that repository's notices, each under its own license.

## Graphics

The device pictures in `public/devices/` are taken from [ambiback-flasher](https://github.com/ambiback/ambiback-flasher), except `m5cams3.png` (M5Stack Unit CamS3 5MP): an AI-generated rendering made for this project, modelled on the product photos; it is not a vendor photo. The icon (`public/icon.svg`) was made for this project and is licensed under GPL-3.0.
