/**
 * The phone app (Phase 1b): a PWA built from the SAME renderer code as the
 * desktop app — same components, same Supabase client, same i18n, same sound
 * files (public/) — with its own entry (src/renderer/mobile.html) and only the
 * screens the spec allows on a phone. Hosted on Cloudflare Pages:
 *
 *   npm run mobile:build   → dist-mobile/   (build command / output directory)
 *   npm run mobile:dev     → http://localhost:5174
 *
 * The files only the phone needs (manifest, service worker, Cloudflare's
 * _headers/_redirects, the icon) live in src/renderer/mobile-static/ and are
 * added here, so the desktop build does not carry them.
 *
 * VITE_NETWORK_ONLY=true (app.wivodent.com): the Wivo Network and nothing
 * else. Its own page (network.html → mobile/networkMain.tsx), which imports no
 * clinic code: no staff sign-in, no clinic screens, no clinic Supabase client,
 * so VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not needed and not in
 * the bundle (mobile/networkOnly.test.ts). "/" and every other address go to
 * /network; the manifest and the title say "Wivo Network". Without the flag
 * (a clinic's phone app, e.g. wivo.dentiks.lv) everything is as before.
 */
import { readFileSync, readdirSync } from 'fs'
import { resolve, join } from 'path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { buildCommit } from './scripts/build-commit.mjs'

// The short commit, as a VITE_ variable (lib/buildInfo): for the version line only.
process.env.VITE_APP_COMMIT = buildCommit()
import react from '@vitejs/plugin-react'
import { mobileCsp } from './config/csp'
import { networkPageHex } from './config/themeTokens.mjs'
import { testCopyDefine } from './config/testCopyEnv'

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8')) as { version: string }
const STATIC_DIR = resolve('src/renderer/mobile-static')
const ICON = resolve('src/renderer/src/assets/Wivo Logo.png')

const TYPES: Record<string, string> = {
  '.webmanifest': 'application/manifest+json', '.js': 'text/javascript', '.png': 'image/png', '.ico': 'image/x-icon',
}

/** Serve (dev) and emit (build) the phone-only files; name the page index.html. */
/**
 * `_headers` carries this build's own policy (2.2.5, W1, W3): the CSP made for
 * the one Supabase project this phone app is built against
 * (VITE_SUPABASE_URL, set per Pages project), Report-Only at first, so a
 * wrong rule is reported in the browser's console instead of breaking the app.
 */
function headersFor(mode: string, networkOnly: boolean): (text: string) => string {
  const env = { ...loadEnv(mode, resolve('.'), 'VITE_'), ...process.env }
  // The Network mode talks to the Network and to whichever clinic a client is
  // connected to: any *.supabase.co, on purpose, and no clinic of its own.
  if (!networkOnly && !env.VITE_SUPABASE_URL) console.warn('[wivo-mobile] VITE_SUPABASE_URL is not set: the CSP allows any *.supabase.co')
  const csp = mobileCsp({ supabaseUrl: networkOnly ? undefined : env.VITE_SUPABASE_URL, sentryDsn: env.VITE_SENTRY_DSN })
  return text => text.replace('%CSP_REPORT_ONLY%', csp)
}

/** Whether this is app.wivodent.com's build: the Network only. */
export function isNetworkOnly(mode: string): boolean {
  if (mode === 'test') return false
  const env = { ...loadEnv(mode, resolve('.'), 'VITE_'), ...process.env }
  return env.VITE_NETWORK_ONLY === 'true'
}

/**
 * The network-only build's own versions of the phone files. It is
 * installable as an app (the board NetworkPhone, 2026-11-30): its manifest
 * opens /network and its own service worker (network-sw.js, as /sw.js) keeps
 * only the app's files; the clinic app's push worker is not in it.
 *
 * It looks like the desktop's Contrast theme (Kevin, 2026-12-01): its theme
 * and background colour are the Contrast page's navy, read from the tokens
 * (config/themeTokens.mjs), never copied. Its icons and favicon are
 * network-* (copies of Kevin's brand/network files) under the usual names.
 */
const NETWORK_ICONS: Record<string, string> = {
  'network-icon-192.png': 'icon-192.png', 'network-icon-512.png': 'icon-512.png',
  'network-icon-maskable-512.png': 'icon-maskable-512.png', 'network-apple-touch-icon.png': 'apple-touch-icon.png',
  'network-icon-32.png': 'icon-32.png', 'network-favicon.ico': 'favicon.ico',
}
export function networkOnlyFile(name: string, source: Buffer): [string, Buffer] | null {
  if (name === 'sw.js') return null  // the clinic app's push worker: nothing here uses it
  if (name === 'network-sw.js') return ['sw.js', source]
  if (NETWORK_ICONS[name]) return [NETWORK_ICONS[name], source]
  // The clinic app's icons (and the cyan logo as icon-256): not this app's.
  if (Object.values(NETWORK_ICONS).includes(name) || name === 'icon-256.png') return null
  if (name === 'manifest.webmanifest') {
    const m = JSON.parse(source.toString('utf8')) as Record<string, unknown> & { icons?: { src: string }[] }
    const navy = networkPageHex()
    return [name, Buffer.from(JSON.stringify({
      ...m, id: '/network', name: 'Wivo Network', short_name: 'Wivo Network', start_url: '/network', scope: '/',
      description: 'Orders to dental labs and clinics on Wivo Network.',
      theme_color: navy, background_color: navy,
      icons: (m.icons ?? []).filter(i => i.src !== '/icon-256.png'),
    }, null, 2) + '\n')]
  }
  // "/" goes to /network at the door; any other address the page itself sends there.
  if (name === '_redirects') return [name, Buffer.from(`/    /network   302\n${source.toString('utf8')}`)]
  return [name, source]
}

function mobileStatic(mode: string, networkOnly: boolean): Plugin {
  const fill = headersFor(mode, networkOnly)
  const files = (): [string, Buffer][] => {
    const all: [string, Buffer][] = [
      ...readdirSync(STATIC_DIR).map(f => [f, readFileSync(join(STATIC_DIR, f))] as [string, Buffer]),
      ['icon-256.png', readFileSync(ICON)],
    ]
    if (!networkOnly) return all.filter(([name]) => name !== 'network-sw.js' && !name.startsWith('network-'))
    return all.flatMap(([name, source]) => {
      const next = networkOnlyFile(name, source)
      return next ? [next] : []
    })
  }
  return {
    name: 'wivo-mobile-static',
    enforce: 'post', // after Vite's own HTML step, so the page exists to rename
    // The network page's theme-color: the Contrast navy from the tokens, as its manifest.
    transformIndexHtml(html) {
      return networkOnly ? html.replace(/(<meta name="theme-color" content=")[^"]*(")/, `$1${networkPageHex()}$2`) : html
    },
    configureServer(server) {
      // An address of the app (/, /screen, /connection ...) is its page, as Cloudflare's _redirects make it;
      // without this the dev server would answer with the desktop's index.html.
      server.middlewares.use((req, _res, next) => {
        const path = (req.url ?? '/').split('?')[0]
        if (/^\/(?!@|node_modules\/|src\/|__)[^.]*$/.test(path)) req.url = `/${networkOnly ? 'network' : 'mobile'}.html`
        next()
      })
      server.middlewares.use((req, res, next) => {
        const hit = files().find(([name]) => req.url === `/${name}`)
        if (!hit) return next()
        res.setHeader('Content-Type', TYPES[hit[0].slice(hit[0].lastIndexOf('.'))] ?? 'text/plain')
        res.end(hit[1])
      })
    },
    generateBundle(_options, bundle) {
      for (const [name, source] of files()) {
        this.emitFile({ type: 'asset', fileName: name, source: name === '_headers' ? fill(source.toString('utf8')) : source })
      }
      const page = bundle[networkOnly ? 'network.html' : 'mobile.html']
      if (page) page.fileName = 'index.html'
    },
  }
}

/**
 * Test mode's page on a phone is plain http on the local network
 * (npm run phone:test), where a browser leaves out crypto.randomUUID and
 * crypto.subtle: dev/lanCrypto.ts fills in what uploads need. Dev server only.
 */
function lanCrypto(): Plugin {
  return {
    name: 'wivo-lan-crypto',
    apply: 'serve',
    transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: '/src/dev/lanCrypto.ts' }, injectTo: 'head-prepend' }],
  }
}

export default defineConfig(({ mode, command }) => {
  const networkOnly = isNetworkOnly(mode)
  // `npm run mobile:test`: the phone app on this computer and its network, against the TEST COPY
  // (config/test-copy.env, as `npm run dev:test`; no .env is read), e.g. for a plan's second screen
  // (config/screenOrigin.ts). Never built: what is deployed is built per Pages project.
  if (mode === 'test' && command === 'build') throw new Error('Test mode is for this computer only (npm run mobile:test); it is never built.')
  return {
  root: resolve('src/renderer'),
  base: '/',
  envDir: mode === 'test' ? resolve('config') : resolve('.'),
  publicDir: resolve('src/renderer/public'),
  plugins: [react(), mobileStatic(mode, networkOnly), ...(mode === 'test' ? [lanCrypto()] : [])],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), ...(mode === 'test' ? testCopyDefine() : {}) },
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src'),
      '@': resolve('src/renderer/src'),
      '@shared': resolve('shared'),
    },
  },
  css: { postcss: resolve('postcss.config.cjs') },
  build: {
    outDir: resolve('dist-mobile'),
    emptyOutDir: true,
    rollupOptions: {
      input: networkOnly
        ? { network: resolve('src/renderer/network.html') }
        : { mobile: resolve('src/renderer/mobile.html') },
    },
  },
  server: { port: 5174 },
  }
})
