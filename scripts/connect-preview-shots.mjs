/**
 * DEV ONLY: a screenshot of every "Connect Wivo to your clinic" preview state
 * (src/renderer/src/dev/connectPreview.tsx), Light and Contrast, into
 * docs/connect-preview/ (or the folder given). Starts the preview's Vite
 * server, then a headless Edge or Chrome per state, as chart-preview-shots.mjs.
 *
 *   npm run connect:shots [-- out-folder]
 *   CHROME=/path/to/browser npm run connect:shots
 */
import { createServer } from 'vite'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'fs'
import { join, resolve } from 'path'
import { tmpdir } from 'os'

const OUT = resolve(process.argv[2] ?? 'docs/connect-preview')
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

// The state names, read from the page itself (one list).
const src = readFileSync(resolve('src/renderer/src/dev/connectPreview.tsx'), 'utf8')
const states = [...src.slice(src.indexOf('export const PREVIEWS')).matchAll(/^  '([a-z0-9-]+)': /gm)].map(m => m[1])

const run = (args) => promisify(execFile)(browser, args, { timeout: 120000 })
const server = await createServer({ configFile: resolve('vite.connect-preview.config.ts') })
await server.listen()
const base = 'http://localhost:5184/connect-preview.html'
mkdirSync(OUT, { recursive: true })
const profile = join(tmpdir(), 'wivo-connect-preview-profile')
for (let i = 0; i < 2; i++) await run(['--headless=new', `--user-data-dir=${profile}`, '--disable-gpu', `--screenshot=${join(OUT, '_warmup.png')}`, `${base}?state=desktop-enter`])
for (const state of states) {
  for (const theme of ['hele', 'contrast']) {
    const file = join(OUT, `${state}-${theme === 'hele' ? 'light' : 'contrast'}.png`)
    await run([
      '--headless=new', `--user-data-dir=${profile}`, '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=3000',
      `--window-size=${state.startsWith('web-') ? '500,900' : state.startsWith('desktop-claim') ? '1100,1000' : '1100,820'}`, `--screenshot=${file}`,
      `${base}?state=${state}&theme=${theme}`,
    ])
    console.log(file)
  }
}
await server.close()
try { rmSync(join(OUT, '_warmup.png')) } catch { /* none */ }
