/**
 * Statistics: every stat tile's words fit inside it, in Wivo Glass, Wivo and
 * Contrast (2.6.0). "Profit per job" (its note on two lines) and "Done on
 * time" (its note and the warning of what it could not see) spilled past a
 * 132 px tile. A row is now at least 132 px and as tall as a tile's words
 * need; a chart's cell adds no height (contain: size), so no row grows on
 * its own.
 *
 * Drives the real Statistics page (the job preview's ?page=stats, made-up
 * jobs, no database) in a headless Edge or Chrome. Skipped where no browser
 * is installed.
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
const PORT = 5199
const CDP = 9359

/** Each tile: its label, and how far its lowest text reaches past its padding (> 0: spills). */
const MEASURE = `
  const tiles = [...document.querySelectorAll('[data-kpi-tile]')].map(el => {
    const box = el.getBoundingClientRect()
    const floor = box.bottom - parseFloat(getComputedStyle(el).paddingBottom)
    let past = -Infinity
    el.querySelectorAll('*').forEach(c => { const r = c.getBoundingClientRect(); if (r.height > 0) past = Math.max(past, r.bottom - floor) })
    return { label: el.querySelector('span')?.textContent ?? '', past: Math.round(past * 10) / 10 }
  })
  const grid = document.querySelector('.panel-cell')?.parentElement
  return { tiles, rows: grid ? getComputedStyle(grid).gridTemplateRows : '' }`

type Measured = { tiles: { label: string; past: number }[]; rows: string }

describe.skipIf(!browser)('Statistics: the tiles hold their words', () => {
  it('nothing spills past a tile in Wivo Glass, Wivo or Contrast, and no row grows by itself', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      cacheDir: join(tmpdir(), 'wivo-vite-stats-tiles'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    const profile = mkdtempSync(join(tmpdir(), 'wivo-stats-tiles-'))
    const proc = spawn(browser!, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, '--disable-gpu', 'about:blank'])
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
      const send = (method: string, params = {}) => new Promise<unknown>(r => {
        const i = ++id; pending.set(i, r); ws!.send(JSON.stringify({ id: i, method, params }))
      })
      const run = async <T>(expr: string): Promise<T> => {
        const r = (await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })) as
          { result?: { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } } }
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'the page threw')
        return r.result?.result?.value as T
      }

      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
      for (const theme of ['glass', 'wivo', 'contrast']) {
        await send('Page.navigate', { url: `http://localhost:${PORT}/job-preview.html?page=stats&theme=${theme}` })
        // The first load compiles the page: up to two minutes.
        let ready = false
        for (let i = 0; i < 1200 && !ready; i++) {
          ready = await run<boolean>(`return document.querySelectorAll('[data-kpi-tile]').length > 4 && document.documentElement.dataset.theme === '${theme}'`).catch(() => false)
          if (!ready) await new Promise(r => setTimeout(r, 100))
        }
        expect(ready, theme).toBe(true)
        await new Promise(r => setTimeout(r, 1200))

        const first = await run<Measured>(MEASURE)
        // The two that spilled are there to be measured.
        expect(first.tiles.map(x => x.label), theme).toEqual(expect.arrayContaining(['Profit per job', 'Done on time']))
        for (const tile of first.tiles) expect(tile.past, `${theme}: ${tile.label}`).toBeLessThanOrEqual(0.5)
        // Every row at least a row unit.
        for (const h of first.rows.split(' ')) expect(parseFloat(h), theme).toBeGreaterThanOrEqual(132)
        // A moment later the rows are as they were: nothing feeds its own height back.
        await new Promise(r => setTimeout(r, 1500))
        expect((await run<Measured>(MEASURE)).rows, theme).toBe(first.rows)
      }
    } finally {
      ws?.close()
      try {
        const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json()
        const b = new WebSocket(webSocketDebuggerUrl)
        await new Promise(r => { b.onopen = r; b.onerror = r })
        b.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
        await new Promise(r => { b.onclose = r; setTimeout(r, 4000) })
      } catch { /* already gone */ }
      proc.kill()
      await server.close()
      try { rmSync(profile, { recursive: true, force: true }) } catch { /* in use a moment longer */ }
    }
  }, 240_000)
})
