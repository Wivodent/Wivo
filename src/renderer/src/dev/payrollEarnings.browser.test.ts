/**
 * Payroll → Earnings shows the same money after pay setting moved to Pay
 * rates (2.6.0, Kevin 2026-12-16): for every person on the preview data, their
 * row, "To pay this month", "Not paid yet", "Unsettled from earlier" and the
 * unpaid lines, and the month's tiles, exactly as recorded before the change.
 *
 * The preview's dates follow the clock, so the page runs with the clock fixed
 * at 16 December 2026, 12:00 UTC. RECORD=1 prints what the page shows now
 * instead of comparing.
 *
 * This drives the real Payroll page (the job preview's ?page=payroll, made-up
 * people, rules and jobs, no database) in a headless Edge or Chrome. Skipped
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
const PORT = 5198
const CDP = 9358

/** The clock, fixed: `new Date()` and `Date.now()` give this moment; every other use of Date is as usual. */
const FIXED_CLOCK = `(() => {
  const Real = Date
  const at = Real.UTC(2026, 11, 16, 12, 0, 0)
  class Fixed extends Real {
    constructor(...a) { if (a.length === 0) super(at); else super(...a) }
    static now() { return at }
  }
  globalThis.Date = Fixed
})()`

/** Every person's earnings as the Earnings tab shows them, each opened in turn. */
const READ = `
  const clean = el => (el?.innerText ?? '').replace(/\\s+/g, ' ').trim()
  const rows = () => [...document.querySelectorAll('main button[aria-expanded]')].filter(b => b.querySelector('[data-avatar]'))
  const out = { tiles: clean(document.querySelector('[data-pay-tiles]')), people: [] }
  for (let i = 0; i < rows().length; i++) {
    const row = rows()[i]
    row.click()
    await new Promise(r => setTimeout(r, 400))
    const inner = row.closest('.space-y-3').children[1]
    const parts = [...inner.children]
    const grid = parts.at(-1)
    out.people.push({
      row: clean(row),
      // The month's figures, Unsettled from earlier, and the last grid's first card: "Not paid yet".
      money: [...parts.slice(0, -1).map(clean), clean(grid.querySelector('section'))],
    })
    row.click()
    await new Promise(r => setTimeout(r, 200))
  }
  return out`

type Read = { tiles: string; people: { row: string; money: string[] }[] }

/** Recorded on the preview data before pay setting moved to Pay rates (16 December 2026); "1 lines" since reads "1 line". */
const BEFORE: Read = RECORDED_BEFORE()

describe.skipIf(!browser)('Payroll → Earnings: the same money for everyone', () => {
  it('every person\'s figures and the month\'s tiles are unchanged', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      cacheDir: join(tmpdir(), 'wivo-vite-payroll-earnings'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    const profile = mkdtempSync(join(tmpdir(), 'wivo-payroll-earnings-'))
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

      await send('Page.enable')
      await send('Page.addScriptToEvaluateOnNewDocument', { source: FIXED_CLOCK })
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
      await send('Page.navigate', { url: `http://localhost:${PORT}/job-preview.html?page=payroll&theme=glass` })
      // The first load compiles the page: up to two minutes.
      let ready = false
      for (let i = 0; i < 1200 && !ready; i++) {
        ready = await run<boolean>(`return !!document.querySelector('[data-pay-tiles]') && document.querySelectorAll('main button[aria-expanded] [data-avatar]').length > 3`).catch(() => false)
        if (!ready) await new Promise(r => setTimeout(r, 100))
      }
      expect(ready).toBe(true)
      await new Promise(r => setTimeout(r, 800))

      const now = await run<Read>(READ)
      if (process.env.RECORD) { console.log(JSON.stringify(now, null, 2)); return }
      expect(now.tiles).toBe(BEFORE.tiles)
      expect(now.people.map(p => p.row)).toEqual(BEFORE.people.map(p => p.row))
      for (let i = 0; i < BEFORE.people.length; i++) expect(now.people[i].money, BEFORE.people[i].row).toEqual(BEFORE.people[i].money)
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

function RECORDED_BEFORE(): Read {
  return {
    "tiles": "Employees, gross (December 2026) 1125.00 € Employer taxes (0%) 0.00 € Total cost to clinic 1125.00 €",
    "people": [
      {
        "row": "KE Kevin owner No pay rules set 0.00 € gross",
        "money": [
          "To pay this month 0.00 € gross Not paid yet 0 lines Nothing paid yet Confirm payout No unpaid work in this period.",
          "Not paid yet Add a pay rule to start calculating."
        ]
      },
      {
        "row": "MA Mari-Liis 1 rule · 0 unpaid lines · 0 assigned done jobs · 3 jobs need attention 0.00 € gross",
        "money": [
          "To pay this month 0.00 € gross Not paid yet 0 lines Nothing paid yet Confirm payout No unpaid work in this period.",
          "Not paid yet No unpaid work in this period."
        ]
      },
      {
        "row": "JA Jaan 1 rule · 1 unpaid line · 1 assigned done job · 3 jobs need attention 90.00 € gross",
        "money": [
          "To pay this month 90.00 € gross Not paid yet 1 line Nothing paid yet Confirm payout Confirms 1 line, 90.00 €, as one payout",
          "Not paid yet 17.12.26 Work · Sild · TF-FO-261202-023 3 × 30.00 90.00 €"
        ]
      },
      {
        "row": "TE Tehnik 1 rule · 1 unpaid line · 1 assigned done job · 3 jobs need attention 35.00 € gross",
        "money": [
          "To pay this month 35.00 € gross Not paid yet 1 line Nothing paid yet Confirm payout Confirms 1 line, 35.00 €, as one payout",
          "Not paid yet 16.12.26 Work · Kroon · TF-FO-261201-022 1 × 35.00 35.00 €"
        ]
      },
      {
        "row": "AN Anna 1 rule · 1 unpaid line · 0 assigned done jobs · 1 job needs attention Earlier months 11000.00 € 1000.00 € gross",
        "money": [
          "To pay this month 1000.00 € gross Not paid yet 1 line Nothing paid yet Confirm payout Confirms 1 line, 1000.00 €, as one payout",
          "UNSETTLED FROM EARLIER 11 months 11000.00 € Done jobs that never had a payout confirmed. Open to see.",
          "Not paid yet 31.12.26 Monthly salary 2026-12-01 – 2026-12-31 1 × 1000.00 1000.00 €"
        ]
      },
      {
        "row": "LU Luks No pay rules set · 1 job needs attention 0.00 € gross",
        "money": [
          "To pay this month 0.00 € gross Not paid yet 0 lines Nothing paid yet Confirm payout No unpaid work in this period.",
          "Not paid yet Add a pay rule to start calculating."
        ]
      },
      {
        "row": "KR Kristi No pay rules set · 1 job needs attention 0.00 € gross",
        "money": [
          "To pay this month 0.00 € gross Not paid yet 0 lines Nothing paid yet Confirm payout No unpaid work in this period.",
          "Not paid yet Add a pay rule to start calculating."
        ]
      }
    ]
  }
}
