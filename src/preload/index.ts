import { contextBridge, ipcRenderer } from 'electron'
import type { ReleaseMinimum, UpdateInfo, UpdateState, UpdaterSplashState } from '../types/update'

/**
 * Minimal bridge for the update prompt. Absence is handled by the renderer —
 * it falls back to the build-time constant and simply never offers a restart,
 * rather than failing silently in a way that looks like a dead feature.
 *
 * ── Every listener returns its own unsubscribe ───────────────────────────────
 * This used to expose `onUpdateAvailable` / `onUpdateDownloaded` as bare
 * `ipcRenderer.on` calls with no way to take them off again. The hook that used
 * them was mounted in two places, so every mount added handlers that outlived
 * the component forever. Returning the remover is the whole fix, and it needs
 * the SAME function reference — hence the hoisted `handler` below rather than
 * an inline arrow.
 */
const subscribe = <T,>(channel: string, cb: (value: T) => void): (() => void) => {
  const handler = (_e: unknown, value: T): void => cb(value)
  ipcRenderer.on(channel, handler)
  return () => { ipcRenderer.removeListener(channel, handler) }
}

const wivoAPI = {
  getVersion: (): Promise<string> => ipcRenderer.invoke('wivo:version'),
  /**
   * Tells the main process which language the interface is in, so Chromium's
   * own controls can be started in it next time. See src/main/uiLanguage.ts.
   */
  setUiLanguage: (lang: string): Promise<void> => ipcRenderer.invoke('wivo:ui-language', lang),
  /** The first screen is drawn (or the retry screen): the hidden window may be shown. main/startSplash.ts. */
  firstScreenReady: (): void => ipcRenderer.send('wivo:first-screen'),
  /** Starting has taken too long: show the retry screen, the window is about to open. */
  onStartTimeout: (cb: () => void): (() => void) => subscribe<void>('wivo:start-timeout', () => cb()),
  /**
   * The 3D tooth model's bytes, or null when it is not installed.
   *
   * IPC hands back a Uint8Array that VIEWS a larger pooled buffer, so passing
   * `.buffer` straight to GLTFLoader would hand it megabytes of unrelated
   * memory starting at the wrong offset. The slice is the whole reason this
   * wrapper exists rather than a bare `invoke`.
   */
  getTeethModel: async (): Promise<ArrayBuffer | null> => {
    const bytes = (await ipcRenderer.invoke('wivo:teeth-model')) as Uint8Array | null
    if (!bytes) return null
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  },
  relaunch: (): Promise<void> => ipcRenderer.invoke('wivo:relaunch'),
  // Development only: compares the repo against origin/main and pulls. Nothing
  // to do with the real updater — see HANDOFF.md.
  checkRemoteUpdate: (): Promise<boolean> => ipcRenderer.invoke('wivo:check-remote-update'),
  gitPull: (): Promise<string | null> => ipcRenderer.invoke('wivo:git-pull'),

  // ── Auto-update ───────────────────────────────────────────────────────────
  /**
   * The LAST state, for a renderer that mounted after the fact.
   *
   * Without this a window opened after the download finished would never learn
   * that an update is staged: the push already happened and pushes are not
   * replayed.
   */
  updateState: (): Promise<UpdateState> => ipcRenderer.invoke('wivo:update-state'),
  onUpdateState: (cb: (s: UpdateState) => void): (() => void) =>
    subscribe<UpdateState>('wivo:update-state', cb),
  /** Install the staged update now instead of at the next launch. */
  installNow: (): Promise<void> => ipcRenderer.invoke('wivo:install-now'),
  /** The clinic's database has the migration the staged update waits for (lib/databaseWait.ts). */
  databaseReady: (schema: string): Promise<void> => ipcRenderer.invoke('wivo:database-ready', schema),
  /** Force a check. For Seaded, and for "press this and tell me what it says". */
  checkNow: (): Promise<void> => ipcRenderer.invoke('wivo:check-now'),
  /** Which installer this is and where its updates come from (docs/RELEASE.md). */
  updateInfo: (): Promise<UpdateInfo> => ipcRenderer.invoke('wivo:update-info'),
  /** This installation's random id (userData) and the platform, for Settings -> Devices (sql/169). */
  installation: (): Promise<{ id: string | null; platform: string }> => ipcRenderer.invoke('wivo:installation'),
  /** The minimum version from the signed release list, and whether this build is below it (main/releaseMinimum.ts). From 2.2.1. */
  releaseMinimum: (): Promise<ReleaseMinimum> => ipcRenderer.invoke('wivo:release-minimum'),
  onReleaseMinimum: (cb: (m: ReleaseMinimum) => void): (() => void) => subscribe<ReleaseMinimum>('wivo:release-minimum', cb),
  /** A download, a print or a PDF in progress: an update restart waits (main/busy.ts). */
  busy: (): Promise<{ downloads: number; otherWindows: number }> => ipcRenderer.invoke('wivo:busy'),

  // ── Updater splash window only ────────────────────────────────────────────
  onSplashState: (cb: (s: UpdaterSplashState) => void): (() => void) =>
    subscribe<UpdaterSplashState>('wivo:splash-state', cb),

  licenseStatus: (): Promise<unknown> => ipcRenderer.invoke('wivo:license-status'),
  licenseInstall: (token: string): Promise<unknown> =>
    ipcRenderer.invoke('wivo:license-install', token),
  licenseEnforced: (): Promise<boolean> => ipcRenderer.invoke('wivo:license-enforced'),
  /** The modules this clinic's licence allows (docs/MODULES-AND-RATINGS.md). */
  licenseModules: (): Promise<string[]> => ipcRenderer.invoke('wivo:license-modules'),
  /** A licence that arrived with the updates and the owner has not seen yet, or null (main/licenceDelivery.ts). */
  licenceChange: (): Promise<unknown> => ipcRenderer.invoke('wivo:licence-change'),
  licenceChangeSeen: (): Promise<void> => ipcRenderer.invoke('wivo:licence-change-seen'),
  /** Called when a delivered licence has just been installed. */
  onLicenceUpdated: (cb: (change: unknown) => void): (() => void) => subscribe<unknown>('wivo:licence-updated', cb),
  /**
   * The API addresses the licence allows, SYNCHRONOUSLY. Empty = no limit.
   *
   * Synchronous because the renderer asks while it is building its database
   * client: by the time a promise resolved, the first request would already be
   * on its way. See the handler in src/main/index.ts.
   */
  licensedApi: (): string[] => {
    try {
      const v = ipcRenderer.sendSync('wivo:licensed-api') as unknown
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    } catch {
      // An older main process without the handler must not stop the app from
      // starting. No answer means no restriction, as an unlicensed build does.
      return []
    }
  },

  /**
   * What the licence says before the database client exists: the addresses
   * it allows and where it connects (its `conn`), SYNCHRONOUSLY, as
   * licensedApi. Null from a main process without the handler: the renderer
   * then reads licensedApi as before and connects to what its build names.
   */
  licensedBoot: (): unknown => {
    try {
      return ipcRenderer.sendSync('wivo:licensed-boot') as unknown
    } catch {
      return null
    }
  },
  /** "Connect Wivo to your clinic": a licence checked, not installed (main/license.ts previewLicence). */
  licencePreview: (token: string): Promise<unknown> => ipcRenderer.invoke('wivo:licence-preview', token),
  /** Settings -> Licence: the licence's payload when Wivo signed it, else null; nothing is written (main/license.ts verifyLicenceToken). */
  licenceCheck: (token: string): Promise<unknown> => ipcRenderer.invoke('wivo:licence-check', token),
  /** The token of a .wivolicence file Wivo was opened with, once; null when none. */
  licenceFile: (): Promise<string | null> => ipcRenderer.invoke('wivo:licence-file'),
  /** A .wivolicence file opened while Wivo is running. */
  onLicenceFile: (cb: (token: string) => void): (() => void) => subscribe<string>('wivo:licence-file', cb),

  /** A sound file's bytes (src/renderer/public/sounds), or null. Sliced for the same reason as getTeethModel. */
  readSound: async (file: string): Promise<ArrayBuffer | null> => {
    const bytes = (await ipcRenderer.invoke('wivo:read-sound', file)) as Uint8Array | null
    if (!bytes) return null
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  },
  /** A PDF of an HTML document, rendered by Chromium in a sandboxed window. */
  htmlToPdf: (html: string): Promise<Uint8Array> => ipcRenderer.invoke('wivo:html-to-pdf', html),

  /**
   * Dev accounts (src/main/devAccounts.ts): a development build only. In an
   * installed Wivo the main process has no handler, and each call fails.
   */
  devAccounts: {
    list: (): Promise<DevAccountInfo[]> => ipcRenderer.invoke('wivo:dev-accounts-list'),
    session: (email: string, projectUrl: string): Promise<{ access_token: string; refresh_token: string } | null> =>
      ipcRenderer.invoke('wivo:dev-accounts-session', email, projectUrl),
    save: (account: DevAccountSave): Promise<void> => ipcRenderer.invoke('wivo:dev-accounts-save', account),
    forget: (email: string, projectUrl: string): Promise<void> => ipcRenderer.invoke('wivo:dev-accounts-forget', email, projectUrl),
  },

  // ── Scanner export folder (src/main/watchFolder.ts) ──────────────────────
  watchFolder: {
    get: (): Promise<string | null> => ipcRenderer.invoke('wivo:watch-folder-get'),
    choose: (): Promise<string | null> => ipcRenderer.invoke('wivo:watch-folder-choose'),
    list: (): Promise<WatchedFile[]> => ipcRenderer.invoke('wivo:watch-folder-list'),
    read: (path: string): Promise<Uint8Array> => ipcRenderer.invoke('wivo:watch-folder-read', path),
    /** Attached to a job (jobId) or dismissed (null): it leaves Unsorted. */
    handled: (key: string, jobId: string | null): Promise<void> => ipcRenderer.invoke('wivo:watch-folder-handled', key, jobId),
    onChanged: (cb: () => void): (() => void) => subscribe<void>('wivo:watch-folder-changed', () => cb()),
  },
}

interface WatchedFile { path: string; name: string; size: number; modifiedAt: number; key: string }
interface DevAccountInfo { email: string; name: string | null; clinic: string | null; projectUrl: string; hasSession: boolean; savedAt: string }
interface DevAccountSave {
  email: string; projectUrl: string; name?: string | null; clinic?: string | null
  session?: { access_token: string; refresh_token: string } | null
}

export type WivoAPI = typeof wivoAPI

// Only Wivo's own API reaches the page (2.2.5, docs/SECURITY-REVIEW-2026-11.md
// A1). `@electron-toolkit/preload`'s electronAPI used to be exposed as
// window.electron: the whole process.env and every IPC channel, to any script
// on the page. Nothing used it.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('wivo', wivoAPI)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.wivo = wivoAPI
}
