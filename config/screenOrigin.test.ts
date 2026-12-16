/**
 * Where a plan's QR code points in test mode (config/screenOrigin.ts): the
 * test site, or the phone app on this computer (npm run mobile:test) named by
 * WIVO_SCREEN_ORIGIN. Test mode only; the phone's test server reads the test
 * copy and nothing else, and is never built.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import config from '../electron.vite.config'
import mobileConfig from '../vite.mobile.config'
import { parseScreenOrigin, screenOriginDefine } from './screenOrigin'
import { TEST_REF, PRODUCTION_REF } from '../src/renderer/src/lib/testCopy'

const ROOT = join(__dirname, '..')

describe('WIVO_SCREEN_ORIGIN', () => {
  afterEach(() => { delete process.env['WIVO_SCREEN_ORIGIN'] })

  it('an origin only: http(s), a host and a port, nothing after it', () => {
    expect(parseScreenOrigin('http://192.168.1.20:5174')).toBe('http://192.168.1.20:5174')
    expect(parseScreenOrigin(' https://wivo-test.pages.dev/ ')).toBe('https://wivo-test.pages.dev')
    for (const bad of ['', 'ftp://x', 'javascript:alert(1)', 'http://x/screen', 'http://a@x', 'http://x?y=1', 'http://x#t', 'nonsense']) {
      expect(parseScreenOrigin(bad), bad).toBeNull()
    }
  })

  it('unset: nothing defined; wrong: test mode does not start', () => {
    expect(screenOriginDefine({})).toEqual({})
    expect(screenOriginDefine({ WIVO_SCREEN_ORIGIN: 'http://192.168.1.20:5174' })).toEqual({ 'import.meta.env.VITE_SCREEN_ORIGIN': '"http://192.168.1.20:5174"' })
    expect(() => screenOriginDefine({ WIVO_SCREEN_ORIGIN: 'http://x/path' })).toThrow(/Test mode not started/)
  })

  it('only `npm run dev:test` takes it; `npm run dev` and the release build never do', () => {
    process.env['WIVO_SCREEN_ORIGIN'] = 'http://192.168.1.20:5174'
    type Renderer = (env: { mode: string; command: 'serve' | 'build' }) => { define?: Record<string, unknown> }
    const renderer = (config as unknown as { renderer: Renderer }).renderer
    expect(renderer({ mode: 'test', command: 'serve' }).define).toMatchObject({ 'import.meta.env.VITE_SCREEN_ORIGIN': '"http://192.168.1.20:5174"' })
    for (const mode of ['development', 'production']) {
      expect(renderer({ mode, command: mode === 'production' ? 'build' : 'serve' }).define ?? {}).not.toHaveProperty('import.meta.env.VITE_SCREEN_ORIGIN')
    }
  })
})

describe('npm run mobile:test', () => {
  type Mobile = (env: { mode: string; command: 'serve' | 'build' }) => { define?: Record<string, string>; envDir?: string }
  const mobile = mobileConfig as unknown as Mobile

  it('the phone app on this computer\'s network, against the test copy, reading no .env', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(pkg.scripts['mobile:test']).toBe('vite --config vite.mobile.config.ts --mode test --host')
    const c = mobile({ mode: 'test', command: 'serve' })
    expect(c.envDir).toBe(join(ROOT, 'config'))
    expect(c.define?.['import.meta.env.VITE_SUPABASE_URL']).toContain(TEST_REF)
    expect(c.define?.['import.meta.env.VITE_SUPABASE_URL']).not.toContain(PRODUCTION_REF)
  })

  it('`npm run phone:test` is the same server, with the address and a QR code', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(pkg.scripts['phone:test']).toBe('node scripts/phone-test.mjs')
    const src = readFileSync(join(ROOT, 'scripts', 'phone-test.mjs'), 'utf8')
    expect(src).toContain("configFile: 'vite.mobile.config.ts'")
    expect(src).toContain("mode: 'test'")
  })

  it('only test mode fills in the crypto a page over http lacks', () => {
    const names = (mode: string) => (mobile({ mode, command: 'serve' }) as unknown as { plugins: unknown[] })
      .plugins.flat().map(p => (p as { name?: string }).name)
    expect(names('test')).toContain('wivo-lan-crypto')
    expect(names('development')).not.toContain('wivo-lan-crypto')
  })

  it('is never built; the real phone builds are as before', () => {
    expect(() => mobile({ mode: 'test', command: 'build' })).toThrow(/never built/)
    const prod = mobile({ mode: 'production', command: 'build' })
    expect(prod.envDir).toBe(ROOT)
    expect(Object.keys(prod.define ?? {}).filter(k => k.startsWith('import.meta.env.'))).toEqual([])
  })

  it('the QR code takes the address in test mode only', async () => {
    const src = readFileSync(join(ROOT, 'src', 'renderer', 'src', 'components', 'TreatmentPlan', 'screen', 'usePlanScreen.ts'), 'utf8')
    expect(src).toContain("mode === 'test' ? (override?.trim() || TEST_SITE_URL) : phoneUrl()")
  })
})
