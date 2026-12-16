/**
 * The start splash's timing (startSplash.ts): a main window ready within
 * 300 ms sees no splash, a later one fades it out at once, and nothing is
 * left behind whichever way it goes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  startSplash, splashHtml, FADE_CSS, FADE_MS, PLAY_CSS, SHOW_AFTER_MS, type SplashWindow,
} from './startSplash'

function fakeWindow(load: Promise<void> = Promise.resolve()) {
  const calls: string[] = []
  let destroyed = false
  const win: SplashWindow = {
    loadURL: () => load,
    showInactive: () => { calls.push('show') },
    setAlwaysOnTop: () => { calls.push('onTop') },
    moveTop: () => { calls.push('moveTop') },
    destroy: () => { destroyed = true; calls.push('destroy') },
    isDestroyed: () => destroyed,
    webContents: {
      insertCSS: css => { calls.push(css === PLAY_CSS ? 'play' : css === FADE_CSS ? 'fade' : css); return Promise.resolve() },
    },
  }
  return { win, calls }
}

describe('the start splash', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('the main window ready within 300 ms: never shown, and gone at once', async () => {
    const { win, calls } = fakeWindow()
    const splash = startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS - 1)
    splash.mainReady()
    expect(calls).toEqual(['destroy'])
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toEqual(['destroy'])
  })

  it('after 300 ms: shown, and the animation starts then, not before', async () => {
    const { win, calls } = fakeWindow()
    startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS - 1)
    expect(calls).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual(['show', 'play'])
  })

  it('the main window ready mid-animation: the fade starts at once', async () => {
    const { win, calls } = fakeWindow()
    const splash = startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 400)
    splash.mainReady()
    expect(calls).toEqual(['show', 'play', 'onTop', 'moveTop', 'fade'])
    await vi.advanceTimersByTimeAsync(FADE_MS)
    expect(calls.at(-1)).toBe('destroy')
  })

  it('a slow start: it stays until the main window is ready, then only the fade', async () => {
    const { win, calls } = fakeWindow()
    const splash = startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(15_000)
    expect(calls).toEqual(['show', 'play'])
    splash.mainReady()
    await vi.advanceTimersByTimeAsync(FADE_MS - 1)
    expect(win.isDestroyed()).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(win.isDestroyed()).toBe(true)
  })

  it('a page that loads after 300 ms is shown when it has loaded', async () => {
    let loaded!: () => void
    const { win, calls } = fakeWindow(new Promise<void>(r => { loaded = r }))
    startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 200)
    expect(calls).toEqual([])
    loaded()
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toEqual(['show', 'play'])
  })

  it('a page still loading when the main window is ready: never shown', async () => {
    let loaded!: () => void
    const { win, calls } = fakeWindow(new Promise<void>(r => { loaded = r }))
    const splash = startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 200)
    splash.mainReady()
    loaded()
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toEqual(['destroy'])
  })

  it('a page that does not load, or a window that cannot be made: no splash, nothing thrown', async () => {
    const { win, calls } = fakeWindow(Promise.reject(new Error('no')))
    const splash = startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toEqual(['destroy'])
    splash.mainReady()
    const none = startSplash((): SplashWindow => { throw new Error('no window') }, '')
    await vi.advanceTimersByTimeAsync(5000)
    none.mainReady()
  })

  it('cancelled (the main window went away first): closed, and it never appears', async () => {
    const { win, calls } = fakeWindow()
    const splash = startSplash(() => win, '')
    splash.cancel()
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toEqual(['destroy'])
  })
})

describe('the splash page', () => {
  const html = splashHtml('data:image/png;base64,AAAA', '2.6.1')

  it('says the name, the English brand line and the version', () => {
    expect(html).toContain('>Wivo<')
    expect(html).toContain('The operating system for dentistry')
    expect(html).toContain('>2.6.1<')
  })

  it('runs no script and loads nothing from outside', () => {
    expect(html).not.toContain('<script')
    expect(html).toContain("default-src 'none'")
    expect(html).not.toMatch(/https?:\/\//)
  })

  it('moves only when motion is welcome, and stands finished when it is not', () => {
    expect(PLAY_CSS.trim().startsWith('@media (prefers-reduced-motion: no-preference)')).toBe(true)
    expect(html).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.fill, \.line \{ opacity: 1; \}/)
  })

  it('escapes what is put into it', () => {
    expect(splashHtml('x', '<b>1</b>')).not.toContain('<b>1</b>')
  })
})
