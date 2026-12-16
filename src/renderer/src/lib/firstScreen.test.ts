/**
 * The desktop start's "first screen ready" (lib/firstScreen): one message to
 * the main process, once, and only on a first load.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  afterDrawn, firstLoadPending, firstScreenDrawn, isFirstScreenReady, resetFirstScreenForTests, sendFirstScreen, whenWindowOpens,
} from './firstScreen'

const sent = vi.fn()
const store = new Map<string, string>()
const desktop = () => {
  vi.stubGlobal('window', { wivo: { firstScreenReady: sent } })
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    removeItem: (k: string) => { store.delete(k) },
  })
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 16))
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id))
}

beforeEach(() => { desktop(); resetFirstScreenForTests(); sent.mockClear() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('the first screen of a desktop start', () => {
  it('is pending until the message has gone, and it goes once', () => {
    expect(firstLoadPending()).toBe(true)
    firstScreenDrawn()
    firstScreenDrawn()
    sendFirstScreen()
    expect(sent).toHaveBeenCalledTimes(1)
    expect(firstLoadPending()).toBe(false)
  })

  it('the retry screen sends the same one message, without counting as ready', () => {
    sendFirstScreen()
    expect(sent).toHaveBeenCalledTimes(1)
    expect(isFirstScreenReady()).toBe(false)
    firstScreenDrawn()
    expect(isFirstScreenReady()).toBe(true)
    expect(sent).toHaveBeenCalledTimes(1)
  })

  it('a later reload of the window is not a first load', () => {
    sessionStorage.setItem('wivo.firstScreenSent', '1')
    expect(firstLoadPending()).toBe(false)
    firstScreenDrawn()
    expect(sent).not.toHaveBeenCalled()
  })

  it('the phone and a browser have no first load', () => {
    vi.stubGlobal('window', {})
    expect(firstLoadPending()).toBe(false)
  })

  it('what waits for the window to open waits for the message', () => {
    const cb = vi.fn()
    whenWindowOpens(cb)
    expect(cb).not.toHaveBeenCalled()
    firstScreenDrawn()
    expect(cb).toHaveBeenCalledTimes(1)
    const now = vi.fn()
    whenWindowOpens(now)
    expect(now).toHaveBeenCalledTimes(1)
  })
})

describe('afterDrawn', () => {
  it('calls after the frames, once', async () => {
    vi.useFakeTimers()
    const cb = vi.fn()
    afterDrawn(cb)
    await vi.advanceTimersByTimeAsync(5000)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('does not wait for frames that never come', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', () => 0)
    const cb = vi.fn()
    afterDrawn(cb)
    await vi.advanceTimersByTimeAsync(800)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('cancelled, it never calls', async () => {
    vi.useFakeTimers()
    const cb = vi.fn()
    afterDrawn(cb)()
    await vi.advanceTimersByTimeAsync(5000)
    expect(cb).not.toHaveBeenCalled()
  })
})
