/**
 * DEV ONLY: the tooth chart preview (src/renderer/src/dev/chartPreview.tsx).
 *
 *   npm run chart:preview      → http://localhost:5180/chart-preview.html
 *   npm run chart:shots        → screenshots of every state in docs/chart-preview/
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
    alias: {
      '@renderer': resolve('src/renderer/src'),
      '@': resolve('src/renderer/src'),
      '@shared': resolve('shared'),
    },
  },
  css: { postcss: resolve('postcss.config.cjs') },
  server: { port: 5180, strictPort: true, open: false },
  build: { rollupOptions: { input: {} } },
})
