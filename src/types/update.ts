/**
 * The auto-updater's state, as the main process reports it.
 *
 * ── Why this file is here and not in `shared/` ───────────────────────────────
 * `shared/README.md` forbids main and preload from importing out of `shared/`:
 * that code is aliased for the renderer and the web portal, and electron-vite
 * marks aliased packages external while electron-builder ships `out/**` with no
 * `node_modules`. A type both sides need therefore cannot live there.
 *
 * It is TYPES ONLY on purpose. A type-only import disappears at compile time,
 * so nothing actually crosses the main/renderer boundary at runtime — only the
 * agreement about what crosses it.
 *
 * One channel carries all of this rather than five. The old bridge had a
 * separate `onUpdateAvailable` and `onUpdateDownloaded`, each registering an
 * `ipcRenderer.on` that nothing could ever remove, and neither of them could
 * say "this failed" — so a download that errored left the spinner turning.
 */

/** Where the updater is right now. `idle` is also the pre-check state. */
export type UpdateState =
  | { stage: 'idle' }
  | { stage: 'checking' }
  | { stage: 'available'; version: string }
  | { stage: 'downloading'; version: string; percent: number }
  /** Downloaded and staged. Installs at the NEXT launch, not on quit. */
  | { stage: 'ready'; version: string }
  /**
   * Downloaded, signed, and staged, but the release needs a migration
   * (`schema`) the clinic's database has not installed yet: it installs at
   * the first start after the database update (main/databaseWait.ts).
   */
  | { stage: 'waitingDatabase'; version: string; schema: string }
  | { stage: 'installing'; version: string }
  /**
   * Never fatal to the app: the user keeps working on the version they have.
   * `code` names a failure the renderer says in the user's language; `message`
   * is the main process's own text for the rest.
   */
  | {
      stage: 'failed'
      message: string
      /**
       * Every failure the user can actually be shown has one. `message` stays
       * as the fallback for anything unforeseen, but it is written in the main
       * process, which does not know the interface language — so a `message`
       * reaching the screen means the app is speaking the wrong language to
       * somebody. See src/main/updater.ts.
       */
      code?: 'unsigned' | 'noSpace' | 'downloadFailed' | 'installFailed'
        | 'devBuild' | 'checkFailed'
      /** For the codes that name a version. */
      version?: string
    }

/**
 * Settings → Updates: which installer this is and where its updates come
 * from (docs/RELEASE.md). Public facts, nothing secret.
 */
export interface UpdateInfo {
  /** The clinic's id for a clinic's installer (`dentiks`), `main` otherwise. */
  build: string
  /** `github.com/Wivodent/wivo-dentiks-releases`, or null for main's feed. */
  source: string | null
  /** Root keys are pinned: an update installs only as Wivo's signed release. */
  signedOnly: boolean
  /** There is a signed list to check against (false: every update is refused). */
  hasSource: boolean
  /** When the feed last answered this session. */
  lastCheckedAt: string | null
}

/** What the splash window needs. A subset, so it cannot grow a dependency. */
export interface UpdaterSplashState {
  stage: UpdateState['stage']
  /** 0–100 when known. Null means "running, but no measurable progress". */
  percent: number | null
  from: string
  to: string
}

/**
 * The minimum desktop version from the clinic's signed release list
 * (docs/RELEASE.md §6a, main/releaseMinimum.ts). Below it, nothing is saved
 * until the update is installed; reading goes on.
 */
export interface ReleaseMinimum {
  /** The minimum, or null: none asked. */
  minimum: string | null
  /** The version running now. */
  running: string
  /** `running` is below `minimum`. */
  below: boolean
}
