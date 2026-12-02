// Boards that could not flash at the full speed, with the speed that worked: USB chip and device
// type. Many boards share one USB chip, so the chip alone would slow down other devices too.
const KEY = 'boardBauds'
const OLD_KEY = 'slowBoards' // list of keys that needed 115200 baud
const ROM_BAUD = 115200

function read() {
  try {
    const map = JSON.parse(localStorage.getItem(KEY))
    if (map && typeof map === 'object' && !Array.isArray(map)) return map
    const old = JSON.parse(localStorage.getItem(OLD_KEY))
    return Array.isArray(old) ? Object.fromEntries(old.map((k) => [k, ROM_BAUD])) : {}
  } catch {
    return {}
  }
}

function write(map) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map))
    localStorage.removeItem(OLD_KEY)
  } catch {
    /* storage blocked */
  }
}

const keyOf = (deviceId, info) => `${deviceId}@${info?.usbVendorId}:${info?.usbProductId}`

// The speed that worked last time, or null when the full speed worked.
export const slowBaud = (deviceId, info) => read()[keyOf(deviceId, info)] || null
export const hasSlowBoard = (deviceId) => Object.keys(read()).some((k) => k.startsWith(`${deviceId}@`))

export function rememberSlowBaud(deviceId, info, baud) {
  write({ ...read(), [keyOf(deviceId, info)]: baud })
}

export function forgetSlowBoards(deviceId) {
  write(Object.fromEntries(Object.entries(read()).filter(([k]) => !k.startsWith(`${deviceId}@`))))
}
