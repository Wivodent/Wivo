/**
 * The first screen of a desktop start (2.6.1).
 *
 * The window is hidden behind the splash until this page says its first screen
 * is ready (main/startSplash.ts). What happens at start, in order, and what is
 * waited for:
 *
 *   1. the bundle, the translations (in the bundle) and the licence's
 *      connection (one synchronous file read): before anything renders;
 *   2. the session restored, then the person's profile and clinic read
 *      (AuthContext, `status: 'loading'`);
 *   3. the second factor checked (MfaGate, `step: 'loading'`), or for a clinic
 *      just connected, whether it has an owner yet (SignInOrClaim, 'checking');
 *   4. the person's language, which reloads the page once if it is another one
 *      (LanguageSync; still the first load afterwards);
 *   5. the licence's modules (useLicense), the clinic's settings and steps
 *      (ClinicSettingsSync), a worker's permissions;
 *   6. the first page's own data: every query with nothing to show yet;
 *   7. the fonts, and two frames so it is really drawn.
 *
 * Not waited for: the update check, the minimum version, the licence that may
 * arrive with an update, realtime, push, the device report, and any query that
 * already has data and is only refreshing.
 *
 * "First screen ready" is therefore: the first page drawn with its data (1-7),
 * or a screen that needs the person, as soon as it is drawn: the sign-in, the
 * authenticator's code or its setup, the owner claim, the clinic setup,
 * "Connect Wivo to your clinic", or the crash screen. Each of those renders
 * `<FirstScreen />` (components/FirstScreen).
 *
 * The page sends one message, once. The same message is sent for the retry
 * screen, when the main process says the wait has been too long.
 */

/** Set once the message has gone: a later reload of this window is not a first load. */
const SENT_KEY = 'wivo.firstScreenSent'

/** How long a screen must stay ready before it counts: one query often starts the next. */
export const SETTLE_MS = 250

let sent = false
/** A real first screen has been drawn (the retry screen does not count). */
let ready = false
const listeners = new Set<() => void>()

function wasSent(): boolean {
  if (sent) return true
  try { return sessionStorage.getItem(SENT_KEY) === '1' } catch { return false }
}

/**
 * This is the desktop app's first load and its window is still hidden. While
 * it is, the app's own full-screen loaders draw nothing: the splash is the
 * loader. False on the phone, in a browser and on every later reload.
 */
export function firstLoadPending(): boolean {
  return typeof window !== 'undefined' && !!window.wivo?.firstScreenReady && !wasSent()
}

/** Tells the main process to show the window. Once; later calls do nothing. */
export function sendFirstScreen(): void {
  if (!firstLoadPending()) return
  sent = true
  try { sessionStorage.setItem(SENT_KEY, '1') } catch { /* held in memory */ }
  window.wivo?.firstScreenReady?.()
  listeners.forEach(l => l())
}

/** A real first screen is drawn: the message goes, and a retry screen steps aside. */
export function firstScreenDrawn(): void {
  if (ready) return
  ready = true
  sendFirstScreen()
  listeners.forEach(l => l())
}

export const isFirstScreenReady = (): boolean => ready

export function subscribeFirstScreen(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Calls `cb` once the window is no longer held back: at once, except during a first load. Returns a stop. */
export function whenWindowOpens(cb: () => void): () => void {
  if (!firstLoadPending()) { cb(); return () => {} }
  const stop = subscribeFirstScreen(() => {
    if (firstLoadPending()) return
    stop()
    cb()
  })
  return stop
}

/**
 * Calls `cb` when what is on the page now has been drawn: the fonts in, then
 * two frames. A window that draws no frames (covered, on macOS) is not waited
 * for longer than a moment. Returns a cancel.
 */
export function afterDrawn(cb: () => void): () => void {
  let over = false
  let frame = 0
  let fallback: ReturnType<typeof setTimeout> | null = null
  const done = () => {
    if (over) return
    over = true
    if (fallback) clearTimeout(fallback)
    cb()
  }
  const frames = () => {
    if (over) return
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done) })
  }
  fallback = setTimeout(done, 800)
  const fonts = typeof document !== 'undefined' ? document.fonts?.ready : undefined
  if (fonts) void fonts.then(frames, frames)
  else frames()
  return () => {
    over = true
    if (fallback) clearTimeout(fallback)
    cancelAnimationFrame(frame)
  }
}

/** Tests only. */
export function resetFirstScreenForTests(): void {
  sent = false
  ready = false
  listeners.clear()
  try { sessionStorage.removeItem(SENT_KEY) } catch { /* none */ }
}
