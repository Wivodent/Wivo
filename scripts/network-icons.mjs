/**
 * app.wivodent.com's icons on the Contrast navy (Kevin, 2026-12-01: the old
 * cyan is gone): the Wivo tooth from src/renderer/src/assets/Wivo Logo.png,
 * drawn white on the page colour read from the tokens (config/themeTokens.mjs),
 * by a headless Edge or Chrome. Writes src/renderer/mobile-static/network-*.png;
 * the network build serves them as its icons (vite.mobile.config.ts).
 *
 *   node scripts/network-icons.mjs     (again after the navy token changes)
 */
import { execFile } from 'child_process'
import { promisify } from 'util'
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'fs'
import { join, resolve } from 'path'
import { tmpdir } from 'os'
import { networkPageHex } from '../config/themeTokens.mjs'

const BROWSERS = [
  process.env.CHROME,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean)
const browser = BROWSERS.find(p => existsSync(p))
if (!browser) { console.error('No Edge or Chrome found: set CHROME=/path/to/browser'); process.exit(1) }

const NAVY = networkPageHex()
const LOGO = 'data:image/png;base64,' + readFileSync(resolve('src/renderer/src/assets/Wivo Logo.png')).toString('base64')
const OUT = resolve('src/renderer/mobile-static')
/** File, size, and how much of it the tooth fills (a maskable icon keeps it inside the safe circle). */
const ICONS = [
  ['network-icon-192.png', 192, 0.86],
  ['network-icon-512.png', 512, 0.86],
  ['network-icon-maskable-512.png', 512, 0.62],
  ['network-apple-touch-icon.png', 180, 0.86],
]

// The page: the logo's cyan tooth lifted out by its colour (the dark tile around it dropped), white on navy.
const page = (size, fill) => `<!doctype html><html><body style="margin:0;background:${NAVY}">
<canvas id="c" width="${size}" height="${size}" style="display:block"></canvas>
<script>
const img = new Image()
img.onload = () => {
  const c = document.getElementById('c'), x = c.getContext('2d')
  x.fillStyle = '${NAVY}'; x.fillRect(0, 0, ${size}, ${size})
  const s = Math.round(${size} * ${fill}), o = Math.round((${size} - s) / 2)
  const t = document.createElement('canvas'); t.width = s; t.height = s
  const tx = t.getContext('2d'); tx.drawImage(img, 0, 0, s, s)
  const d = tx.getImageData(0, 0, s, s), p = d.data
  for (let i = 0; i < p.length; i += 4) {
    // How cyan the pixel is: green and blue high above red. The tile is dark navy-black: 0.
    const a = Math.max(0, Math.min(1, (Math.min(p[i + 1], p[i + 2]) - p[i] - 30) / 110)) * (p[i + 3] / 255)
    p[i] = 255; p[i + 1] = 255; p[i + 2] = 255; p[i + 3] = Math.round(a * 255)
  }
  tx.putImageData(d, 0, 0)
  x.drawImage(t, o, o)
  document.title = 'done'
}
img.src = '${LOGO}'
</script></body></html>`

const run = promisify(execFile)
const dir = mkdtempSync(join(tmpdir(), 'wivo-icons-'))
try {
  for (const [name, size, fill] of ICONS) {
    const html = join(dir, `${name}.html`)
    writeFileSync(html, page(size, fill))
    await run(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(dir, 'profile')}`,
      `--window-size=${size},${size}`, '--virtual-time-budget=2000', `--screenshot=${join(OUT, name)}`, `file:///${html.replace(/\\/g, '/')}`], { timeout: 60000 })
    console.log(join(OUT, name), size, NAVY)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
