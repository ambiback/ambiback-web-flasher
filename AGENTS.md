# AmbiBack Web Flasher – Agent Guide

Browser app (React 19 + Vite 7, plain JavaScript) that flashes AmbiBack firmware over Web Serial, shows a serial monitor, decodes crash backtraces and sets Wi-Fi over Improv. Deployed to GitHub Pages.

## Contracts with ambiback-firmware

The firmware repo's `release-builds` workflow produces `ambiback-firmware-<version>.zip`:

- `manifest.json` (schema 1): `version`, `core`, `date`, `devices.<id>` with `label`, `define` (ESP32_DEVICE_TYPE name), `baud`, `flash.mode/freq`, `parts[] {offset, path, sha256}`, `symbols`, `buildId`.
- `<id>/symbols.json`: `{version, buildId, device, symbols: [[start, size, function, "file:line"], …]}` sorted by start.
- `<id>/lines.json` (optional manifest key `lines`): address to file:line, format in `ambiback-firmware/docs/crash-symbols.md`. Read by `src/debug/lines.js`; used only when its `buildId` equals the one of `symbols.json`.
- Boot banner on Serial: `[AmbiBack] version=<v> build=<id> device=<define>`.
- Serial commands: `%NAME:` + raw UTF-8 data, strings end with 0x00, **no length prefix** (`ambiback-firmware/docs/serial-protocol.md`).

Change both sides together when one of these changes. `src/firmware/catalog.js` and `scripts/fetch-firmware.mjs` read the manifest; `src/serial/ambiCommands.js` has the banner parser and commands.

## Test builds

`scripts/fetch-firmware.mjs --prs` publishes the newest build of open firmware pull requests with the label `test-build` in `firmware/pr-<number>-<run id>/`; the index entry has `test {pr, title, commit, url}`. Never publish builds of forks (`scripts/prBuilds.mjs`). A test build has the same version number as a release: identify entries by `entryId()` (`src/firmware/versions.js`), never by version, and preselect with `defaultEntry()`.

## Rules

- Only one reader may own the serial port. After flashing, `withPortReleased(fn, { reset: true })` reopens the port and then resets the chip (do not use `loader.after()`). Use `SerialSession.withPortReleased()` for esptool-js; never read the port elsewhere.
- Web Serial cannot change the speed of an open port, and reopening it restarts some boards. `Loader` in `src/serial/flasher.js` reports that as `BaudChangeError`; `src/serial/slowBoards.js` remembers the board. Check both when updating esptool-js (they override `connect` and `_connectAttempt`).
- Every user-visible text goes through `t()` in `src/i18n.jsx`, in English and German.
- Keep protocol code free of React and covered by `test/*.test.js` (`npm test`).
- Before committing: `npm run lint && npm test && npm run build`.
- Device pictures are named `public/devices/<id>.png` after the manifest device id.
- `src/serial/deviceMonitor.js` finds type, version and IP by polling `%INFO:` (Improv as fallback). When a device type is added to the firmware, add its `AMBIBACK_NAME` to `TYPE_TO_DEFINE` there.
- `src/debug/crash.js` collects crashes. A crash keeps the firmware it happened on; never decode it with symbols of a later flash.
- Colors are tokens in `src/index.css` with a dark and a light value; text needs a contrast of 4.5:1 in both.
