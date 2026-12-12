/**
 * DEV ONLY: treatment plans with made-up data (src/renderer/src/dev/planPreview.tsx).
 *
 *   npm run plan:preview  → http://localhost:5189/plan-preview.html
 *   npm run plan:shots    → screenshots in docs/plan-preview/
 *
 * Its Supabase address is https://preview.invalid, a name that never
 * resolves, and dev/previewFetch answers every request to it from made-up
 * rows before anything is sent: no project is ever asked. The signed-in
 * owner, the settings and the permissions are stubs. Serves only; there is no
 * build of it.
 */
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve('src/renderer'),
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify('preview'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://preview.invalid'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('preview-anon-key'),
  },
  resolve: {
    alias: [
      { find: /^(?:@\/|@renderer\/|(?:\.\.?\/)+)context\/AuthContext$/, replacement: resolve('src/renderer/src/dev/previewAuth.tsx') },
      { find: '@renderer', replacement: resolve('src/renderer/src') },
      { find: '@shared', replacement: resolve('shared') },
      { find: '@', replacement: resolve('src/renderer/src') },
    ],
  },
  css: { postcss: resolve('postcss.config.cjs') },
  server: { port: 5189, strictPort: true, open: false },
  build: { rollupOptions: { input: {} }, target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
})
