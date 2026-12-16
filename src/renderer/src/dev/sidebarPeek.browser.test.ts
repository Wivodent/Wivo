/**
 * The icon sidebar opens on hover (Kevin, 2026-12-14). In a narrow window the
 * menu shows its icons only; resting the pointer on it opens the full menu
 * (names, group titles, badges) as a layer over the page, which does not move.
 * It closes after the pointer leaves, at once on a click; Tab opens it, Esc
 * closes it; on a touch screen the logo opens it. In a wide window nothing
 * pops up. Folded by hand in a wide window, it opens on hover just the same
 * (Kevin's window, 2026-12-14). The pointer's type decides, never the
 * `(hover: hover)` media query, which Windows can report as false with a mouse.
 *
 * This drives the real shell (the job preview's ?page=board, made-up jobs, no
 * database) in a headless Edge or Chrome at 1024 x 768. Skipped where no
 * browser is installed.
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
const PORT = 5193
const CDP = 9351

/** The sidebar's state and where the page starts. */
const STATE = `
  const aside = document.querySelector('[data-sidebar]')
  const panel = aside.firstElementChild
  const page = aside.nextElementSibling
  return {
    mode: aside.dataset.sidebar,
    open: panel.hasAttribute('data-sidebar-open'),
    asideWidth: Math.round(aside.getBoundingClientRect().width),
    panelWidth: Math.round(panel.getBoundingClientRect().width),
    pageLeft: Math.round(page.getBoundingClientRect().left),
    pageWidth: Math.round(page.getBoundingClientRect().width),
    names: [...aside.querySelectorAll('nav [role=group] > p')].map(p => p.textContent),
    // The names fade in and out with the menu (they stay for a screen reader): shown means mostly opaque.
    overview: [...aside.querySelectorAll('nav button span')].some(s => s.textContent.trim() === 'Overview' && Number(getComputedStyle(s).opacity) > 0.5),
    titles: [...aside.querySelectorAll('nav button')].filter(b => b.title).length,
    focusInside: aside.contains(document.activeElement),
  }`
type State = { mode: string; open: boolean; asideWidth: number; panelWidth: number; pageLeft: number; pageWidth: number; names: string[]; overview: boolean; focusInside: boolean; titles: number }

describe.skipIf(!browser)('the icon sidebar opens on hover, over the page', () => {
  it('hover, leave, a click, Tab and Esc, a touch screen\'s logo; nothing in a wide window', async () => {
    const root = resolve(__dirname, '../../../..')
    const server = await createServer({
      configFile: join(root, 'vite.job-preview.config.ts'),
      // Its own dependency cache: in the full run another browser test's server optimises the shared
      // cache at the same time, and the page never loaded (EPERM renaming node_modules/.vite/deps).
      cacheDir: join(tmpdir(), 'wivo-vite-sidebar-peek'),
      server: { port: PORT, strictPort: true },
      logLevel: 'error',
    })
    await server.listen()
    const proc = spawn(browser!, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(tmpdir(), 'wivo-sidebar-peek')}`, '--disable-gpu', 'about:blank'])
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
      const state = () => run<State>(STATE)
      /** Waits (up to 5 s, read from outside the page) until the sidebar is open or closed, its widening or narrowing done. */
      const until = async (open: boolean) => {
        for (let i = 0; i < 100; i++) {
          const s = await state().catch(() => null)
          if (s && s.open === open && s.panelWidth === (open ? 248 : s.asideWidth)) return s
          await new Promise(r => setTimeout(r, 50))
        }
        return state()
      }
      const size = (width: number) => send('Emulation.setDeviceMetricsOverride', { width, height: 768, deviceScaleFactor: 1, mobile: false })
      const move = (x: number, y: number) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      const click = async (x: number, y: number) => {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
      }
      const key = async (k: string, code: string, keyCode: number) => {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode })
      }
      const ready = async () => {
        for (let i = 0; i < 1200; i++) {
          if (await run<boolean>(`return !!document.querySelector('[data-sidebar] nav button') && !!document.querySelector('[data-board-row]')`).catch(() => false)) return true
          await new Promise(r => setTimeout(r, 100))
        }
        return false
      }

      await size(1024)
      await send('Page.navigate', { url: `http://localhost:${PORT}/job-preview.html?page=board&theme=glass` })
      // The first load compiles the page: up to two minutes.
      expect(await ready()).toBe(true)
      await move(600, 400)

      // Icons only, closed.
      const before = await state()
      expect(before.mode).toBe('icons')
      expect(before.open).toBe(false)
      expect(before.asideWidth).toBe(76)
      expect(before.overview).toBe(false)
      // No native tooltips on the icons: the open menu shows the names.
      expect(before.titles).toBe(0)

      // Hover: the full menu, names and group titles, over the page; the page stays where it was.
      // The icons glide to their places with the menu's slide, never in one jump (Kevin 2026-12-16):
      // Overview's icon, read every frame, moves a few pixels at a time.
      await run(`window.__glide = []
        const icon = [...document.querySelectorAll('[data-sidebar] nav button')].find(b => b.textContent.trim() === 'Overview').querySelector('svg')
        const t0 = performance.now()
        const tick = () => { const r = icon.getBoundingClientRect(); window.__glide.push([r.left, r.top]); if (performance.now() - t0 < 1500) requestAnimationFrame(tick) }
        requestAnimationFrame(tick); return true`)
      await move(38, 300)
      const open = await until(true)
      await new Promise(r => setTimeout(r, 1200))
      const glide = await run<[number, number][]>('return window.__glide')
      const steps = glide.slice(1).map((p, i) => Math.max(Math.abs(p[0] - glide[i][0]), Math.abs(p[1] - glide[i][1])))
      const travel = Math.abs(glide.at(-1)![1] - glide[0][1])
      expect(travel).toBeGreaterThan(8)
      // Moving over more than two frames: never one jump (the old code moved in one). How big each
      // step is depends on the frames a busy machine drops (the full suite), so that is not checked.
      expect(steps.filter(s => s > 0).length).toBeGreaterThan(2)
      expect(open.open).toBe(true)
      expect(open.panelWidth).toBe(248)
      expect(open.overview).toBe(true)
      expect(open.names).toEqual(expect.arrayContaining(['Work', 'People', 'Money']))
      expect(open.asideWidth).toBe(before.asideWidth)
      expect(open.pageLeft).toBe(before.pageLeft)
      expect(open.pageWidth).toBe(before.pageWidth)
      // A window too narrow for the full menu: no "Keep menu open".
      expect(await run<number>(`return document.querySelectorAll('[data-sidebar-keep]').length`)).toBe(0)

      // Leave: it closes, sliding back to the icons' width. All the way back it stays above the page:
      // the page was drawn over the narrowing menu, and Glass's cards showed it through them (Kevin 2026-12-16).
      await run(`window.__slide = []
        const aside = document.querySelector('[data-sidebar]'); const panel = aside.firstElementChild; const t0 = performance.now()
        const tick = () => {
          const rail = aside.getBoundingClientRect().width
          const w = panel.getBoundingClientRect().width
          // Points across the narrowing menu, beyond the rail: over the page's cards too.
          if (!panel.hasAttribute('data-sidebar-open')) {
            for (let x = rail + 10; x < w - 6; x += 20) for (const y of [200, 300, 400]) window.__slide.push(aside.contains(document.elementFromPoint(x, y)))
          }
          if (performance.now() - t0 < 2000) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick); return true`)
      await move(700, 400)
      expect((await until(false)).open).toBe(false)
      await new Promise(r => setTimeout(r, 400))
      const slide = await run<boolean[]>('return window.__slide')
      expect(slide.length).toBeGreaterThan(0)
      expect(slide.every(Boolean)).toBe(true)

      // A click on an item closes it at once, the pointer still over the menu.
      await move(38, 300)
      expect((await until(true)).open).toBe(true)
      const at = await run<{ x: number; y: number }>(`const b = [...document.querySelectorAll('[data-sidebar] nav button')].find(b => b.textContent.trim() === 'Calendar').getBoundingClientRect(); return { x: b.left + 20, y: b.top + b.height / 2 }`)
      await click(at.x, at.y)
      const clicked = await state()
      expect(clicked.open).toBe(false)
      await move(700, 400)
      await new Promise(r => setTimeout(r, 500))

      // The keyboard: Tab into the menu opens it, Esc closes it.
      await run(`document.activeElement?.blur(); return true`)
      for (let i = 0; i < 5 && !(await state()).focusInside; i++) await key('Tab', 'Tab', 9)
      const tabbed = await until(true)
      expect(tabbed.focusInside).toBe(true)
      expect(tabbed.open).toBe(true)
      await key('Escape', 'Escape', 27)
      expect((await until(false)).open).toBe(false)
      await run(`document.activeElement?.blur(); return true`)

      // (hover: hover) false, as a Windows window with a touch screen can report: a mouse still opens it.
      // Touch emulation makes the page a touch screen's: (hover: none), as DevTools' device mode does.
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }] })
      expect(await run<boolean>(`return matchMedia('(hover: hover)').matches`)).toBe(false)
      {
        await new Promise(r => setTimeout(r, 200))
        // A pointerenter whose pointerType is "mouse" (React's onPointerEnter is driven by pointerover).
        await run(`document.querySelector('[data-sidebar] nav').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); return true`)
        expect((await until(true)).open).toBe(true)
        await run(`document.querySelector('[data-sidebar] nav').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body })); return true`)
        expect((await until(false)).open).toBe(false)
        // A real mouse moving in, the media query still false.
        await move(38, 300)
        expect((await until(true)).open).toBe(true)
        await move(700, 400)
        expect((await until(false)).open).toBe(false)

        // A touch: tapping an icon opens no menu; tapping the logo does, and a tap outside closes it.
        const tap = async (x: number, y: number) => {
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          await new Promise(r => setTimeout(r, 400))
        }
        const logo = await run<{ x: number; y: number }>(`const r = document.querySelector('[data-sidebar-logo]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }`)
        await tap(logo.x, logo.y)
        expect((await until(true)).open).toBe(true)
        await tap(700, 400)
        expect((await until(false)).open).toBe(false)
      }
      await send('Emulation.setEmulatedMedia', { features: [] })
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })

      // Folded by hand in a wide window (icons only, 1440 px): a hover opens it the same way, over the page.
      await size(1440)
      await move(700, 400)
      const fold = `document.querySelector('[data-account-block] button[aria-haspopup]').click(); await new Promise(r => setTimeout(r, 200));
        [...document.querySelectorAll('[role=menuitem]')].find(b => /Collapse sidebar|Expand sidebar/.test(b.textContent)).click(); return true`
      await run(fold)
      await new Promise(r => setTimeout(r, 500))
      const folded = await state()
      expect(folded.mode).toBe('icons')
      expect(folded.asideWidth).toBe(76)
      expect(folded.open).toBe(false)
      await move(38, 300)
      const foldedOpen = await until(true)
      expect(foldedOpen.open).toBe(true)
      expect(foldedOpen.overview).toBe(true)
      expect(foldedOpen.asideWidth).toBe(76)
      expect(foldedOpen.pageLeft).toBe(folded.pageLeft)
      expect(foldedOpen.pageWidth).toBe(folded.pageWidth)
      // Its foot, above Settings: "Keep menu open" unfolds it for good.
      const keep = `const b = document.querySelector('[data-sidebar-keep]'); const r = b.getBoundingClientRect();
        const next = b.parentElement.nextElementSibling;
        return { kind: b.dataset.sidebarKeep, text: b.textContent.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, aboveSettings: next?.textContent.trim() === 'Settings' }`
      type Keep = { kind: string; text: string; x: number; y: number; aboveSettings: boolean }
      const keepOpen = await run<Keep>(keep)
      expect(keepOpen).toMatchObject({ kind: 'keep', text: 'Keep menu open', aboveSettings: true })
      await click(keepOpen.x, keepOpen.y)
      await new Promise(r => setTimeout(r, 500))
      const kept = await state()
      expect(kept.mode).toBe('wide')
      expect(kept.asideWidth).toBe(248)
      expect(kept.open).toBe(false)
      // The wide menu: the same spot says "Collapse menu", and folds it.
      const collapse = await run<Keep>(keep)
      expect(collapse).toMatchObject({ kind: 'collapse', text: 'Collapse menu', aboveSettings: true })
      await click(collapse.x, collapse.y)
      await new Promise(r => setTimeout(r, 500))
      expect((await state()).mode).toBe('icons')
      await move(700, 400)
      await run(fold)
      await new Promise(r => setTimeout(r, 500))

      // A wide window: the menu is open as always, and a hover adds nothing.
      await size(1440)
      await move(700, 400)
      await new Promise(r => setTimeout(r, 300))
      await move(100, 300)
      await new Promise(r => setTimeout(r, 600))
      const wide = await state()
      expect(wide.mode).toBe('wide')
      expect(wide.open).toBe(false)
      expect(wide.asideWidth).toBe(248)
      expect(wide.overview).toBe(true)
    } finally {
      ws?.close()
      proc.kill()
      await server.close()
    }
  }, 240_000)
})
