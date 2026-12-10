import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

/**
 * Tests run outside electron-vite, so they do not inherit its resolver.
 *
 * Without these aliases only `shared/` could be tested — anything under
 * `src/renderer` that reaches for `@shared/…` failed to resolve, which is why
 * the pay engine, the single most consequential pure module in the app, had no
 * tests at all. Keep in step with the `renderer.resolve.alias` block in
 * electron.vite.config.ts: two resolvers that disagree would let a test pass
 * against a file the app never loads.
 */
export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    // The full suite runs ~480 files on every core at once: a test that takes
    // half a second alone (PGlite running migrations, a scan of every app file,
    // a child process) can take more than vitest's default 5 s then, and a
    // different one timed out on each run (2026-12-10). 20 s is the realistic
    // bound under that load; a test that hangs still fails. The release and
    // licence script tests, which start many processes, set 30 s themselves.
    testTimeout: 20_000,
  },
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src'),
      '@': resolve('src/renderer/src'),
      '@shared': resolve('shared'),
    },
  },
})
