/**
 * The start splash (startSplash.ts): a first screen ready within 300 ms sees
 * no splash, a later one is waited for however long it takes, the main window
 * is shown anyway after 20 s, and nothing is left behind whichever way it goes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  startSplash, splashHtml, statusText, firstScreenGate, fadeIn,
  FADE_CSS, FADE_MS, GIVE_UP_MS, PLAY_CSS, RETRY_PAINT_MS, SHOW_AFTER_MS, STATUS_AFTER_MS, STATUS_CSS, STATUS_TEXT,
  type SplashWindow,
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
      insertCSS: css => { calls.push(css === PLAY_CSS ? 'play' : css === FADE_CSS ? 'fade' : css === STATUS_CSS ? 'status' : css); return Promise.resolve() },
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

  it('a slow start: it stays until the first screen is ready, then only the fade', async () => {
    const { win, calls } = fakeWindow()
    const splash = startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(15_000)
    expect(calls).toEqual(['show', 'play', 'status'])
    expect(splash.mainReady()).toBe(true)
    await vi.advanceTimersByTimeAsync(FADE_MS - 1)
    expect(win.isDestroyed()).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(win.isDestroyed()).toBe(true)
  })

  it('says what it is waiting for after 3 s, not before, and not when the screen came first', async () => {
    const a = fakeWindow()
    startSplash(() => a.win, '')
    await vi.advanceTimersByTimeAsync(STATUS_AFTER_MS - 1)
    expect(a.calls).toEqual(['show', 'play'])
    await vi.advanceTimersByTimeAsync(1)
    expect(a.calls).toEqual(['show', 'play', 'status'])

    const b = fakeWindow()
    const splash = startSplash(() => b.win, '')
    await vi.advanceTimersByTimeAsync(STATUS_AFTER_MS - 500)
    splash.mainReady()
    await vi.advanceTimersByTimeAsync(5000)
    expect(b.calls).not.toContain('status')
  })

  it('a page that loads after the 3 s is shown with the status already there', async () => {
    let loaded!: () => void
    const { win, calls } = fakeWindow(new Promise<void>(r => { loaded = r }))
    startSplash(() => win, '')
    await vi.advanceTimersByTimeAsync(STATUS_AFTER_MS + 200)
    loaded()
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toEqual(['show', 'play', 'status'])
  })

  it('tells the caller whether there is anything to fade from', async () => {
    const { win } = fakeWindow()
    expect(startSplash(() => win, '').mainReady()).toBe(false)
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

describe('when the main window may be shown', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const gate = () => {
    const calls: string[] = []
    return { calls, g: firstScreenGate({ show: () => calls.push('show'), askForRetry: () => calls.push('retry') }) }
  }

  it('never before the page says so', async () => {
    const { calls, g } = gate()
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS - 1)
    expect(calls).toEqual([])
    g.open()
    expect(calls).toEqual(['show'])
  })

  it('once, and a page that was in time is never asked for its retry screen', async () => {
    const { calls, g } = gate()
    await vi.advanceTimersByTimeAsync(2000)
    g.open()
    g.open()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(calls).toEqual(['show'])
  })

  it('after 20 s: the retry screen is asked for, and shown when the page answers', async () => {
    const { calls, g } = gate()
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS)
    expect(calls).toEqual(['retry'])
    await vi.advanceTimersByTimeAsync(200)
    g.open()
    expect(calls).toEqual(['retry', 'show'])
    await vi.advanceTimersByTimeAsync(120_000)
    expect(calls).toEqual(['retry', 'show'])
  })

  it('a page that cannot answer is shown anyway, a moment later', async () => {
    const { calls } = gate()
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS + RETRY_PAINT_MS)
    expect(calls).toEqual(['retry', 'show'])
  })

  it('asking a page that is gone throws: still shown', async () => {
    const calls: string[] = []
    firstScreenGate({ show: () => calls.push('show'), askForRetry: () => { throw new Error('gone') } })
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS + RETRY_PAINT_MS)
    expect(calls).toEqual(['show'])
  })

  it('cancelled: nothing is shown or asked', async () => {
    const { calls, g } = gate()
    g.cancel()
    await vi.advanceTimersByTimeAsync(120_000)
    g.open()
    expect(calls).toEqual([])
  })
})

describe('fading the main window in', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('is transparent before it is shown, and opaque when the fade is over', async () => {
    const calls: (string | number)[] = []
    fadeIn({ show: () => calls.push('show'), setOpacity: o => calls.push(o), isDestroyed: () => false })
    expect(calls).toEqual([0, 'show'])
    await vi.advanceTimersByTimeAsync(FADE_MS + 100)
    expect(calls.at(-1)).toBe(1)
    const steps = calls.filter((c): c is number => typeof c === 'number')
    expect(steps).toEqual([...steps].sort((x, y) => x - y))
    expect(steps.length).toBeGreaterThan(5)
    const n = calls.length
    await vi.advanceTimersByTimeAsync(2000)
    expect(calls).toHaveLength(n)
  })

  it('stops when the window goes away mid-fade', async () => {
    let gone = false
    let after = 0
    fadeIn({ show: () => {}, setOpacity: () => { if (gone) after++ }, isDestroyed: () => gone })
    await vi.advanceTimersByTimeAsync(80)
    gone = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(after).toBe(0)
  })
})

describe('the status line', () => {
  it('names the clinic when the licence does', () => {
    expect(statusText('en', 'Dentiks')).toBe('Connecting to Dentiks…')
    expect(statusText('ru', 'Dentiks')).toBe('Подключение: Dentiks…')
    expect(statusText(null, 'Dentiks')).toBe('Ühendan: Dentiks…')
    expect(statusText('en', 'A$& B')).toBe('Connecting to A$& B…')
  })

  it('has no name to say without one', () => {
    expect(statusText('en', null)).toBe('Connecting…')
    expect(statusText('en', '   ')).toBe('Connecting…')
  })

  it('is word for word what the catalogs say', () => {
    // Read as text: the node project does not compile the catalogs.
    for (const lang of ['en', 'et', 'ru'] as const) {
      const catalog = readFileSync(join(__dirname, '..', '..', 'shared', 'i18n', `${lang}.ts`), 'utf8')
      expect(catalog).toContain(`'startup.connectingTo': '${STATUS_TEXT[lang].to}',`)
      expect(catalog).toContain(`'startup.connecting': '${STATUS_TEXT[lang].plain}',`)
    }
  })
})

describe('the splash page', () => {
  const html = splashHtml('data:image/png;base64,AAAA', '2.6.1', 'Connecting to Dentiks…')

  it('has the status line in it, unseen until the wait is long', () => {
    expect(html).toContain('<div class="status">Connecting to Dentiks…</div>')
    expect(html).toMatch(/\.status \{[^}]*opacity: 0;/)
  })

  it('breathes and runs its line only after the intro', () => {
    expect(PLAY_CSS).toMatch(/\.mark \{ animation: breathe [^;]* 1200ms infinite; \}/)
    expect(PLAY_CSS).toMatch(/\.wait i \{ animation: run [^;]* 1200ms infinite both; \}/)
  })

  it('with reduced motion there is no line at all, only the logo and the words', () => {
    expect(html).toContain('.draw, .wait { display: none; }')
  })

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
    expect(splashHtml('x', '<b>1</b>', '<i>clinic</i>')).not.toMatch(/<b>1<\/b>|<i>clinic<\/i>/)
  })
})
