/**
 * The bug on FUL-26-0135 (test copy, 2026-11-30): on a flow job, toggling
 * "Hide skipped stages" in the Simple view kept adding steps to the bar.
 * The cause was on screen only: a flow job holds a step once per item, and the
 * bar keyed its entries by the step's name, so React kept stale copies on
 * every change. Nothing was written: the toggle only shows or hides.
 *
 * This drives the real page (src/renderer/stage-toggle.html, stageToggle.tsx)
 * in a headless Edge or Chrome: hide / show skipped and Simple / Flow, many
 * times, and checks that the steps drawn stay exactly the job's rows and that
 * the page sent no write at all (every request is answered by the page and
 * recorded). Skipped where no browser is installed.
 */
import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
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
const PORT = 5181
const CDP = 9341

/** The reads this page may make; anything else it sends is a write. */
const READS = new Set(['/rest/v1/rpc/may_edit_job_stages', '/rest/v1/rpc/can_move_stage', '/rest/v1/rpc/job_thread'])

describe.skipIf(!browser)('a flow job\'s steps: toggling views never adds a step or writes anything', () => {
  it('hide / show skipped and Simple / Flow, 30 times each', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.chart-preview.config.ts'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
      define: {
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:59999'),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('dev-only-not-a-key'),
      },
    })
    await server.listen()
    const proc = spawn(browser!, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(tmpdir(), 'wivo-stage-toggle')}`, '--disable-gpu', 'about:blank'])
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
      const run = async <T>(expr: string): Promise<T> =>
        (await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })).result?.result?.value as T

      await send('Page.navigate', { url: `http://localhost:${PORT}/stage-toggle.html` })
      // The page is ready when the job's steps are drawn (the Flow view first: three items).
      expect(await run<boolean>(`
        for (let i = 0; i < 200; i++) { if (document.querySelectorAll('[data-node]').length) return true; await new Promise(r => setTimeout(r, 100)) }
        return false`)).toBe(true)

      const rows = await run<{ id: string; skipped_at: string | null }[]>('return window.__rows')
      const all = rows.map(r => r.id).sort()
      const unskipped = rows.filter(r => !r.skipped_at).map(r => r.id).sort()
      const tick = 'await new Promise(r => requestAnimationFrame(() => setTimeout(r, 15)))'
      const bar = `return [...document.querySelectorAll('[data-stage-ref]')].map(li => li.getAttribute('data-stage-ref')).sort()`
      const tab = (n: number) => `document.querySelectorAll('[role=tab]')[${n}].click(); ${tick}`

      // Simple: the bar holds every step the job goes through, once each.
      await run(tab(0))
      expect(await run<string[]>(bar)).toEqual(unskipped)

      // Hide / show skipped, 30 times: shown, every row once; hidden, the unskipped ones once.
      const toggle = `[...document.querySelectorAll('button')].find(b => /vahele|skipped|пропущен/i.test(b.textContent ?? '') && !b.closest('[data-stage-ref]'))`
      expect(await run<boolean>(`return !!${toggle}`)).toBe(true)
      const seen = await run<string[][]>(`
        const out = []
        for (let i = 0; i < 30; i++) {
          ${toggle}.click(); ${tick}
          out.push([...document.querySelectorAll('[data-stage-ref]')].map(li => li.getAttribute('data-stage-ref')).sort())
        }
        return out`)
      seen.forEach((refs, i) => expect(refs).toEqual(i % 2 === 0 ? all : unskipped))

      // Simple / Flow, 30 times: the flow draws each row once, the bar as before.
      const flips = await run<{ nodes: number; bar: string[] }[]>(`
        const out = []
        for (let i = 0; i < 30; i++) {
          ${tab(1)}
          const nodes = document.querySelectorAll('[data-node]').length
          ${tab(0)}
          out.push({ nodes, bar: [...document.querySelectorAll('[data-stage-ref]')].map(li => li.getAttribute('data-stage-ref')).sort() })
        }
        return out`)
      for (const f of flips) {
        expect(f.nodes).toBe(rows.length)
        expect(f.bar).toEqual(unskipped)
      }

      // Nothing written: only reads (job_stage, the job's messages) and the two permission questions.
      const requests = await run<{ method: string; path: string }[]>('return window.__requests')
      const writes = requests.filter(r => !(r.method === 'GET' || (r.method === 'POST' && READS.has(r.path)) || r.method === 'HEAD'))
      expect(writes).toEqual([])
      expect(requests.some(r => r.method === 'GET' && r.path === '/rest/v1/job_stage')).toBe(true)
    } finally {
      ws?.close()
      proc.kill()
      await server.close()
    }
  }, 120_000)
})
