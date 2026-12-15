/**
 * Reduce transparency removes every backdrop-filter (Kevin, 2026-12-16):
 * Glass light (lib/glassLight, <html data-glass="solid">) must leave no blur
 * anywhere, the cost on a slow computer being the blur itself. Drives the
 * real shell (the job preview's ?page=overview and ?page=board, made-up jobs,
 * no database) in a headless Edge or Chrome at 1440 x 900 and asks the browser
 * for the computed backdrop-filter of every element and its ::before and
 * ::after, with the notifications open and a probe that asks for a blur of
 * its own. In Wivo Glass without it, the same pages do blur (so the check
 * sees something). Skipped where no browser is installed.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'vite'

const BROWSERS = [
  process.env.CHROME,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter((p): p is string => !!p)
const browser = BROWSERS.find(p => existsSync(p))
const PORT = 5195
const CDP = 9353

/** Every element (and pseudo-element) whose computed backdrop-filter is not none. */
const BLURRED = `
  const out = []
  for (const el of document.querySelectorAll('*')) {
    for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(el, pseudo)
      const f = cs.backdropFilter || cs.webkitBackdropFilter || 'none'
      const wf = cs.webkitBackdropFilter || 'none'
      if (f !== 'none' || wf !== 'none') out.push((el.tagName.toLowerCase()) + (pseudo ?? '') + '.' + String(el.className).slice(0, 60) + ' ' + f)
    }
  }
  return { blurred: out, solid: document.documentElement.dataset.glass === 'solid', count: document.querySelectorAll('*').length }`

type Blurred = { blurred: string[]; solid: boolean; count: number }

describe.skipIf(!browser)('Reduce transparency removes every backdrop-filter', () => {
  it('Overview and the Jobs board in Wivo Glass: blur without it, none with it', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      cacheDir: join(tmpdir(), 'wivo-vite-glass-light'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    const profile = mkdtempSync(join(tmpdir(), 'wivo-glass-light-'))
    const proc = spawn(browser!, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, 'about:blank'])
    let ws: WebSocket | null = null
    try {
      let tabs: { type: string; webSocketDebuggerUrl: string }[] = []
      for (let i = 0; i < 100 && !tabs.length; i++) {
        try { tabs = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).filter((x: { type: string }) => x.type === 'page') } catch { /* starting */ }
        if (!tabs.length) await new Promise(r => setTimeout(r, 150))
      }
      ws = new WebSocket(tabs[0].webSocketDebuggerUrl)
      await new Promise(r => { ws!.onopen = r })
      let id = 0
      const pending = new Map<number, (v: unknown) => void>()
      ws.onmessage = e => { const m = JSON.parse(String(e.data)); pending.get(m.id)?.(m); pending.delete(m.id) }
      const send = (method: string, params = {}) => new Promise<{ result?: { result?: { value?: unknown } } }>(r => {
        const i = ++id; pending.set(i, r as (v: unknown) => void); ws!.send(JSON.stringify({ id: i, method, params }))
      })
      const run = async <T>(expr: string): Promise<T> => {
        const r = (await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })) as
          { result?: { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } } }
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'the page threw')
        return r.result?.result?.value as T
      }
      const waitFor = async (selector: string, tries: number) => {
        for (let i = 0; i < tries; i++) {
          if (await run<boolean>(`return !!document.querySelector(${JSON.stringify(selector)})`).catch(() => false)) return true
          await new Promise(r => setTimeout(r, 100))
        }
        return false
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

      for (const page of ['overview', 'board']) {
        for (const light of [false, true]) {
          const label = `${page}${light ? ' light' : ''}`
          await send('Page.navigate', { url: `http://localhost:${PORT}/job-preview.html?page=${page}&theme=glass${light ? '&glass=light' : ''}` })
          // The first load compiles the page: up to two minutes.
          expect(await waitFor('[data-top-bar]', 1200), label).toBe(true)
          expect(await waitFor('main .card, main [data-job-card], main [data-column]', 300), label).toBe(true)
          // A floating panel open too (the notifications, frosted), and a probe with a blur of its own:
          // whatever asks for a blur, a rule of its own or one written on it, gets none in Glass light.
          await run(`document.querySelector('[data-notification-bell]')?.click(); return true`)
          expect(await waitFor('[data-notifications]', 50), label).toBe(true)
          await run(`const p = document.createElement('div'); p.dataset.probe = '1'
            p.style.cssText = 'position:fixed;inset:0 auto auto 0;width:40px;height:40px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)'
            document.querySelector('main').appendChild(p); return true`)
          await run(`await new Promise(r => setTimeout(r, 300)); return true`)
          const seen = await run<Blurred>(BLURRED)
          expect(seen.blurred.some(b => b.startsWith('div.') && b.includes('blur(6px)')), label).toBe(!light)
          expect(seen.count, label).toBeGreaterThan(200)
          expect(seen.solid, label).toBe(light)
          if (light) expect(seen.blurred, label).toEqual([])
          else expect(seen.blurred.length, label).toBeGreaterThan(0)
        }
      }
    } finally {
      ws?.close()
      try {
        const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json() as { webSocketDebuggerUrl: string }
        const b = new WebSocket(webSocketDebuggerUrl)
        await new Promise(r => { b.onopen = r; b.onerror = r })
        b.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
        await new Promise(r => { b.onclose = r; setTimeout(r, 5000) })
      } catch { /* it never started */ }
      proc.kill()
      await server.close()
      for (let i = 0; i < 40; i++) {
        try { rmSync(profile, { recursive: true, force: true }); break } catch { await new Promise(r => setTimeout(r, 250)) }
      }
    }
  }, 300_000)
})
