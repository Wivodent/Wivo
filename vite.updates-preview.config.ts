/**
 * DEV ONLY: the Settings -> Updates preview (database updates)
 * (src/renderer/src/dev/updatesPreview.tsx).
 *
 *   npm run updates:preview    -> http://localhost:5186/updates-preview.html
 *   npm run updates:shots      -> screenshots of every state in docs/updates-preview/
 *
 * Serves only; there is no build of it. The app (electron.vite.config.ts) and
 * the phone (vite.mobile.config.ts) name their own pages and never this one.
 */
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve('src/renderer'),
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify('preview') },
  resolve: {
    alias: [
      { find: '@renderer', replacement: resolve('src/renderer/src') },
      { find: '@shared', replacement: resolve('shared') },
      { find: '@', replacement: resolve('src/renderer/src') },
    ],
  },
  css: { postcss: resolve('postcss.config.cjs') },
  server: { port: 5186, strictPort: true, open: false },
  build: { rollupOptions: { input: {} } },
})
