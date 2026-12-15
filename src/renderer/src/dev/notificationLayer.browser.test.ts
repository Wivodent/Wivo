/**
 * The notifications list opens on top of the page (Kevin, 2026-12-15). On
 * Overview in Glass it opened behind the cards: it was drawn inside the top
 * bar, and every frosted card is a layer of its own (backdrop-filter), so a
 * card further down the page was painted over it. Now everything that floats
 * is drawn at the body's level on one z-index scale (components/ui/Layer).
 *
 * This drives the real shell (the job preview's ?page=overview, made-up jobs,
 * no database) in a headless Edge or Chrome at 1440 x 900, opens the bell and
 * asks the browser what is on top (elementFromPoint) at the list's centre and
 * near its corners: the list itself, in Glass, Wivo and Contrast. Skipped
 * where no browser is installed.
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
const PORT = 5194
const CDP = 9352

/** What is on top at the list's centre and 12 px in from each corner, and whether a card lies under the centre. */
const ON_TOP = `
  const list = document.querySelector('[data-notifications]')
  if (!list) return null
  const r = list.getBoundingClientRect()
  const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 12, r.top + 12], [r.right - 12, r.top + 12],
    [r.left + 12, r.bottom - 12], [r.right - 12, r.bottom - 12]]
  const onTop = points.map(([x, y]) => list.contains(document.elementFromPoint(x, y)))
  // Under it: what the centre shows with the list out of the way (a card, not the top bar).
  list.style.visibility = 'hidden'
  const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  list.style.visibility = ''
  return { onTop, underIsPage: !!under?.closest('main'), inBody: list.parentElement === document.body,
    width: r.width, height: r.height }`

type OnTop = { onTop: boolean[]; underIsPage: boolean; inBody: boolean; width: number; height: number }

describe.skipIf(!browser)('the notifications list is on top of the page', () => {
  it('on Overview in Glass (and Wivo and Contrast), at its centre and corners', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      // Its own prebundle folder: two preview servers at once (the full suite) rewrote each other's.
      cacheDir: join(tmpdir(), 'wivo-vite-notification-layer'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    // A fresh profile every run (calendarWeek.browser.test: a kept one cached stale prebundled modules).
    const profile = mkdtempSync(join(tmpdir(), 'wivo-notification-layer-'))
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

      for (const theme of ['glass', 'wivo', 'contrast']) {
        await send('Page.navigate', { url: `http://localhost:${PORT}/job-preview.html?page=overview&theme=${theme}` })
        // The first load compiles the page: up to two minutes.
        expect(await waitFor('[data-notification-bell]', 1200), theme).toBe(true)
        expect(await waitFor('main .card', 300), theme).toBe(true)
        await run(`document.querySelector('[data-notification-bell]').click(); return true`)
        expect(await waitFor('[data-notifications]', 50), theme).toBe(true)
        // Placed (it is measured first, then shown), then asked.
        await run(`await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true`)
        const seen = await run<OnTop | null>(ON_TOP)
        expect(seen, theme).not.toBeNull()
        expect(seen!.inBody, theme).toBe(true)
        expect(seen!.width, theme).toBeGreaterThan(200)
        expect(seen!.height, theme).toBeGreaterThan(40)
        // It does lie over the page's cards (the case that broke), and is on top there.
        expect(seen!.underIsPage, theme).toBe(true)
        expect(seen!.onTop, theme).toEqual([true, true, true, true, true])
        // A click elsewhere closes it.
        await run(`document.querySelector('main').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true`)
        await run(`await new Promise(r => setTimeout(r, 50)); return true`)
        expect(await run<boolean>(`return !document.querySelector('[data-notifications]')`), theme).toBe(true)
      }
    } finally {
      ws?.close()
      // The browser closes itself (killing the process it was started as left Edge running, holding the profile).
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
