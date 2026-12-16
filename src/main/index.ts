import { app, shell, BrowserWindow, ipcMain, safeStorage } from 'electron'
import { readFileSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { execSync } from 'child_process'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import {
  wireUpdater, registerUpdaterIpc, installPendingAtLaunch,
  setMainWindow, closeSplash, isInstalling, isSplashOpen,
} from './updater'
import { startSplash, splashHtml, statusText, firstScreenGate, fadeIn, SPLASH_WINDOW, type StartSplash } from './startSplash'
import splashLogo from '../renderer/src/assets/Wivo Logo.png?inline'
import {
  clearLicenceChange, currentLicence, installLicence, licensedApiOrigins, licensedBoot, licensedModules, licensingEnforced,
  pendingLicenceChange, previewLicence, verifyLicenceToken,
} from './license'
import { licenceFileArg, licenceTokenFromFile } from './licenceFile'
import { registerWatchFolder } from './watchFolder'
import { trackDownloads, mainBusy } from './busy'
import { initSentryMain } from './sentry'
import { chromiumLocaleFor, rememberedLanguage, rememberLanguage } from './uiLanguage'
import { externalAllowed, isAppUrl } from './navigation'
import { installationId } from './installationId'
import { registerDevAccounts } from './devAccounts'

// Force 24-hour clock in all Chromium form controls (datetime-local, time)
// Test mode (`npm run dev:test`) keeps everything in its own folder: the
// window's storage (sign-in, settings, caches), cookies, logs and the
// single-instance lock. A session from `npm run dev` on the same machine is
// never seen there, and both can run side by side. Before anything reads it.
//
// A second (third …) test window beside the first, to try two people at once
// (`npm run dev:test:2`): WIVO_TEST_PROFILE names its own folder, so it has
// its own sign-in, settings and lock. Letters and digits only; anything else
// is ignored and the window uses the first folder. Never outside test mode.
const testProfile = import.meta.env.MODE === 'test' && /^[A-Za-z0-9]{1,16}$/.test(process.env['WIVO_TEST_PROFILE'] ?? '')
  ? process.env['WIVO_TEST_PROFILE'] as string
  : null
// `npm run dev:fake` (scripts/dev-test-profile.mjs --fake): one's own project
// of fake data, in a folder of its own, so its sign-in never meets the test
// copy's.
const testFolder = process.env['WIVO_TEST_TARGET'] === 'fake' ? 'test-fake' : 'test-copy'
if (import.meta.env.MODE === 'test') {
  app.setPath('userData', join(app.getPath('appData'), `${app.getName()}-${testFolder}${testProfile ? `-${testProfile}` : ''}`))
}

// Chromium's own controls — the date and time pickers, the right-click menu,
// the spellchecker — follow the chosen interface language. This used to be
// pinned to 'et-EE' to force a 24-hour clock; en-GB gives the same clock
// without putting an Estonian calendar on top of an English screen.
// See src/main/uiLanguage.ts, including why it is a launch behind.
app.commandLine.appendSwitch('lang', chromiumLocaleFor(rememberedLanguage()))

/** The animated logo's window while it is up (startSplash.ts); never the window to focus. */
let splashWindow: BrowserWindow | null = null

function createWindow(): void {
  let splash: StartSplash | null = null
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 750,
    show: false,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#F7F9FA',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // Chromium's own PDF viewer, so a job's PDF shows in the file viewer
      // (components/Files/FileViewer) instead of downloading.
      plugins: true
    }
  })

  setMainWindow(mainWindow)
  // Hidden until its page says the first screen is ready (startSplash.ts), or
  // the wait has been too long. The splash fades out as this fades in.
  const gate = firstScreenGate({
    show: () => {
      if (mainWindow.isDestroyed()) return
      if (splash?.mainReady()) fadeIn(mainWindow)
      else mainWindow.show()
      // Only NOW. `window-all-closed` quits the app, so destroying the updater's
      // window while it is the only one shown would exit instead of opening Wivo.
      closeSplash()
    },
    askForRetry: () => {
      if (!mainWindow.isDestroyed()) mainWindow.webContents.send('wivo:start-timeout')
    },
  })
  mainWindow.webContents.ipc.on('wivo:first-screen', () => gate.open())
  // A page that is not coming at all is not waited for.
  mainWindow.webContents.on('render-process-gone', () => gate.open())
  mainWindow.webContents.on('did-fail-load', (_e, code, _description, _url, isMainFrame) => {
    // -3: a load replaced by another (a reload while starting), not a failure.
    if (isMainFrame && code !== -3) gate.open()
  })

  mainWindow.on('closed', () => {
    setMainWindow(null)
    gate.cancel()
    splash?.cancel()
  })

  // Which test window is which, in the title bar and the taskbar.
  if (testProfile) {
    mainWindow.on('page-title-updated', (e, title) => {
      e.preventDefault()
      mainWindow.setTitle(`[test ${testProfile}] ${title}`)
    })
  }

  const appUrl = is.dev && process.env['ELECTRON_RENDERER_URL']
    ? process.env['ELECTRON_RENDERER_URL']
    : pathToFileURL(join(__dirname, '../renderer/index.html')).href

  // A new window never opens inside Wivo: https, mailto and tel go to the
  // system's own app, anything else is dropped (navigation.ts, 2.2.5).
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (externalAllowed(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })
  // The window stays on Wivo's own page: a link or a redirect elsewhere is
  // stopped (a page loaded here would get Wivo's preload), and opened outside
  // when it is an address that may be.
  const stayHome = (event: Electron.Event, url: string) => {
    if (isAppUrl(url, appUrl)) return
    event.preventDefault()
    if (externalAllowed(url)) void shell.openExternal(url)
  }
  mainWindow.webContents.on('will-navigate', stayHome)
  mainWindow.webContents.on('will-redirect', stayHome)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // After the main window has started loading, and never beside the updater's
  // own window. Made second, so it is never the only window when it goes
  // (`window-all-closed` quits).
  if (!isSplashOpen()) {
    splash = startSplash(() => {
      const win = new BrowserWindow(SPLASH_WINDOW)
      splashWindow = win
      win.on('closed', () => { if (splashWindow === win) splashWindow = null })
      return win
    }, splashHtml(splashLogo, readDiskVersion(), statusText(rememberedLanguage(), licensedBoot().name)))
  }
}

/**
 * The version on DISK, read fresh every call.
 *
 * `app.getVersion()` is read once at process start, and the renderer's
 * `__APP_VERSION__` is frozen at build time — so during development both go
 * stale the moment package.json is bumped, while HMR keeps delivering new code.
 * That mismatch made the sidebar report a version the app was not running, and
 * it cost real debugging time twice.
 *
 * Reading the file on demand means the answer is always current: in development
 * it is the repo's package.json, in a packaged build it is the one inside the
 * asar, which cannot change without a reinstall.
 */
function readDiskVersion(): string {
  try {
    const raw = readFileSync(join(app.getAppPath(), 'package.json'), 'utf-8')
    return (JSON.parse(raw) as { version?: string }).version ?? app.getVersion()
  } catch {
    return app.getVersion()
  }
}

/**
 * The 3D tooth model's bytes, read HERE rather than by the renderer.
 *
 * The renderer is loaded with `loadFile`, so its origin is `file://`, and
 * Chromium refuses `fetch()` on non-http schemes. `GLTFLoader.load()` is built
 * on fetch — it would work in development, where the renderer is served from
 * http://localhost, and fail in every packaged install. That is the worst shape
 * a bug can have, so the bytes come across IPC and the renderer uses
 * `GLTFLoader.parse()`, which behaves identically in both.
 *
 * A missing file is not an error worth crashing over: the renderer answers
 * `null` by staying on the 2D chart.
 */
function readTeethModel(): Buffer | null {
  const file = is.dev
    ? join(app.getAppPath(), 'resources', 'teeth.glb')
    : join(process.resourcesPath, 'teeth.glb')
  try {
    return readFileSync(file)
  } catch {
    return null
  }
}

/**
 * One Wivo at a time.
 *
 * Without this a second instance can be launched while the NSIS installer is
 * replacing Wivo.exe — the file is locked, the install fails, and the update
 * loop burns an attempt for a reason nobody can see from the outside.
 */
if (!app.requestSingleInstanceLock()) {
  app.quit()
}

// Every window Wivo makes (the updater's too): no window of its own from a
// page, and no <webview> (2.2.5).
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (externalAllowed(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  contents.on('will-attach-webview', event => event.preventDefault())
})

/**
 * A `.wivolicence` file Wivo was opened with (licenceFile.ts), until the
 * window has taken it. Only the token; nothing is installed until a person
 * confirms the clinic's name.
 */
let openedLicence: string | null = null

function takeLicenceFile(path: string | null): void {
  if (!path) return
  const token = licenceTokenFromFile(path, { size: p => statSync(p).size, read: p => readFileSync(p, 'utf-8') })
  if (!token) return
  openedLicence = token
  // Before the app is ready there is no window yet: the page asks for it (wivo:licence-file).
  if (!app.isReady()) return
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('wivo:licence-file', token)
  }
}

// Windows and Linux: the file's path is an argument of this process, or of
// the second one Windows starts (below). macOS sends 'open-file'.
takeLicenceFile(licenceFileArg(process.argv))
app.on('open-file', (event, path) => {
  event.preventDefault()
  takeLicenceFile(path)
})

app.on('second-instance', (_event, argv) => {
  takeLicenceFile(licenceFileArg(argv))
  const win = BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && w !== splashWindow)
  // Still starting: the window opens by itself once its first screen is ready.
  if (win && (win.isVisible() || win.isMinimized())) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.wivo.dental')
  await initSentryMain(app.getVersion())

  ipcMain.handle('wivo:version', () => readDiskVersion())
  // Reported by the renderer on every boot; applies to Chromium's own
  // controls from the next launch. See src/main/uiLanguage.ts.
  ipcMain.handle('wivo:ui-language', (_e, lang: string) => rememberLanguage(lang))
  // Settings -> Devices (sql/169): this installation's random id, and the platform.
  ipcMain.handle('wivo:installation', () => ({ id: installationId(app.getPath('userData')), platform: process.platform }))
  registerWatchFolder()
  // Dev accounts (main/devAccounts.ts): a development build only, never an installed Wivo.
  registerDevAccounts(ipcMain, {
    isPackaged: app.isPackaged,
    crypto: {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: plain => safeStorage.encryptString(plain),
      decrypt: data => safeStorage.decryptString(data),
    },
    file: {
      read: () => { try { return readFileSync(join(app.getPath('userData'), 'dev-accounts.bin')) } catch { return null } },
      write: data => writeFileSync(join(app.getPath('userData'), 'dev-accounts.bin'), data, { mode: 0o600 }),
    },
  })

  /**
   * A sound file's bytes, for the installed app (file://, where the renderer
   * cannot fetch). Only names from public/sounds — a flat folder of .wav files —
   * never a path the page made up.
   */
  ipcMain.handle('wivo:read-sound', (_e, file: string) => {
    if (typeof file !== 'string' || !/^[a-z0-9-]+\.wav$/.test(file)) return null
    for (const dir of [join(__dirname, '../renderer/sounds'), join(app.getAppPath(), 'src/renderer/public/sounds')]) {
      try { return readFileSync(join(dir, file)) } catch { /* try the next place */ }
    }
    return null
  })

  /**
   * HTML → PDF for documents made in the renderer (the patient export). A
   * hidden, sandboxed window with JavaScript OFF: the HTML is data, built from
   * patient records, and never gets to run anything.
   */
  ipcMain.handle('wivo:html-to-pdf', async (_e, html: string) => {
    const win = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } })
    try {
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      return new Uint8Array(await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true }))
    } finally {
      win.destroy()
    }
  })
  ipcMain.handle('wivo:teeth-model', () => readTeethModel())

  // An update restart waits while a download, a print or a PDF is running (busy.ts).
  trackDownloads()
  ipcMain.handle('wivo:busy', e => mainBusy(BrowserWindow.fromWebContents(e.sender)))

  // Licence lives in the main process — see license.ts for why.
  ipcMain.handle('wivo:license-status', () => currentLicence())
  ipcMain.handle('wivo:license-install', (_e, token: string) => installLicence(token))
  ipcMain.handle('wivo:license-enforced', () => licensingEnforced())
  ipcMain.handle('wivo:license-modules', () => licensedModules())
  // A licence that arrived with the updates, until the owner has seen it (licenceDelivery.ts).
  ipcMain.handle('wivo:licence-change', () => pendingLicenceChange())
  ipcMain.handle('wivo:licence-change-seen', () => clearLicenceChange())
  /**
   * SYNCHRONOUS, and the only sendSync in the app.
   *
   * The renderer has to know which API address its licence allows BEFORE it
   * creates the database client, and a client is created while modules load —
   * there is no await to hang an answer on. A promise here would mean the
   * first request leaves the machine before the answer arrives, which is
   * exactly the thing this check exists to prevent.
   *
   * It costs one local file read. Nothing here touches the network.
   */
  ipcMain.on('wivo:licensed-api', (e) => { e.returnValue = licensedApiOrigins() })
  /**
   * SYNCHRONOUS too, for the same reason: the connection the licence names
   * (its `conn`), read before the client exists (RIGA-GO-LIVE.md part B).
   * One local file read; nothing reaches the network.
   */
  ipcMain.on('wivo:licensed-boot', (e) => { e.returnValue = licensedBoot() })
  // "Connect Wivo to your clinic": a licence checked but not installed, so the
  // clinic's name can be confirmed first (B1.4).
  ipcMain.handle('wivo:licence-preview', (_e, token: string) => previewLicence(typeof token === 'string' ? token : ''))
  // Settings -> Licence: the payload a pasted licence would install, checked
  // but not written, so another clinic's licence is asked about first
  // (SECURITY-REVIEW-2026-12 M4; lib/connectClinic licenceInstallPlan).
  ipcMain.handle('wivo:licence-check', (_e, token: string) => {
    try { return verifyLicenceToken(typeof token === 'string' ? token : '') } catch { return null }
  })
  // A .wivolicence file Wivo was opened with, once.
  ipcMain.handle('wivo:licence-file', () => {
    const token = openedLicence
    openedLicence = null
    return token
  })
  ipcMain.handle('wivo:relaunch', () => {
    app.relaunch()
    app.exit(0)
  })

  // ── Git auto-update (dev mode only) ──────────────────────────────────────
  // Check if remote has new commits. Returns true if origin/main is ahead.
  ipcMain.handle('wivo:check-remote-update', () => {
    // Test mode: never. It compares with origin/main, which isn't the branch under test.
    if (import.meta.env.MODE === 'test') return false
    try {
      const cwd = app.getAppPath()
      execSync('git fetch origin main --quiet', { cwd, timeout: 10_000, stdio: 'ignore' })
      // How many commits origin/main has that HEAD does not. NOT `local !==
      // remote`: that was true whenever the two differed AT ALL, so an
      // unpushed commit of your own announced "a newer version is available"
      // — when the newer version was you. Being AHEAD is not an update.
      const behind = execSync('git rev-list --count HEAD..origin/main', {
        cwd, encoding: 'utf-8', timeout: 10_000,
      }).trim()
      return Number(behind) > 0
    } catch {
      // No git, no remote, no network, a detached HEAD — none of these are a
      // finding worth interrupting anybody over.
      return false
    }
  })

  // Pull latest code from origin. Returns the new version or null on failure.
  ipcMain.handle('wivo:git-pull', () => {
    // A developer's helper: never in an installed Wivo (2.2.5, A6), and in
    // test mode never merge main into the branch under test.
    if (app.isPackaged || import.meta.env.MODE === 'test') return null
    try {
      const cwd = app.getAppPath()
      execSync('git pull origin main --quiet', { cwd, timeout: 30_000, stdio: 'ignore' })
      return readDiskVersion()
    } catch {
      return null
    }
  })

  // ── Auto-update ────────────────────────────────────────────────────────
  // All of it lives in ./updater.ts, including WHY it is shaped this way.
  // Short version: download quietly during the session, install at the next
  // launch behind a small window, and never let any of that stop the app
  // opening.
  registerUpdaterIpc()
  wireUpdater()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // A staged update installs here, before any main window exists. It resolves
  // false for every outcome except "I am installing and the app is going away"
  // — offline, timeout, nothing staged, a real download that would have made
  // the user wait. All of those just open Wivo.
  if (await installPendingAtLaunch()) return

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  // quitAndInstall closes every window and then quits by itself. Quitting here
  // as well races the installer it just spawned.
  if (isInstalling()) return
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
