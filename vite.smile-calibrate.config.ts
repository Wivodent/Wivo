/**
 * DEV ONLY (S2, Kevin 2026-12-04): the smile preview's calibration screen,
 * never shown to a clinic and never built.
 *
 *   npm run smile:calibrate  -> http://localhost:5192/smile-calibrate.html
 *
 * One face at a time with sliders for the teeth's scale, x and y and the
 * upper lip's line; Save writes that face's tune into faces.json (next to the
 * pictures), which is committed. No Supabase, no sign-in: the page draws with
 * the app's own smile renderer and the tooth model from resources/.
 */
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { dataUrlPlugin } from './config/dataUrl'
import { smileCalibratePlugin } from './config/smileCalibrate'

export default defineConfig(({ command }) => {
  if (command === 'build') throw new Error('The smile calibration screen is for this computer only (npm run smile:calibrate); it is never built.')
  return {
    root: resolve('src/renderer'),
    plugins: [react(), dataUrlPlugin(), smileCalibratePlugin()],
    define: { __APP_VERSION__: JSON.stringify('calibrate') },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('shared'),
        '@': resolve('src/renderer/src'),
      },
    },
    css: { postcss: resolve('postcss.config.cjs') },
    // This computer only; faces.json changes under it on every save, so it is not watched (no reload mid-tuning).
    server: { port: 5192, strictPort: true, host: '127.0.0.1', open: false, watch: { ignored: ['**/assets/smile/faces/faces.json'] } },
  }
})
