/**
 * Settings -> Case setup's lists, driven in a headless Edge or Chrome on the
 * job preview (dev/jobPreview.tsx, the real settings store, no database;
 * ?lists=demo: dev/previewCaseLists), 2.4.3:
 *  - "Add from Wivo catalogue": grouped; one click adds an entry with its
 *    catalogue id; "+ New" adds one by name; a name edited; one hidden ("Show
 *    hidden"); one moved up;
 *  - ONE materials list: Settings -> Materials shows the same entries in the
 *    same order, and the column older builds read (`materjalid`) is the shown
 *    names; Edit job's material list is that list, without the hidden one;
 *  - "Add to your list?" after a machine typed under "Other..." in Edit job
 *    puts it on the machines list (Settings -> Machines shows it).
 * Skipped where no browser is installed.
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
const PORT = 5187
const CDP = 9347

describe.skipIf(!browser)('Settings -> Case setup: the clinic\'s own lists, one materials list, "Add to your list?"', () => {
  it('catalogue, + New, edit, hide, reorder; Settings -> Materials and Edit job read the same list; a typed machine added', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      // Its own dependency cache: another browser test's server optimising the same cache at the same
      // time makes Vite reload the page in the middle of this one.
      cacheDir: join(tmpdir(), 'wivo-vite-case-lists'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    const proc = spawn(browser!, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(tmpdir(), `wivo-case-lists-${Date.now()}`)}`,
      '--disable-gpu', '--lang=en-US', 'about:blank'])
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
      const wait = (sel: string) => run<boolean>(`for (let i = 0; i < 300; i++) { if (document.querySelector(${JSON.stringify(sel)})) return true; await new Promise(r => setTimeout(r, 100)) } return false`)
      const tick = 'await new Promise(r => setTimeout(r, 250))'
      /** Click the first button whose text starts so. */
      const clickText = (re: RegExp) => run<boolean>(`
        for (let i = 0; i < 200; i++) {
          const el = [...document.querySelectorAll('button, a, [role=button]')].find(b => [b.getAttribute('aria-label') ?? '', (b.textContent ?? '').trim()].some(x => ${re.toString()}.test(x.trim())))
          if (el) { el.click(); ${tick}; return true }
          await new Promise(r => setTimeout(r, 100))
        }
        return false`)
      const click = (sel: string) => run<boolean>(`const el = document.querySelector(${JSON.stringify(sel)}); if (!el || el.disabled) return false; el.click(); ${tick}; return true`)
      const setValue = (sel: string, value: string, proto = 'HTMLInputElement') => run<boolean>(`
        const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false
        el.focus()
        Object.getOwnPropertyDescriptor(${proto}.prototype, 'value').set.call(el, ${JSON.stringify(value)})
        el.dispatchEvent(new Event(${JSON.stringify(proto === 'HTMLSelectElement' ? 'change' : 'input')}, { bubbles: true }))
        ${tick}; return true`)
      const ids = (list: string) => run<string[]>(`return [...document.querySelectorAll('[data-list=${list}] [data-entry]')].map(e => e.getAttribute('data-entry'))`)
      /** A page of the preview, once drawn (the store and the shim load first). */
      const open = async (url: string) => {
        await send('Page.navigate', { url })
        await new Promise(r => setTimeout(r, 300))
        for (let i = 0; i < 400; i++) {
          if (((await run<number>(`return document.querySelector('aside, main, form')?.textContent?.length ?? 0`)) ?? 0) > 200) return
          await new Promise(r => setTimeout(r, 100))
        }
      }
      const stored = () => run<{ materjalid: string[]; masinad: string[] }>(`return JSON.parse(localStorage.getItem('wivo_settings_v2'))`)

      // ── Settings -> Case setup, with the demo clinic's lists ─────────────
      await open(`http://localhost:${PORT}/job-preview.html?page=settings&lists=demo&theme=hele`)
      if (process.env.DEBUG_PAGE) console.log('[page]', await run<string>('return document.body.innerText.slice(0, 400)'))
      expect(await clickText(/^Case setup/)).toBe(true)
      expect(await wait('[data-list=materials] [data-entry]')).toBe(true)
      expect(await ids('materials')).toEqual(['clinic:Zirkoon HT', 'clinic:E.max', 'clinic:PMMA ajutine', 'ivoclar-emax-cad'])

      // Wivo's catalogue, grouped by kind; one click adds KATANA with its catalogue id.
      expect(await click('[data-catalogue=materials]')).toBe(true)
      expect(await run<number>(`return document.querySelectorAll('[data-catalogue-panel=materials] [data-catalogue-group]').length`)).toBeGreaterThan(5)
      expect(await run<boolean>(`return document.querySelector('[data-catalogue-entry=ivoclar-emax-cad]').disabled`)).toBe(true)
      expect(await click('[data-catalogue-entry=kuraray-katana-stml]')).toBe(true)
      expect((await ids('materials')).at(-1)).toBe('kuraray-katana-stml')

      // + New: a material by name.
      expect(await clickText(/^New material$/)).toBe(true)
      expect(await setValue('[data-new-entry-form] input', 'Zolid Gen-X')).toBe(true)
      expect(await run<boolean>(`document.querySelector('[data-new-entry-form] button[type=submit]').click(); ${tick}; return true`)).toBe(true)
      expect((await ids('materials')).at(-1)).toBe('clinic:Zolid Gen-X')

      // Edit a name (committed with Enter, or on leaving the field).
      expect(await setValue('[data-entry="clinic:E.max"] input[aria-label=Product]', 'E.max Press')).toBe(true)
      await run(`document.querySelector('[data-entry="clinic:E.max"] input[aria-label=Product]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); ${tick}; return true`)

      // Hide PMMA: gone from the list, behind "Show hidden (2)" (the demo already hides one).
      expect(await click('[data-hide="clinic:PMMA ajutine"]')).toBe(true)
      expect(await ids('materials')).not.toContain('clinic:PMMA ajutine')
      expect(await run<string>(`return document.querySelector('[data-list=materials]').closest('section').querySelector('[data-show-hidden]').textContent`)).toBe('Show hidden (2)')

      // Move Zolid up one.
      expect(await run<boolean>(`document.querySelector('[data-entry="clinic:Zolid Gen-X"] button[aria-label="Move up"]').click(); ${tick}; return true`)).toBe(true)
      const order = ['clinic:Zirkoon HT', 'clinic:E.max', 'ivoclar-emax-cad', 'clinic:Zolid Gen-X', 'kuraray-katana-stml']
      expect(await ids('materials')).toEqual(order)

      // The column older builds read: the shown names, in that order.
      const names = ['Zirkoon HT', 'E.max Press', 'Ivoclar IPS e.max CAD', 'Zolid Gen-X', 'Kuraray Noritake KATANA Zirconia STML']
      expect((await stored()).materjalid).toEqual(names)

      // ── Settings -> Materials: the same list (no seed this time: what was saved) ──
      await open(`http://localhost:${PORT}/job-preview.html?page=settings&theme=hele`)
      expect(await clickText(/^Materials/)).toBe(true)
      expect(await wait('[data-list=materials] [data-entry]')).toBe(true)
      expect(await ids('materials')).toEqual(order)
      expect(await run<boolean>(`return !!document.querySelector('[data-one-list]')`)).toBe(true)

      // ── Edit job: the material list is that list, the hidden one left out ──
      await open(`http://localhost:${PORT}/job-preview.html?job=single&theme=hele`)
      expect(await clickText(/^Edit$/)).toBe(true)
      expect(await wait('form[data-job-edit]')).toBe(true)
      await run(`for (let i = 0; i < 40; i++) { const el = document.querySelector('[data-case-column="chart"] ul li:first-child button'); if (el) { el.click(); break } await new Promise(r => setTimeout(r, 100)) } ${tick}; return true`)
      const options = await run<string[]>(`
        const label = [...document.querySelectorAll('label')].find(l => l.textContent.trim() === 'Material')
        return [...document.getElementById(label.htmlFor).options].map(o => o.textContent)`)
      expect(options.slice(1, -1)).toEqual(names)

      // A machine typed under "Other...": "Add to your list?", then on the list.
      expect(await run<boolean>(`
        const label = [...document.querySelectorAll('label')].find(l => l.textContent.trim().startsWith('Machine'))
        const sel = document.getElementById(label.htmlFor)
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, '__other')
        sel.dispatchEvent(new Event('change', { bubbles: true })); ${tick}
        const input = sel.parentElement.querySelector('input')
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Programat P710')
        input.dispatchEvent(new Event('input', { bubbles: true })); ${tick}
        const offer = document.querySelector('[data-add-to-list=machines] button'); if (!offer) return false
        offer.click(); ${tick}
        return !document.querySelector('[data-add-to-list=machines]') && sel.value === 'Programat P710'`)).toBe(true)
      expect((await stored()).masinad).toContain('Programat P710')

      // ── Settings -> Machines shows it ──
      await open(`http://localhost:${PORT}/job-preview.html?page=settings&theme=hele`)
      expect(await clickText(/^Machines/)).toBe(true)
      expect(await wait('[data-list=machines] [data-entry]')).toBe(true)
      expect(await run<string[]>(`return [...document.querySelectorAll('[data-list=machines] [data-entry] input')].map(i => i.value)`)).toContain('Programat P710')
    } finally {
      ws?.close()
      proc.kill()
      await server.close()
    }
  }, 180_000)
})
