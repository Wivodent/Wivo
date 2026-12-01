/**
 * DEV ONLY: app.wivodent.com's screens with made-up data
 * (src/renderer/src/dev/networkPreview.tsx).
 *
 *   npm run network:preview   → http://localhost:5182/network-preview.html
 *   npm run network:shots     → screenshots in docs/network-preview/
 *
 * lib/network is replaced by dev/previewNetwork.ts: no server is asked
 * anything. Serves only; there is no build of it.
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
      { find: /^(?:@\/|@renderer\/|(?:\.\.?\/)+)lib\/network$/, replacement: resolve('src/renderer/src/dev/previewNetwork.ts') },
      { find: '@renderer', replacement: resolve('src/renderer/src') },
      { find: '@shared', replacement: resolve('shared') },
      { find: '@', replacement: resolve('src/renderer/src') },
    ],
  },
  css: { postcss: resolve('postcss.config.cjs') },
  server: { port: 5182, strictPort: true, open: false },
  build: { rollupOptions: { input: {} } },
})
