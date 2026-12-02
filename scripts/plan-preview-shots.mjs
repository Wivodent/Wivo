/**
 * DEV ONLY: screenshots of treatment plans, releases 1 to 3
 * (dev/planPreview.tsx): the builder with the board's Plan A in Light and
 * Contrast, its map views, a new plan, a laptop and a narrow window; the
 * patient card's Treatment plans panel; Settings -> Patient price list with
 * its treatment plan part; the options for the patient in en, et, ru and lv,
 * the doctor's look at them, and the PDF's page; Visits & payment, a moved
 * chip, Accept with its code, and an accepted plan.
 * By a headless Edge or Chrome, with no database.
 *
 *   npm run plan:shots             → docs/plan-preview/*.png
 *   NET_DEBUG=1 npm run plan:shots → the page's errors too
 */
import { createServer } from 'vite'
import { spawn } from 'child_process'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { tmpdir } from 'os'

const OUT = resolve(process.argv[2] ?? 'docs/plan-preview')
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

const PORT = 5189
const CDP = 9349
const base = `http://localhost:${PORT}/plan-preview.html`
/** English, so the clicks below find their words. */
const LANG = 'lang=en'

/** Each screen: where it starts, the window, and the clicks that reach it (text or aria-label, in English). */
const SHOTS = [
  // The builder (the board PlanBuilder): Plan A, 3 120 / -156 / 2 964.
  { name: 'builder-light', query: '?page=builder&theme=hele', steps: [], size: [1440, 900] },
  { name: 'builder-contrast', query: '?page=builder&theme=contrast', steps: [], size: [1440, 900] },
  // An item open: its material (in-house / partner and days), shade or "Decide later", price.
  { name: 'builder-item-light', query: '?page=builder&theme=hele', steps: [{ css: '[data-plan-item]', nth: 3 }], size: [1440, 1000] },
  { name: 'builder-only-plan', query: '?page=builder&theme=hele', steps: [/^Only plan$/], size: [1440, 900] },
  { name: 'builder-today', query: '?page=builder&theme=contrast', steps: [/^Today$/], size: [1440, 900] },
  { name: 'builder-option-b', query: '?page=builder&theme=hele', steps: [/^Plan B$/], size: [1440, 900] },
  { name: 'builder-new', query: '?page=new&theme=hele', steps: [], size: [1440, 900] },
  { name: 'builder-laptop', query: '?page=builder&theme=hele', steps: [], size: [1366, 768] },
  { name: 'builder-narrow', query: '?page=builder&theme=hele', steps: [], size: [820, 1180] },
  // The patient card's Treatment plans panel (Details & visits).
  { name: 'panel-light', query: '?page=panel&theme=hele', steps: [], size: [900, 520] },
  { name: 'panel-contrast', query: '?page=panel&theme=contrast', steps: [], size: [900, 520] },
  // Settings -> Patient price list: a service's treatment plan part, and the step kinds.
  { name: 'settings-light', query: '?page=settings&theme=hele', steps: [{ css: '[data-preview-services] .overflow-hidden button' }, /^The patient's words in each language$/], scroll: true },
  { name: 'settings-contrast', query: '?page=settings&theme=contrast', steps: [{ css: '[data-preview-services] .overflow-hidden button', nth: 1 }], scroll: true },
  // Release 2: the options for the patient (the board PlanOptions), full screen, in each of the plan's four languages.
  { name: 'options-en', query: '?page=options&theme=hele&plang=en', steps: [], size: [1600, 1000] },
  { name: 'options-et', query: '?page=options&theme=hele&plang=et', steps: [], size: [1600, 1000] },
  { name: 'options-ru', query: '?page=options&theme=hele&plang=ru', steps: [], size: [1600, 1000] },
  { name: 'options-lv', query: '?page=options&theme=hele&plang=lv', steps: [], size: [1600, 1000] },
  { name: 'options-lv-contrast', query: '?page=options&theme=contrast&plang=lv', steps: [], size: [1600, 1000] },
  { name: 'options-tablet', query: '?page=options&theme=hele&plang=en', steps: [], size: [1180, 820] },
  // The doctor's look at them ("Next · compare options"), with "Show to patient" and the PDF.
  { name: 'options-compare', query: '?page=compare&theme=hele&plang=lv', steps: [], size: [1600, 1000] },
  // The PDF's page (the HTML printToPDF gets), in Latvian and in English.
  { name: 'pdf-lv', query: '?page=pdf&plang=lv', steps: [], size: [900, 1300] },
  { name: 'pdf-en', query: '?page=pdf&plang=en', steps: [], size: [900, 1300] },
  // Release 3: Visits & payment (the board PlanVisits): Plan A in four visits, 678 / 0 / 988 / 798, the deposit first.
  { name: 'visits-light', query: '?page=builder&theme=hele', steps: [{ css: '[data-plan-visits-open]' }], size: [1440, 1100] },
  { name: 'visits-contrast', query: '?page=builder&theme=contrast', steps: [{ css: '[data-plan-visits-open]' }], size: [1440, 1100] },
  // A chip moved by the keyboard's "Move here": the e.max fit to visit 1, marked "earlier than the step before it plus its wait".
  { name: 'visits-moved', query: '?page=builder&theme=hele', steps: [{ css: '[data-plan-visits-open]' }, { css: '[data-plan-visit="4"] [data-plan-chip]' }, { css: '[data-plan-visit="1"] [data-plan-move-here]' }], size: [1440, 1100] },
  { name: 'visits-narrow', query: '?page=builder&theme=hele', steps: [{ css: '[data-plan-visits-open]' }], size: [820, 1180] },
  // Accept: the checklist, and the fresh code asked on "Accept plan · book 4 visits".
  { name: 'accept-light', query: '?page=builder&theme=hele', steps: [{ css: '[data-plan-visits-open]' }, { css: '[data-plan-next-accept]' }], size: [1440, 900] },
  { name: 'accept-contrast', query: '?page=builder&theme=contrast', steps: [{ css: '[data-plan-visits-open]' }, { css: '[data-plan-next-accept]' }, { css: '[data-plan-check-agreed] input' }], size: [1440, 900] },
  { name: 'accept-code', query: '?page=builder&theme=hele', steps: [{ css: '[data-plan-visits-open]' }, { css: '[data-plan-next-accept]' }, { css: '[data-plan-check-agreed] input' }, { css: '[data-plan-accept-button]' }], dialog: true, size: [1440, 900] },
  // Accepted: the booked visits, the frozen schedule, "Invoice this visit", New version and Cancel plan.
  { name: 'visits-accepted', query: '?page=builder&theme=hele&state=accepted', steps: [{ css: '[data-plan-visits-open]' }], size: [1440, 1100] },
]

const server = await createServer({ configFile: resolve('vite.plan-preview.config.ts'), logLevel: 'error' })
await server.listen()
mkdirSync(OUT, { recursive: true })
const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(tmpdir(), 'wivo-plan-preview')}`,
  '--disable-gpu', '--hide-scrollbars', '--lang=en-US', 'about:blank'])
let ws = null
try {
  let tabs = []
  for (let i = 0; i < 100 && !tabs.length; i++) {
    try { tabs = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).filter(x => x.type === 'page') } catch { /* starting */ }
    if (!tabs.length) await new Promise(r => setTimeout(r, 150))
  }
  ws = new WebSocket(tabs[0].webSocketDebuggerUrl)
  await new Promise(r => { ws.onopen = r })
  let id = 0
  const pending = new Map()
  ws.onmessage = e => {
    const m = JSON.parse(String(e.data))
    // NET_DEBUG=1: the page's own errors, as they happen.
    if (process.env.NET_DEBUG && (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error'))) console.error('[page]', JSON.stringify(m.params).slice(0, 600))
    pending.get(m.id)?.(m); pending.delete(m.id)
  }
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const run = async expr => (await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })).result?.result?.value
  const settle = () => run('await new Promise(r => setTimeout(r, 400)); return true')

  /** Click the nth element a selector finds. */
  const clickCss = async ({ css, nth = 0 }) => {
    const ok = await run(`for (let i = 0; i < 40; i++) { const el = document.querySelectorAll(${JSON.stringify(css)})[${nth}]; if (el) { el.click(); return true } await new Promise(r => setTimeout(r, 100)) } return false`)
    if (!ok) throw new Error(`nothing to click: ${css}`)
    await settle()
  }

  /** Click the first button or link whose text or aria-label matches. */
  const click = async (what) => {
    const test = what instanceof RegExp ? `new RegExp(${JSON.stringify(what.source)}, ${JSON.stringify(what.flags)})` : null
    const ok = await run(`
      const want = ${JSON.stringify(typeof what === 'string' ? what : '')}
      const re = ${test ?? 'null'}
      const hit = el => { const s = [(el.getAttribute('aria-label') ?? ''), (el.textContent ?? '').trim()]; return s.some(x => re ? re.test(x.trim()) : x.includes(want)) }
      for (let i = 0; i < 40; i++) {
        const el = [...document.querySelectorAll('button, a, [role=button]')].find(hit)
        if (el) { el.click(); return true }
        await new Promise(r => setTimeout(r, 100))
      }
      return false`)
    if (!ok) throw new Error(`nothing to click: ${what}`)
    await settle()
  }

  await send('Page.enable')
  if (process.env.NET_DEBUG) await send('Runtime.enable')
  // A first visit warms Vite (it optimises the dependencies and reloads once): without it the first shot came out blank.
  await send('Page.navigate', { url: `${base}?page=builder&theme=hele` })
  await run(`for (let i = 0; i < 300; i++) { if ((document.querySelector('[data-plan-builder], main')?.textContent?.length ?? 0) > 200) return true; await new Promise(r => setTimeout(r, 100)) } return false`)
  await run('await new Promise(r => setTimeout(r, 1500)); return true')
  for (const shot of SHOTS) {
    const [w, h] = shot.size ?? [1280, 900]
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: shot.mobile ? 2 : 1, mobile: !!shot.mobile })
    await send('Page.navigate', { url: `${base}${shot.query}` })
    await run(`for (let i = 0; i < 300; i++) { if ((document.querySelector('[data-plan-builder], main')?.textContent?.length ?? 0) > 200) return true; await new Promise(r => setTimeout(r, 100)) } return false`)
    await settle()
    for (const step of shot.steps) await (step && typeof step === 'object' && 'css' in step ? clickCss(step) : click(step))
    // Typed into a field, as a person would (the search).
    if (shot.type) await run(`const el = document.querySelector(${JSON.stringify(shot.type[0])}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${JSON.stringify(shot.type[1])}); el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return true`)
    if (shot.dialog) await run(`for (let i = 0; i < 60; i++) { if (document.querySelector('[role=dialog]')) return true; await new Promise(r => setTimeout(r, 100)) } return false`)
    if (process.env.NET_DEBUG) console.error('[text]', shot.name, String(await run('return document.body.innerText')).slice(0, 300).replace(/s+/g, ' '))
    // A shot with its own size is the window as it is (a dialog as tall as the window).
    if (shot.size) {
      await settle()
      const png = await send('Page.captureScreenshot', { format: 'png' })
      const file = join(OUT, `${shot.name}.png`)
      writeFileSync(file, Buffer.from(png.result.data, 'base64'))
      console.log(file)
      continue
    }
    // The whole page, not only the window: the window made as tall as the page.
    const area = JSON.stringify('main')
    const height = Math.max(h, Math.ceil(Number(await run(`const s = document.querySelector(${area}); return s ? s.scrollHeight + s.getBoundingClientRect().top + 8 : document.documentElement.scrollHeight`)) || h))
    await send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 1, mobile: false })
    await settle()
    const png = await send('Page.captureScreenshot', { format: 'png' })
    const file = join(OUT, `${shot.name}.png`)
    writeFileSync(file, Buffer.from(png.result.data, 'base64'))
    console.log(file)
  }
} finally {
  ws?.close()
  proc.kill()
  await server.close()
}
