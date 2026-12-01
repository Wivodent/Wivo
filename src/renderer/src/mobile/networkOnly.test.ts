/**
 * app.wivodent.com's build (VITE_NETWORK_ONLY=true, vite.mobile.config.ts):
 * built here for real, then read. It holds no clinic Supabase address and no
 * key, not even when one is set, and none of the clinic client's code; it
 * needs neither variable; it is "Wivo Network"; "/" goes to /network.
 */
import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { build } from 'vite'
import { networkOnlyPath } from './route'

const ROOT = resolve(__dirname, '../../../..')
const CLINIC_URL = 'https://clinicmarkerqqqqqqqqq.supabase.co'
const CLINIC_KEY = 'clinic-anon-key-marker-0123456789'
let out: string
let files: { name: string; text: string }[] = []

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

/** The clinic URL in the developer's own .env, if any: that one must not leak either. */
function localClinicUrl(): string | null {
  const env = join(ROOT, '.env')
  if (!existsSync(env)) return null
  const m = /^VITE_SUPABASE_URL\s*=\s*"?([^"\s]+)/m.exec(readFileSync(env, 'utf8'))
  return m ? m[1] : null
}

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), 'wivo-network-only-'))
  const saved = { ...process.env }
  Object.assign(process.env, { VITE_NETWORK_ONLY: 'true', VITE_SUPABASE_URL: CLINIC_URL, VITE_SUPABASE_ANON_KEY: CLINIC_KEY })
  try {
    await build({
      configFile: join(ROOT, 'vite.mobile.config.ts'),
      mode: 'production',
      logLevel: 'silent',
      build: { outDir: out, emptyOutDir: true, reportCompressedSize: false },
    })
  } finally {
    for (const k of ['VITE_NETWORK_ONLY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  }
  files = walk(out)
    .filter(p => /\.(js|html|css|json|webmanifest|txt)$|_headers$|_redirects$/.test(p))
    .map(p => ({ name: p.slice(out.length + 1).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }))
}, 240_000)

afterAll(() => { if (out) rmSync(out, { recursive: true, force: true }) })

describe('app.wivodent.com: the Wivo Network only', () => {
  it('holds no clinic Supabase address or key, even when they are set', () => {
    const local = localClinicUrl()
    for (const f of files) {
      expect(f.text, f.name).not.toContain(CLINIC_URL)
      expect(f.text, f.name).not.toContain('clinicmarkerqqqqqqqqq')
      expect(f.text, f.name).not.toContain(CLINIC_KEY)
      if (local) expect(f.text.includes(local), `${f.name} holds the .env clinic address`).toBe(false)
    }
  })

  it('carries none of the clinic client\'s code (lib/supabase), so it needs no clinic variables', () => {
    const js = files.filter(f => f.name.endsWith('.js'))
    expect(js.length).toBeGreaterThan(0)
    for (const f of js) expect(f.text, f.name).not.toContain('Missing Supabase env vars')
  })

  it('is called Wivo Network, opens at /network, and sends "/" there', () => {
    const page = files.find(f => f.name === 'index.html')!
    expect(page.text).toContain('<title>Wivo Network</title>')
    expect(page.text).not.toContain('mobile/main')
    const manifest = JSON.parse(files.find(f => f.name === 'manifest.webmanifest')!.text)
    expect(manifest).toMatchObject({ name: 'Wivo Network', short_name: 'Wivo Network', start_url: '/network' })
    expect(files.find(f => f.name === '_redirects')!.text.split('\n')[0]).toMatch(/^\/\s+\/network\s+302$/)
  })

  it('is installable as an app: its icons, its own worker (only the app files, no clinic push)', () => {
    const manifest = JSON.parse(files.find(f => f.name === 'manifest.webmanifest')!.text) as { id: string; display: string; icons: { src: string; sizes: string; purpose: string }[] }
    expect(manifest).toMatchObject({ id: '/network', display: 'standalone' })
    expect(manifest.icons.map(i => `${i.sizes} ${i.purpose}`)).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']))
    for (const icon of [...manifest.icons.map(i => i.src), '/apple-touch-icon.png']) expect(existsSync(join(out, icon.slice(1))), icon).toBe(true)
    const sw = files.find(f => f.name === 'sw.js')!
    expect(sw.text).toContain('wivo-network-shell')
    expect(sw.text).not.toMatch(/addEventListener\('push'/)
    expect(files.some(f => f.name === 'network-sw.js')).toBe(false)
    expect(files.find(f => f.name === 'index.html')!.text).toContain('href="/apple-touch-icon.png"')
    expect(readFileSync(join(ROOT, 'src/renderer/src/mobile/networkMain.tsx'), 'utf8')).toContain("navigator.serviceWorker.register('/sw.js')")
  })

  // Kevin, 2026-12-01: the desktop's Contrast look, the old cyan gone; colours from the tokens, never copied.
  it('looks like Contrast: the theme set at start; the manifest, theme-color and icons on the Contrast navy from the tokens', async () => {
    const { networkPageHex, themeTokenHex } = await import(join(ROOT, 'config/themeTokens.mjs'))
    const navy = networkPageHex() as string
    expect(navy).toBe(themeTokenHex('contrast', '--c-bg'))
    expect(navy).toMatch(/^#[0-9a-f]{6}$/)
    const manifest = JSON.parse(files.find(f => f.name === 'manifest.webmanifest')!.text) as { theme_color: string; background_color: string; icons: { src: string }[] }
    expect(manifest.theme_color).toBe(navy)
    expect(manifest.background_color).toBe(navy)
    expect(manifest.icons.map(i => i.src)).not.toContain('/icon-256.png')
    expect(files.find(f => f.name === 'index.html')!.text).toContain(`<meta name="theme-color" content="${navy}"`)
    // Kevin's icons (brand/network, 2026-12-01) under the usual names; the clinic app's are not here.
    const statics = join(ROOT, 'src/renderer/mobile-static')
    for (const [mine, served, brand] of [['network-icon-192.png', 'icon-192.png', 'wivo-network-192.png'], ['network-icon-512.png', 'icon-512.png', 'wivo-network-512.png'],
      ['network-icon-maskable-512.png', 'icon-maskable-512.png', 'wivo-network-maskable-512.png'], ['network-apple-touch-icon.png', 'apple-touch-icon.png', 'wivo-network-apple-touch-180.png'],
      ['network-icon-32.png', 'icon-32.png', 'wivo-network-32.png'], ['network-favicon.ico', 'favicon.ico', 'wivo-network-favicon.ico']]) {
      expect(readFileSync(join(out, served)).equals(readFileSync(join(statics, mine))), served).toBe(true)
      expect(readFileSync(join(statics, mine)).equals(readFileSync(join(ROOT, 'brand/network', brand))), brand).toBe(true)
    }
    const page = files.find(f => f.name === 'index.html')!.text
    expect(page).toContain('href="/favicon.ico"')
    expect(page).toContain('href="/icon-32.png"')
    // The sign-in screen shows the same logo.
    expect(readFileSync(join(ROOT, 'src/renderer/src/mobile/network/NetworkApp.tsx'), 'utf8')).toContain("import networkLogo from '../../../mobile-static/network-icon-192.png'")
    expect(existsSync(join(out, 'icon-256.png'))).toBe(false)
    expect(readdirSync(out).some(n => n.startsWith('network-'))).toBe(false)
    // Contrast from the first paint, and no colour of its own in the Network screens.
    expect(readFileSync(join(ROOT, 'src/renderer/src/mobile/networkMain.tsx'), 'utf8')).toMatch(/applyNetworkTheme\(\)/)
    const { NETWORK_THEME } = await import('./networkTheme')
    expect(NETWORK_THEME).toBe('contrast')
    for (const f of ['NetworkApp.tsx', 'NetworkCaseBuilder.tsx', 'ClientCaseView.tsx']) {
      const src = readFileSync(join(ROOT, 'src/renderer/src/mobile/network', f), 'utf8')
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{6}\b|\b(bg|text|border)-(cyan|teal|slate)-/)
    }
  })

  it('its CSP names no clinic of its own: the Network and any clinic a client connects to', () => {
    const headers = files.find(f => f.name === '_headers')!.text
    expect(headers).toContain('https://*.supabase.co')
    expect(headers).not.toContain('clinicmarker')
  })
})

describe('networkOnlyPath', () => {
  it('keeps /network and below; sends everything else to /network', () => {
    expect(networkOnlyPath('/network')).toBe('/network')
    expect(networkOnlyPath('/network/join/abcdef123456')).toBe('/network/join/abcdef123456')
    expect(networkOnlyPath('/')).toBe('/network')
    expect(networkOnlyPath('/job/123')).toBe('/network')
    expect(networkOnlyPath('/settings')).toBe('/network')
    expect(networkOnlyPath('/networkx')).toBe('/network')
  })
})
