/**
 * The animated logo while Wivo starts (2.6.1, desktop only).
 *
 * The main window loads hidden; this small window stands in front of it until
 * that window has painted. It never holds the start up:
 *   - the main window ready within SHOW_AFTER_MS: nothing is ever shown;
 *   - later: the splash is shown and the animation plays (about 1.2 s);
 *   - the main window ready, mid-animation or long after it: the main window
 *     is shown at once and the splash fades out above it (FADE_MS).
 *
 * The page is one string with no script at all: the animation starts and the
 * fade happens by CSS put in from here (PLAY_CSS, FADE_CSS). The window is
 * made hidden and loads while the main window does, so the animation begins
 * when it is seen and not before.
 *
 * No electron import: the window is handed in, and the timing is tested
 * without one (startSplash.test.ts).
 */

/** A main window ready sooner than this never sees a splash. */
export const SHOW_AFTER_MS = 300
/** The whole animation: the last line has arrived by now. */
export const ANIMATION_MS = 1200
/** The fade out once the main window is ready. */
export const FADE_MS = 200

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
  /** The main window has been shown (call it right after `show()`). */
  mainReady(): void
  /** The main window is gone before it was ever ready. */
  cancel(): void
}

export function startSplash<W extends SplashWindow>(create: () => W, html: string): StartSplash {
  let win: W | null = null
  let loaded = false
  let due = false
  let shown = false
  let over = false

  const destroy = (): void => {
    if (win && !win.isDestroyed()) win.destroy()
    win = null
  }
  const show = (): void => {
    if (over || shown || !due || !loaded || !win || win.isDestroyed()) return
    shown = true
    win.showInactive()
    void win.webContents.insertCSS(PLAY_CSS).catch(() => {})
  }
  const timer = setTimeout(() => { due = true; show() }, SHOW_AFTER_MS)

  // A splash that cannot be made or loaded is no splash: Wivo opens as ever.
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
  }
  return {
    mainReady() {
      if (over) return
      end()
      const w = win
      if (!shown || !w || w.isDestroyed()) { destroy(); return }
      // Above the window that has just opened, for as long as the fade takes.
      w.setAlwaysOnTop(true)
      w.moveTop()
      void w.webContents.insertCSS(FADE_CSS).catch(() => {})
      setTimeout(destroy, FADE_MS)
    },
    cancel() {
      end()
      destroy()
    },
  }
}

/**
 * The animation, put into the page the moment the window is shown. The tooth
 * draws (0-600 ms), the logo's fill fades in (450-800), then the name, the
 * tagline and the version come in from the left, the last one done at
 * ANIMATION_MS.
 */
export const PLAY_CSS = `
@media (prefers-reduced-motion: no-preference) {
  .draw { animation: draw 600ms cubic-bezier(.6, 0, .25, 1) both; }
  .fill { animation: fade 350ms ease 450ms both; }
  .line { animation: slide 400ms cubic-bezier(.2, .7, .2, 1) both; }
  .line.l1 { animation-delay: 600ms; }
  .line.l2 { animation-delay: 700ms; }
  .line.l3 { animation-delay: 800ms; }
}
@keyframes draw { from { stroke-dashoffset: 1; opacity: 1; } to { stroke-dashoffset: 0; opacity: 1; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes slide { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: none; } }
`

export const FADE_CSS = `body { opacity: 0 !important; }`

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/**
 * The page. The tooth is traced from the logo on its own 768 grid, so the
 * logo itself (`logo`, a data: URL) fades in exactly over the drawn strokes.
 * The tagline is a brand line: English in every language.
 */
export function splashHtml(logo: string, version: string): string {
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
.name { font-size: 40px; font-weight: 700; line-height: 1.05; letter-spacing: -0.02em; color: #1b2140; }
.tag { margin-top: 6px; font-size: 14.5px; font-weight: 500; color: #282f4e; }
.ver { margin-top: 8px; font-size: 11px; color: #586074; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  .fill, .line { opacity: 1; }
  .draw { display: none; }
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
  <div>
    <div class="line l1 name">Wivo</div>
    <div class="line l2 tag">The operating system for dentistry</div>
    <div class="line l3 ver">${escapeHtml(version)}</div>
  </div>
</div></div>
</body>
</html>`
}
