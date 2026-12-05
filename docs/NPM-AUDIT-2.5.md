# npm audit before 2.5 (2026-12-05)

For Kevin. `npm audit` on `testing`, before and after `npm audit fix`
(without `--force`).

| | Critical | High | Moderate | Total |
|---|---|---|---|---|
| Before | 4 | 18 | 47 | 69 |
| After `npm audit fix` | 3 | 13 | 37 | 53 |

## Fixed (package-lock.json only; package.json unchanged)

Every fix stays inside the version range package.json already allows. All
are build and test tools except one:

- **Runtime:** `js-yaml` 4.3.0 → 4.3.2 (read by electron-updater for
  `latest.yml`; quadratic CPU on a crafted file).
- **Development only:** `cross-spawn` 7.1.2 (critical: command injection on
  Windows), `brace-expansion`, `nanoid`, `source-map-js`, `@xmldom/xmldom`,
  `ip-address`, `postcss-selector-parser`, `minimatch` under ESLint, and
  ESLint 10.16 with typescript-eslint 8.74 (no ESLint config is in the repo,
  so nothing runs it today).

Checked after the fix: `npm test` (472 files), `tsc` on the renderer,
`electron-vite build` and the phone app's `vite build`, all passing.

## Left, and why

Each of these needs a **major** version (`npm audit fix --force`), which can
change how the app is built, updated or tested. None belongs in the 2.5
release; each is its own step, tested on its own.

| Package (now) | Fix needs | Severity | Where it runs | Why it waits |
|---|---|---|---|---|
| **electron** 32.3.3 | 45.6.1 | high (about 45 advisories) | **in the app on every desktop** | The real one. Electron 32 is past its support window and gets no more security fixes. Wivo's window is partly locked down (context isolation and no Node in the page, Electron's defaults; navigation kept to the app; new windows refused, src/main/index.ts), though its sandbox is off, and it loads only its own bundle, so most advisories (webviews, extensions, iframes, off-screen rendering, macOS-only ones) do not reach it. But 13 major versions is a real upgrade: the updater, printing, the preload and the second-instance handling all need retesting on Windows. **Recommended: its own release after 2.5**, before any new clinic. |
| electron-builder 25.1.8 (with app-builder-lib, builder-util, builder-util-runtime, tar, node-gyp, cacache, glob, archiver…) | 26.18.0 | critical (`tar`), high | on Kevin's machine when building the installer | Changes the installer and `latest.yml`, which every Dentiks desktop updates through. The `tar` and `extract-zip` issues need a malicious archive on the build machine. `builder-util-runtime`'s advisory (a token leaked on a cross-origin redirect) needs a private token, and Wivo's feed is a public GitHub release with none. Upgrade together with Electron, test one full update from 2.5 to the next on a test machine. |
| vitest 3.2.7 (tinypool, @vitest/mocker) | 5.1.2 | critical | tests only | Never in the app. Two majors; the PGlite tests and their setup need checking. |
| vite 5.4.6, esbuild, electron-vite 2.3.0 | vite 8, electron-vite 6 | high, moderate | the dev server and the build | The advisories are about the dev server (`npm run dev`, `mobile:test`), which serves only on this computer and the local network during a test. Three majors of the bundler: a separate step. |
| @sentry/electron 5.12.0 (with @sentry/node and @opentelemetry/*) | 8.5.0 | moderate | in the app (error reports) | Unbounded memory on a crafted `baggage` header, and a database user name in spans of database drivers Wivo does not use (pg, mysql, mongoose, …). The app sends error reports; it serves no HTTP requests. Three majors. |

## Next

- Electron and electron-builder: plan one release for both, after 2.5 is
  settled (ROADMAP: before a second clinic).
- Run `npm audit` again before every clinic release; anything `npm audit fix`
  can do without `--force` goes in with that release's tests.
