/**
 * Where a plan's QR code points in test mode (T2, sql/202; Kevin 2026-12-04):
 * by default the test site (wivo-test.pages.dev), which shows the second
 * screen only once `testing` is pushed. `testing` is never pushed for a test:
 * app.wivodent.com builds from it too and serves Dentiks's users (CLAUDE.md).
 * To try it, run the phone app on this computer and point the QR code at it:
 *
 *   npm run mobile:test                      (prints its Network address, e.g. http://192.168.1.20:5174)
 *   $env:WIVO_SCREEN_ORIGIN='http://192.168.1.20:5174'; npm run dev:test
 *
 * Test mode only (`npm run dev:test`): `npm run dev` and every release build
 * define nothing (config/testCopyEnv.test.ts), so a clinic's QR code always
 * opens the clinic's own web app.
 */

/** `http(s)://host[:port]` and nothing else (no path, query, user or hash), as an origin; anything else null. */
export function parseScreenOrigin(v: string | undefined | null): string | null {
  const s = (v ?? '').trim()
  if (!s) return null
  let u: URL
  try { u = new URL(s) } catch { return null }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  if (u.username || u.password || u.search || u.hash || (u.pathname !== '/' && u.pathname !== '')) return null
  return u.origin
}

/** The define for test mode: WIVO_SCREEN_ORIGIN, checked; unset: nothing. A wrong value stops test mode with the reason. */
export function screenOriginDefine(env: Record<string, string | undefined> = process.env): Record<string, string> {
  const raw = env['WIVO_SCREEN_ORIGIN']
  if (!raw?.trim()) return {}
  const origin = parseScreenOrigin(raw)
  if (!origin) throw new Error(`WIVO_SCREEN_ORIGIN must be like http://192.168.1.20:5174 (no path); got "${raw}". Test mode not started.`)
  return { 'import.meta.env.VITE_SCREEN_ORIGIN': JSON.stringify(origin) }
}
