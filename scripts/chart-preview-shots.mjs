/**
 * DEV ONLY: a screenshot of every tooth chart preview state, Light and
 * Contrast, into docs/chart-preview/ (or the folder given). Starts the
 * preview's Vite server, then a headless Edge or Chrome per state.
 *
 *   npm run chart:shots [-- out-folder]   (also three at a 1440 x 900 window: *-laptop.png)
 *   CHROME=/path/to/browser npm run chart:shots   (when Edge / Chrome is elsewhere)
 *   STATES=flow-plan,flow-progress npm run chart:shots   (only these states, no laptop shots)
 *   PORT=5191 npm run chart:shots   (another port, when another preview holds 5180)
 */
import { createServer } from 'vite'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { existsSync, mkdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { tmpdir } from 'os'

const OUT = resolve(process.argv[2] ?? 'docs/chart-preview')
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
const src = readFileSync(resolve('src/renderer/src/dev/chartPreview.tsx'), 'utf8')
const only = process.env.STATES ? process.env.STATES.split(',').map(x => x.trim()) : null
const states = [...src.slice(src.indexOf('export const PREVIEWS')).matchAll(/^  '([a-z0-9-]+)': \{/gm)].map(m => m[1])
  .filter(s => !only || only.includes(s))

/** The window per state: Add Job at a laptop's 1440 (wide from 1280), a full HD screen, and below 1280 (one column). */
function windowFor(state) {
  if (state === 'addjob-narrow') return '1100,1900'
  if (state === 'addjob-full-hd') return '1920,1200'
  if (state.startsWith('addjob-') || state.startsWith('case-') || state.startsWith('framework-')) return '1440,1250'
  if (state.startsWith('patient-')) return '1440,1500'
  if (state === 'flow-phone') return '440,1500'
  if (state === 'flow-fit') return '980,620'
  return state.startsWith('flow-') ? '1480,620' : '880,1500'
}

// Async: the Vite server runs in this same process and must keep answering the browser.
const run = (args) => promisify(execFile)(browser, args, { timeout: 120000 })

const PORT = Number(process.env.PORT ?? 5180)
const server = await createServer({ configFile: resolve('vite.chart-preview.config.ts'), server: { port: PORT, strictPort: true } })
await server.listen()
const base = `http://localhost:${PORT}/chart-preview.html`
mkdirSync(OUT, { recursive: true })
const profile = join(tmpdir(), 'wivo-chart-preview-profile')
// The first load compiles the page and fills the browser's cache: once, unused.
for (let i = 0; i < 2; i++) await run(['--headless=new', `--user-data-dir=${profile}`, '--disable-gpu', `--screenshot=${join(OUT, '_warmup.png')}`, `${base}?state=wisdom-32`])
await run(['--headless=new', `--user-data-dir=${profile}`, '--disable-gpu', `--screenshot=${join(OUT, '_warmup.png')}`, `${base}?state=empty-28`])
for (const state of states) {
  for (const theme of ['hele', 'contrast']) {
    const file = join(OUT, `${state}-${theme === 'hele' ? 'light' : 'contrast'}.png`)
    await run([
      '--headless=new', `--user-data-dir=${profile}`, '--disable-gpu', '--hide-scrollbars',
      `--window-size=${windowFor(state)}`, `--screenshot=${file}`,
      `${base}?state=${state}&theme=${theme}`,
    ])
    console.log(file)
  }
}
// At a laptop's window: the map fits the height it has (MouthMap useAvailableHeight).
for (const state of only ? [] : ['empty-28', 'empty-32', 'missing-alternate-32']) {
  const file = join(OUT, `${state}-laptop.png`)
  await run([
    '--headless=new', `--user-data-dir=${profile}`, '--disable-gpu', '--hide-scrollbars',
    '--window-size=1440,900', `--screenshot=${file}`,
    `${base}?state=${state}&theme=hele`,
  ])
  console.log(file)
}
await server.close()
try { (await import('fs')).rmSync(join(OUT, '_warmup.png')) } catch { /* none */ }
