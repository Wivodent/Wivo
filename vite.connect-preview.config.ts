/**
 * DEV ONLY: the "Connect Wivo to your clinic" preview
 * (src/renderer/src/dev/connectPreview.tsx).
 *
 *   npm run connect:preview    -> http://localhost:5184/connect-preview.html
 *   npm run connect:shots      -> screenshots of every state in docs/connect-preview/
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
  server: { port: 5184, strictPort: true, open: false },
  build: { rollupOptions: { input: {} } },
})
