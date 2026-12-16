/**
 * DEV ONLY: screenshots of app.wivodent.com's screens with made-up data
 * (src/renderer/src/dev/networkPreview.tsx, no server) into
 * docs/network-preview/ (or the folder given): a phone (390 × 844) and a
 * computer (1280 × 900; the net2- set of docs/NETWORK-V2.md at 1440 × 960).
 * Starts the preview's Vite server and a headless Edge or Chrome, and clicks
 * through the app as a person would.
 *
 *   npm run network:shots [-- out-folder]
 *   CHROME=/path/to/browser npm run network:shots
 */
import { createServer } from 'vite'
import { spawn } from 'child_process'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { tmpdir } from 'os'

const OUT = resolve(process.argv[2] ?? 'docs/network-preview')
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

const PORT = Number(process.env.PORT ?? 5182)
const CDP = Number(process.env.CDP ?? 9342)
const base = `http://localhost:${PORT}/network-preview.html`
/** English, so the clicks below find their words. */
const LANG = 'lang=en'

/** Each screen: where it starts, the window, and the clicks that reach it (text or aria-label, in English). */
const SHOTS = [
  { name: 'signin', query: '?signedOut=1', steps: [] },
  { name: 'orders', steps: [] },
  { name: 'order', steps: ['OZ-2041'] },
  { name: 'conversation', steps: ['OZ-2041', /^(Messages|Conversation)/] },
  { name: 'new-order', steps: ['New order'] },
  { name: 'messages', steps: [/^Messages/] },
  { name: 'messages-open', steps: [/^Messages/, 'OZ-2041'] },
  { name: 'clinics', steps: [/^Labs$/] },
  { name: 'profile', steps: [/^Profile$/] },
  { name: 'order-wide', wide: true, steps: ['OZ-2041'] },
  // The new look (docs/NETWORK-V2.md): ONLY=net2- npm run network:shots -- docs/job-preview
  { name: 'net2-desktop-my-orders', size: [1440, 960], steps: [] },
  { name: 'net2-desktop-order-header', size: [1440, 960], steps: ['OZ-2041'] },
  { name: 'net2-desktop-new-order', size: [1440, 960], steps: ['OZ-2041', 'Order again', /^Next/] },
  { name: 'net2-desktop-new-order-send', size: [1440, 960], steps: ['OZ-2041', 'Order again', /^Next/, /^Next/] },
  { name: 'net2-desktop-labs', size: [1440, 960], steps: ['Labs and clinics'] },
  { name: 'net2-desktop-profile', size: [1440, 960], steps: [/^Profile$/] },
  { name: 'net2-phone-orders', fold: true, steps: [] },
  { name: 'net2-phone-order', steps: ['OZ-2041'] },
  { name: 'net2-phone-new-order', fold: true, steps: ['OZ-2041', 'Order again', /^Next/] },
  { name: 'net2-phone-new-order-whole', steps: ['OZ-2041', 'Order again', /^Next/] },
  { name: 'net2-phone-add-file', fold: true, steps: ['OZ-2041', { pick: [['upper-scan.stl', 8_600_000], ['shade-photo.jpg', 412_000]] }] },
  { name: 'net2-phone-send', steps: ['OZ-2041', 'Order again', /^Next/, /^Next/] },
  { name: 'net2-phone-messages', fold: true, steps: ['OZ-2041', /^Messages · /] },
  { name: 'net2-phone-messages-tab', fold: true, steps: [/^Messages/] },
  { name: 'net2-phone-labs', fold: true, steps: [/^Labs$/] },
  { name: 'net2-phone-profile', steps: [/^Profile$/] },
  { name: 'net2-phone-signin', fold: true, query: '?signedOut=1', steps: [] },
  // A shared bar (order v4, sql/191; ?bars=1): the case as sent, and Order again into the form with bars on.
  { name: 'framework-network-order', query: '?bars=1', steps: ['OZ-2043'] },
  { name: 'framework-network-builder', query: '?bars=1', steps: ['OZ-2043', 'Order again', /^Next · teeth/] },
]

const server = await createServer({ configFile: resolve('vite.network-preview.config.ts'), logLevel: 'error', server: { port: PORT, strictPort: true } })
await server.listen()
mkdirSync(OUT, { recursive: true })
const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(tmpdir(), 'wivo-network-preview')}`,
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

  /** Choose made-up files ([name, bytes]) in Add file, as the file dialog would. */
  const pick = async (files) => {
    const ok = await run(`
      for (let i = 0; i < 40; i++) {
        const input = document.querySelector('[data-add-file] input')
        if (input) {
          const dt = new DataTransfer()
          for (const [name, size] of ${JSON.stringify(files)}) dt.items.add(new File([new Uint8Array(size)], name))
          input.files = dt.files
          input.dispatchEvent(new Event('change', { bubbles: true }))
          return true
        }
        await new Promise(r => setTimeout(r, 100))
      }
      return false`)
    if (!ok) throw new Error('no Add file on this screen')
    await settle()
  }

  await send('Page.enable')
  if (process.env.NET_DEBUG) await send('Runtime.enable')
  // A headless browser has no GPU, so Wivo Glass would draw itself without blur: the shots show it as a phone or a laptop does.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    try { localStorage.setItem('wivo.glassLight', JSON.stringify({ reduce: false, auto: false, chosen: true, noticeSeen: true })) } catch {}
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      if (kind === 'webgl' || kind === 'experimental-webgl') return { getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1, loseContext() {} }), getParameter: () => 'Preview GPU' }
      return real.call(this, kind, ...rest)
    }` })
  // ONLY=framework- npm run network:shots: only the shots whose name starts so.
  for (const shot of SHOTS.filter(x => !process.env.ONLY || x.name.startsWith(process.env.ONLY))) {
    const desk = !!shot.wide || !!shot.size
    const [w, h] = shot.size ?? (shot.wide ? [1280, 900] : [390, 844])
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: desk ? 1 : 2, mobile: !desk })
    await send('Page.navigate', { url: `${base}?${LANG}${shot.query ? `&${shot.query.slice(1)}` : ''}` })
    await run(`for (let i = 0; i < 100; i++) { if (document.querySelector('main')?.textContent?.length > 20) return true; await new Promise(r => setTimeout(r, 100)) } return false`)
    await settle()
    for (const step of shot.steps) await (step.pick ? pick(step.pick) : click(step))
    if (process.env.NET_DEBUG) console.error('[text]', shot.name, String(await run('return document.body.innerText')).slice(0, 300).replace(/s+/g, ' '))
    // The whole page, not only the window: the window made as tall as the page. `fold`: what the phone shows first, tabs where they are.
    const height = shot.fold ? h : Math.max(h, Math.ceil(Number(await run('return document.documentElement.scrollHeight')) || h))
    await send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: desk ? 1 : 2, mobile: !desk })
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
