// Boards that restarted when the port was reopened for a higher speed: USB chip and device type.
// Many boards share one USB chip, so the chip alone would slow down other devices too.
const KEY = 'slowBoards'

function read() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* storage blocked */
  }
}

const keyOf = (deviceId, info) => `${deviceId}@${info?.usbVendorId}:${info?.usbProductId}`

export const isSlowBoard = (deviceId, info) => read().includes(keyOf(deviceId, info))
export const hasSlowBoard = (deviceId) => read().some((k) => k.startsWith(`${deviceId}@`))

export function rememberSlowBoard(deviceId, info) {
  if (!isSlowBoard(deviceId, info)) write([...read(), keyOf(deviceId, info)])
}

export function forgetSlowBoards(deviceId) {
  write(read().filter((k) => !k.startsWith(`${deviceId}@`)))
}
