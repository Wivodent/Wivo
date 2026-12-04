/**
 * The Edge Function plan-screen (test finding T2, sql/202): the device sends
 * its code and nothing else; the database sees only the code's SHA-256; an
 * unknown, ended or expired code is one answer, 410 gone; the function reads
 * no table and calls only the two device functions, with the gateway's JWT
 * check off (the device has no token) and a rate limit first.
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { handlePlanScreen, parseScreenRequest } from './planScreen'

const TOKEN = 'ab'.repeat(32)
const HASH = createHash('sha256').update(TOKEN).digest('hex')
const OPTION = '6f1c2b8e-1d2a-4c3b-9e4f-0a1b2c3d4e5f'

describe('what the device may send', () => {
  it('a 64-hex code, and either since/open or one option to choose', () => {
    expect(parseScreenRequest({ token: TOKEN })).toEqual({ kind: 'read', token: TOKEN, since: null, open: false })
    expect(parseScreenRequest({ token: TOKEN, since: 3, open: true })).toEqual({ kind: 'read', token: TOKEN, since: 3, open: true })
    expect(parseScreenRequest({ token: TOKEN, choose: OPTION.toUpperCase() })).toEqual({ kind: 'choose', token: TOKEN, option: OPTION })
    for (const bad of [null, {}, { token: 'x' }, { token: TOKEN.toUpperCase() }, { token: TOKEN + 'a' }, { token: TOKEN, choose: 'x' }, { token: TOKEN, choose: 1 }]) {
      expect(parseScreenRequest(bad), JSON.stringify(bad)).toBeNull()
    }
    expect(parseScreenRequest({ token: TOKEN, since: -1 })).toMatchObject({ since: null })
    expect(parseScreenRequest({ token: TOKEN, since: 1.5 })).toMatchObject({ since: null })
  })
})

describe('the answers', () => {
  const deps = (data: unknown, error: unknown = null) => {
    const rpc = vi.fn(async () => ({ data, error }))
    return { rpc, agent: 'Mozilla/5.0 (iPad)' }
  }

  it('reads by the hash, never the code; passes since, open and the browser on', async () => {
    const d = deps({ status: 'ok', rev: 2, expires_at: '2026-12-04T12:00:00Z', state: { v: 1 } })
    const a = await handlePlanScreen({ token: TOKEN, since: 1, open: true }, d)
    expect(a).toEqual({ status: 200, body: { status: 'ok', rev: 2, expiresAt: '2026-12-04T12:00:00Z', state: { v: 1 } } })
    expect(d.rpc).toHaveBeenCalledWith('plan_screen_read', { p_hash: HASH, p_since: 1, p_open: true, p_agent: 'Mozilla/5.0 (iPad)' })
    expect(JSON.stringify(d.rpc.mock.calls)).not.toContain(TOKEN)
  })

  it('no state when unchanged; the choice when there is one', async () => {
    const a = await handlePlanScreen({ token: TOKEN, since: 2 }, deps({ status: 'ok', rev: 2, expires_at: 'x', chosen: OPTION }))
    expect(a.body).toEqual({ status: 'ok', rev: 2, expiresAt: 'x', chosen: OPTION })
  })

  it('unknown, ended or expired: 410 gone, the same answer', async () => {
    expect(await handlePlanScreen({ token: TOKEN }, deps({ status: 'gone' }))).toEqual({ status: 410, body: { status: 'gone' } })
    expect(await handlePlanScreen({ token: TOKEN, choose: OPTION }, deps({ status: 'gone' }))).toEqual({ status: 410, body: { status: 'gone' } })
  })

  it('a choice: by the hash; another plan\'s option is a bad request', async () => {
    const d = deps({ status: 'ok', chosen: OPTION })
    expect(await handlePlanScreen({ token: TOKEN, choose: OPTION }, d)).toEqual({ status: 200, body: { status: 'ok', chosen: OPTION } })
    expect(d.rpc).toHaveBeenCalledWith('plan_screen_choose', { p_hash: HASH, p_option: OPTION })
    expect((await handlePlanScreen({ token: TOKEN, choose: OPTION }, deps({ status: 'bad' }))).status).toBe(400)
  })

  it('a bad request asks nothing; a database error says nothing about why', async () => {
    const d = deps(null)
    expect((await handlePlanScreen({ token: 'nope' }, d)).status).toBe(400)
    expect(d.rpc).not.toHaveBeenCalled()
    expect(await handlePlanScreen({ token: TOKEN }, deps(null, { message: 'function plan_screen_read does not exist' })))
      .toEqual({ status: 500, body: { error: 'try again' } })
  })
})

describe('the function itself', () => {
  const src = readFileSync(join(__dirname, '..', 'plan-screen', 'index.ts'), 'utf8')
  const config = readFileSync(join(__dirname, '..', '..', 'config.toml'), 'utf8')

  it('runs with the gateway\'s JWT check off (the device has no token), and says so in its deploy line', () => {
    expect(config).toMatch(/\[functions\.plan-screen\]\s*\nverify_jwt = false/)
    expect(src).toContain('supabase functions deploy plan-screen --no-verify-jwt --project-ref <ref>')
  })

  it('limits the rate first, then calls only the two device functions; reads no table', () => {
    const handler = src.slice(src.indexOf('Deno.serve('))
    expect(handler.indexOf('take(await ipKey(req)')).toBeLessThan(handler.indexOf('handlePlanScreen('))
    expect(src).not.toMatch(/\.from\(/)
    expect(src).toContain('service.rpc(fn, args)')
    expect(src).toContain("'Access-Control-Allow-Headers': APP_ALLOWED_HEADERS")
    expect(src).toContain("'Cache-Control': 'no-store'")
  })
})
