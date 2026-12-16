/**
 * The one loading screen while Wivo starts (2.6.1, desktop only).
 *
 * The main window loads hidden and stays hidden until its page says the first
 * screen is ready: the first page drawn with its data, or the sign-in (or
 * another screen that asks for something). The renderer says it with one IPC
 * message (`wivo:first-screen`, renderer lib/firstScreen). Until then this
 * small window stands for the app:
 *   - ready within SHOW_AFTER_MS: nothing is ever shown;
 *   - later: the splash is shown and the logo draws itself (about 1.2 s);
 *   - still waiting after that: the logo breathes and a thin line runs under
 *     the tagline, and after STATUS_AFTER_MS it says who it is connecting to;
 *   - ready: the main window fades in while the splash fades out above it;
 *   - still not ready after GIVE_UP_MS: the page is asked for its retry
 *     screen and the main window is shown with it (firstScreenGate).
 *
 * The page is one string with no script at all: the animation starts, the
 * status appears and the fade happens by CSS put in from here. The window is
 * made hidden and loads while the main window does, so the animation begins
 * when it is seen and not before.
 *
 * No electron import: the windows are handed in, and the timing is tested
 * without one (startSplash.test.ts).
 */

/** A first screen ready sooner than this never sees a splash. */
export const SHOW_AFTER_MS = 300
/** The intro: the last line has arrived by now. Waiting starts to move after it. */
export const ANIMATION_MS = 1200
/** The crossfade once the first screen is ready. */
export const FADE_MS = 250
/** Still waiting after this long: the splash says what it is waiting for. */
export const STATUS_AFTER_MS = 3000
/** Still waiting after this long: the main window is shown anyway. */
export const GIVE_UP_MS = 20_000
/** How long the page gets to draw its retry screen before it is shown regardless. */
export const RETRY_PAINT_MS = 1000

export const SPLASH_WINDOW = {
  width: 520,
  height: 180,
  frame: false,
  transparent: true,
  backgroundColor: '#00000000',
  hasShadow: false,
  resizable: false,
  movable: true,
  minimizable: false,
  maximizable: false,
  fullscreenable: false,
  skipTaskbar: true,
  center: true,
  show: false,
  title: 'Wivo',
  webPreferences: { javascript: false, sandbox: true },
}

/** What the splash needs of an Electron BrowserWindow. */
export interface SplashWindow {
  loadURL(url: string): Promise<void>
  showInactive(): void
  setAlwaysOnTop(on: boolean): void
  moveTop(): void
  destroy(): void
  isDestroyed(): boolean
  webContents: { insertCSS(css: string): Promise<unknown> }
}

export interface StartSplash {
  /**
   * The main window is about to be shown. True when the splash is on screen
   * (it fades out from now, and the main window should fade in); false when
   * it never was, and there is nothing to fade from.
   */
  mainReady(): boolean
  /** The main window is gone before it was ever shown. */
  cancel(): void
}

export function startSplash<W extends SplashWindow>(create: () => W, html: string): StartSplash {
  let win: W | null = null
  let loaded = false
  let due = false
  let shown = false
  let waitedLong = false
  let over = false

  const destroy = (): void => {
    if (win && !win.isDestroyed()) win.destroy()
    win = null
  }
  const put = (css: string): void => {
    if (!win || win.isDestroyed()) return
    void win.webContents.insertCSS(css).catch(() => {})
  }
  const show = (): void => {
    if (over || shown || !due || !loaded || !win || win.isDestroyed()) return
    shown = true
    win.showInactive()
    put(PLAY_CSS)
    if (waitedLong) put(STATUS_CSS)
  }
  const timer = setTimeout(() => { due = true; show() }, SHOW_AFTER_MS)
  const statusTimer = setTimeout(() => {
    waitedLong = true
    if (shown) put(STATUS_CSS)
  }, STATUS_AFTER_MS)

  // A splash that cannot be made or loaded is no splash: Wivo opens without one.
  try {
    win = create()
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      .then(() => { loaded = true; show() })
      .catch(destroy)
  } catch {
    destroy()
  }

  const end = (): void => {
    over = true
    clearTimeout(timer)
    clearTimeout(statusTimer)
  }
  return {
    mainReady() {
      if (over) return false
      end()
      const w = win
      if (!shown || !w || w.isDestroyed()) { destroy(); return false }
      // Above the window that is opening, for as long as the fade takes.
      w.setAlwaysOnTop(true)
      w.moveTop()
      put(FADE_CSS)
      setTimeout(destroy, FADE_MS)
      return true
    },
    cancel() {
      end()
      destroy()
    },
  }
}

export interface FirstScreenGate {
  /** Show the main window now: its page said so, or the page is lost. Once only. */
  open(): void
  /** The main window is gone: nothing is left to show. */
  cancel(): void
}

/**
 * When the main window may be shown: on `open()`, and by itself after
 * GIVE_UP_MS. Giving up asks the page for its retry screen first
 * (`askForRetry`); the page answers with the same message as a ready screen,
 * and a page that cannot answer is shown regardless after RETRY_PAINT_MS.
 */
export function firstScreenGate(on: { show: () => void; askForRetry: () => void }): FirstScreenGate {
  let over = false
  let paint: ReturnType<typeof setTimeout> | null = null
  const end = (): void => {
    over = true
    clearTimeout(giveUp)
    if (paint) clearTimeout(paint)
  }
  const open = (): void => {
    if (over) return
    end()
    on.show()
  }
  const giveUp = setTimeout(() => {
    paint = setTimeout(open, RETRY_PAINT_MS)
    try { on.askForRetry() } catch { /* shown by the timer */ }
  }, GIVE_UP_MS)
  return { open, cancel: end }
}

/** What fading in needs of an Electron BrowserWindow. */
export interface FadingWindow {
  show(): void
  setOpacity(opacity: number): void
  isDestroyed(): boolean
}

/** Shows the window from fully transparent to opaque: the app's half of the crossfade. */
export function fadeIn(win: FadingWindow, ms: number = FADE_MS): void {
  win.setOpacity(0)
  win.show()
  const from = Date.now()
  const timer = setInterval(() => {
    if (win.isDestroyed()) { clearInterval(timer); return }
    const p = Math.min(1, (Date.now() - from) / ms)
    // The same ease as the splash's CSS fade, near enough to keep the two together.
    win.setOpacity(p * p * (3 - 2 * p))
    if (p === 1) clearInterval(timer)
  }, 16)
}

/**
 * The animation, put into the page the moment the window is shown. The tooth
 * draws (0-600 ms), the logo's fill fades in (450-800), then the name, the
 * tagline and the version come in from the left, the last one done at
 * ANIMATION_MS. From then on, for as long as there is waiting to do, the logo
 * breathes and the line under the tagline runs.
 */
export const PLAY_CSS = `
@media (prefers-reduced-motion: no-preference) {
  .draw { animation: draw 600ms cubic-bezier(.6, 0, .25, 1) both; }
  .fill { animation: fade 350ms ease 450ms both; }
  .line { animation: slide 400ms cubic-bezier(.2, .7, .2, 1) both; }
  .line.l1 { animation-delay: 600ms; }
  .line.l2 { animation-delay: 700ms; }
  .line.l3 { animation-delay: 800ms; }
  .mark { animation: breathe 2600ms ease-in-out ${ANIMATION_MS}ms infinite; }
  .wait { animation: fade 300ms ease ${ANIMATION_MS}ms both; }
  .wait i { animation: run 1500ms cubic-bezier(.45, 0, .25, 1) ${ANIMATION_MS}ms infinite both; }
}
@keyframes draw { from { stroke-dashoffset: 1; opacity: 1; } to { stroke-dashoffset: 0; opacity: 1; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes slide { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: none; } }
@keyframes breathe { 0%, 100% { transform: none; } 50% { transform: scale(1.045); } }
@keyframes run { from { transform: translateX(-100%); } to { transform: translateX(260%); } }
`

export const STATUS_CSS = `.status { opacity: 1 !important; }`

export const FADE_CSS = `body { opacity: 0 !important; }`

/**
 * The status line, in the app's language. The words are the catalog's
 * `startup.connectingTo` and `startup.connecting` (startSplash.test.ts holds
 * them equal): the main process does not carry the catalogs for two lines.
 */
export const STATUS_TEXT = {
  en: { to: 'Connecting to {name}…', plain: 'Connecting…' },
  et: { to: 'Ühendan: {name}…', plain: 'Ühendan…' },
  ru: { to: 'Подключение: {name}…', plain: 'Подключение…' },
}

/** `lang` as last reported by the app (none yet: the app's default, Estonian). */
export function statusText(lang: string | null, clinic: string | null): string {
  const words = STATUS_TEXT[lang === 'en' || lang === 'ru' ? lang : 'et']
  const name = clinic?.trim()
  return name ? words.to.replace('{name}', () => name) : words.plain
}

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/**
 * The page. The tooth is traced from the logo on its own 768 grid, so the
 * logo itself (`logo`, a data: URL) fades in exactly over the drawn strokes.
 * The tagline is a brand line: English in every language. `status` is there
 * from the start, unseen until STATUS_CSS.
 */
export function splashHtml(logo: string, version: string, status: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>Wivo</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; background: transparent; }
body {
  transition: opacity ${FADE_MS}ms ease;
  -webkit-user-select: none; user-select: none; -webkit-app-region: drag;
  font-family: -apple-system, "Segoe UI", system-ui, sans-serif;
}
.back {
  position: absolute; inset: 0; border-radius: 22px; overflow: hidden; padding: 8px;
  background: linear-gradient(160deg, #f3f8fc 0%, #d9edf8 45%, #7cc3e2 100%);
}
.glass {
  width: 100%; height: 100%; border-radius: 16px;
  display: flex; align-items: center; gap: 24px; padding: 0 28px;
  background: rgb(255 255 255 / 0.64);
  border: 1px solid rgb(255 255 255 / 0.75);
  box-shadow: 0 10px 30px -12px rgba(23, 60, 104, 0.22), 0 1px 2px rgba(23, 60, 104, 0.06);
}
.mark { position: relative; width: 116px; height: 116px; flex-shrink: 0; }
.mark svg, .mark img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.draw {
  fill: none; stroke: #0ab6c9; stroke-width: 38; stroke-linecap: round; stroke-linejoin: round;
  stroke-dasharray: 1 1; stroke-dashoffset: 1; opacity: 0;
}
.fill, .line { opacity: 0; }
.text { min-width: 0; flex: 1; }
.name { font-size: 40px; font-weight: 700; line-height: 1.05; letter-spacing: -0.02em; color: #1b2140; }
.tag { margin-top: 6px; font-size: 14.5px; font-weight: 500; color: #282f4e; }
.wait {
  margin-top: 9px; width: 226px; height: 2px; border-radius: 2px; overflow: hidden;
  background: rgb(10 182 201 / 0.16); opacity: 0;
}
.wait i { display: block; width: 40%; height: 100%; border-radius: 2px; background: #0ab6c9; transform: translateX(-100%); }
.status {
  margin-top: 6px; height: 16px; font-size: 12px; line-height: 16px; color: #3d4563;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  opacity: 0; transition: opacity 300ms ease;
}
.ver { margin-top: 5px; font-size: 11px; color: #586074; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  .fill, .line { opacity: 1; }
  .draw, .wait { display: none; }
  .status { transition: none; }
}
</style>
</head>
<body>
<div class="back"><div class="glass">
  <div class="mark">
    <svg viewBox="0 0 768 768" aria-hidden="true">
      <path class="draw" pathLength="1" d="M385 195C345 195 315 165 275 165C225 165 186 205 186 272C186 335 228 365 234 425C242 495 245 590 290 590C312 590 324 575 337 550"/>
      <path class="draw" pathLength="1" d="M385 195C425 195 455 165 495 165C545 165 584 205 584 272C584 335 542 365 536 425C528 495 525 590 480 590C458 590 446 575 433 550"/>
      <path class="draw" pathLength="1" d="M296 450L337 550C352 520 366 442 385 442C404 442 418 520 433 550L474 450"/>
    </svg>
    <img class="fill" src="${escapeHtml(logo)}" alt="">
  </div>
  <div class="text">
    <div class="line l1 name">Wivo</div>
    <div class="line l2 tag">The operating system for dentistry</div>
    <div class="wait"><i></i></div>
    <div class="status">${escapeHtml(status)}</div>
    <div class="line l3 ver">${escapeHtml(version)}</div>
  </div>
</div></div>
</body>
</html>`
}
