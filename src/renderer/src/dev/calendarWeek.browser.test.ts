/**
 * The visits week grid starts on Monday, and its header always names the
 * days shown (Kevin, 2026-12-14). The header said "14 Dec – 20 Dec" while
 * the grid showed Su 13 … Sa 19: the sideways strip stepped by its window's
 * width while each week in it was about 12 px wider, so 13 weeks in, the
 * grid was a day early (weekStrip.ts).
 *
 * This drives the real calendar (the job preview's ?page=calendar, made-up
 * visits, no database) in a headless Edge or Chrome and checks, at 1280 and
 * 1920 px, after Next week, after a swipe of one week and after the window
 * changes width: exactly seven days are in view, the first is a Monday, and
 * it is the header's first day. Skipped where no browser is installed.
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
const PORT = 5186
const CDP = 9346

/** What the grid shows: the header's first day and the days whose middle is inside the strip's window. */
const IN_VIEW = `
  const strip = document.querySelector('[data-week-strip]')
  const r = strip.getBoundingClientRect()
  const days = [...strip.querySelectorAll('[data-day]')]
    .map(b => ({ day: b.dataset.day, rect: b.getBoundingClientRect() }))
    .filter(d => d.rect.left + d.rect.width / 2 > r.left && d.rect.left + d.rect.width / 2 < r.right)
    .sort((a, b) => a.rect.left - b.rect.left)
  return { title: document.querySelector('[data-week-title]').dataset.weekTitle, days: days.map(d => d.day),
    firstLeft: days.length ? days[0].rect.left - r.left : null }`

type InView = { title: string; days: string[]; firstLeft: number | null }

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).getDay()
const plusDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function expectMondayFirst(v: InView) {
  expect(v.days).toHaveLength(7)
  expect(weekday(v.days[0])).toBe(1)
  expect(v.days[0]).toBe(v.title)
  expect(v.days[6]).toBe(plusDays(v.title, 6))
  // Lined up with the window's left edge, not a column off.
  expect(Math.abs(v.firstLeft ?? 99)).toBeLessThan(2)
}

describe.skipIf(!browser)('the visits week grid: Monday first, and the header names the days shown', () => {
  it('at 1280 and 1920, after Next week, a swipe and a change of width', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      // Its own prebundle folder: two preview servers at once (the full suite) rewrote each other's.
      cacheDir: join(tmpdir(), 'wivo-vite-calendar-week'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    // A fresh profile on every run: a kept one held Vite's prebundled modules in its cache (served as
    // immutable), and after the modules were bundled again the page mixed two copies of React and never drew.
    const profile = mkdtempSync(join(tmpdir(), 'wivo-calendar-week-'))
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
      const send = (method: string, params = {}) => new Promise<{ result?: { result?: { value?: unknown } } }>(r => {
        const i = ++id; pending.set(i, r as (v: unknown) => void); ws!.send(JSON.stringify({ id: i, method, params }))
      })
      const run = async <T>(expr: string): Promise<T> => {
        const r = (await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })) as
          { result?: { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } } }
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'the page threw')
        return r.result?.result?.value as T
      }
      const size = (width: number) => send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
      // Asked from outside the page, so a navigation under way only means "not yet".
      const ready = async () => {
        for (let i = 0; i < 1200; i++) {
          if (await run<boolean>(`return !!document.querySelector('[data-week-strip] [data-day]')`).catch(() => false)) return true
          await new Promise(r => setTimeout(r, 100))
        }
        return false
      }
      const settle = (ms: number) => run(`await new Promise(r => setTimeout(r, ${ms})); return true`)
      // What the grid shows once it has stopped moving: two reads 200 ms apart agree, up to 15 s.
      // A fixed wait was too short on a busy machine (the full suite), mid-scroll.
      const still = async (): Promise<InView> => {
        let last = await run<InView>(IN_VIEW)
        for (let i = 0; i < 75; i++) {
          await settle(200)
          const now = await run<InView>(IN_VIEW)
          if (JSON.stringify(now) === JSON.stringify(last)) return now
          last = now
        }
        return last
      }

      await size(1280)
      await send('Page.navigate', { url: `http://localhost:${PORT}/job-preview.html?page=calendar&theme=wivo` })
      // The first load compiles the page: up to two minutes.
      expect(await ready()).toBe(true)

      // As it opens: this week, Monday first.
      const first = await still()
      expectMondayFirst(first)

      // Next week (the header's third button): the header and the grid move together.
      await run(`document.querySelector('[data-week-title]').parentElement.querySelectorAll('button')[2].click(); return true`)
      const next = await still()
      expectMondayFirst(next)
      expect(next.title).toBe(plusDays(first.title, 7))

      // A swipe of one week back: the header follows the grid.
      await run(`const s = document.querySelector('[data-week-strip]'); s.scrollLeft -= s.getBoundingClientRect().width; return true`)
      const swiped = await still()
      expectMondayFirst(swiped)
      expect(swiped.title).toBe(first.title)

      // A wider window: still lined up.
      await size(1920)
      expectMondayFirst(await still())

      // And a fresh page at 1920.
      await send('Page.reload')
      expect(await ready()).toBe(true)
      expectMondayFirst(await still())
    } finally {
      ws?.close()
      // The browser closes itself, its helper processes too: killing the process it was started as
      // left the real browser running (Edge hands over to another process), holding the profile.
      try {
        const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json() as { webSocketDebuggerUrl: string }
        const b = new WebSocket(webSocketDebuggerUrl)
        await new Promise(r => { b.onopen = r; b.onerror = r })
        b.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
        await new Promise(r => { b.onclose = r; setTimeout(r, 5000) })
      } catch { /* it never started */ }
      proc.kill()
      await server.close()
      // Gone once the browser has let go of its files.
      for (let i = 0; i < 40; i++) {
        try { rmSync(profile, { recursive: true, force: true }); break } catch { await new Promise(r => setTimeout(r, 250)) }
      }
    }
  }, 240_000)
})
