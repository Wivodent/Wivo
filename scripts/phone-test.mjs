/**
 * npm run phone:test — the phone app against the TEST COPY, served on this
 * computer's network, with the address and a QR code in the terminal to open
 * it on a phone on the same Wi-Fi. The same server as `npm run mobile:test`
 * (test mode: config/test-copy.env, no .env read). Steps: docs/PHONE-TESTING.md.
 * Ctrl+C stops it.
 */
import { networkInterfaces } from 'node:os'
import { createServer } from 'vite'
import qrcode from 'qrcode-generator'

const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|docker|tailscale|zerotier|vpn|loopback|^utun|^bridge/i
const WIFI = /wi-?fi|wlan|wireless|^en0$/i

/** This computer's private IPv4 addresses, the likely Wi-Fi one first. */
function lanAddresses() {
  const found = []
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.internal || (a.family !== 'IPv4' && a.family !== 4)) continue
      if (!/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) continue
      const rank = (VIRTUAL.test(name) ? 100 : 0) + (WIFI.test(name) ? 0 : 10) + (a.address.startsWith('192.168.') ? 0 : 1)
      found.push({ name, address: a.address, rank })
    }
  }
  return found.sort((a, b) => a.rank - b.rank)
}

/** The QR code in half blocks, black on white whatever the terminal's colours, with its quiet zone. */
function terminalQr(text) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount(), quiet = 3
  const dark = (r, c) => r >= 0 && c >= 0 && r < n && c < n && qr.isDark(r, c)
  const lines = []
  for (let r = -quiet; r < n + quiet; r += 2) {
    let line = '  '
    for (let c = -quiet; c < n + quiet; c++) {
      line += `\x1b[${dark(r, c) ? 30 : 97};${dark(r + 1, c) ? 40 : 107}m▀`
    }
    lines.push(line + '\x1b[0m')
  }
  return lines.join('\n')
}

const server = await createServer({
  configFile: 'vite.mobile.config.ts',
  mode: 'test',
  clearScreen: false,
  server: { host: true },
})
await server.listen()
const port = server.httpServer.address().port
const addresses = lanAddresses()

console.log('\n  Wivo phone app, TEST COPY\n')
if (addresses.length === 0) {
  console.log('  This computer has no local network address. Connect it to the same Wi-Fi as the phone and run the command again.')
  console.log(`  On this computer: http://localhost:${port}\n`)
} else {
  const url = `http://${addresses[0].address}:${port}`
  console.log(terminalQr(url))
  console.log(`\n  On the phone (same Wi-Fi):  ${url}   (${addresses[0].name})`)
  for (const a of addresses.slice(1)) console.log(`  If that does not open:      http://${a.address}:${port}   (${a.name})`)
  console.log(`  On this computer:           http://localhost:${port}`)
  console.log('\n  Point the iPhone camera at the code. Ctrl+C stops the server.\n')
}
