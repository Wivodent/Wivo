import { describe, it, expect } from 'vitest'
import { supabaseTarget, PRODUCTION_REF } from './testCopy'

const TEST_URL = 'https://jhqyvancrzykxhzwnost.supabase.co'
const PROD_URL = `https://${PRODUCTION_REF}.supabase.co`
/** A clinic's own project (Dentiks's, clinics/dentiks.json): what a clinic's build bakes in. */
const CLINIC_URL = 'https://fwsrnsdrlrlmjfkkkhvp.supabase.co'

describe('supabaseTarget: no mode reaches production', () => {
  it('not even a build, since part B (RIGA-GO-LIVE.md B1.6): refused, nowhere, and not with the real key', () => {
    const r = supabaseTarget('production', PROD_URL, 'k')
    expect(r.problem).toBe('production-refused')
    expect(r.url).not.toContain(PRODUCTION_REF)
    expect(r.key).not.toBe('k')
  })

  it('development pointed at production: refused, nowhere', () => {
    // `npm run dev` reads the same .env a release is built from. It signed
    // into production, and with a build from `testing` read no profile at all
    // (production has no notify_push yet, sql/095): blank name, "Role: -",
    // half a menu. "Everyday work never connects to production" (CLAUDE.md)
    // is now something the code does, not something a document asks for.
    for (const mode of ['development', 'unit', '']) {
      const r = supabaseTarget(mode, PROD_URL, 'k')
      expect(r.problem, mode).toBe('dev-production')
      expect(r.url, mode).not.toContain(PRODUCTION_REF)
      expect(r.key, mode).not.toBe('k')
    }
  })

  it('development pointed anywhere else: the values as they are', () => {
    expect(supabaseTarget('development', TEST_URL, 'k')).toEqual({ url: TEST_URL, key: 'k', problem: null })
    expect(supabaseTarget('development', 'http://127.0.0.1:54321', 'k'))
      .toEqual({ url: 'http://127.0.0.1:54321', key: 'k', problem: null })
  })

  it('test mode with the test copy: connected', () => {
    expect(supabaseTarget('test', TEST_URL, 'k')).toEqual({ url: TEST_URL, key: 'k', problem: null })
  })

  it('test mode pointed at production: refused, nowhere', () => {
    const r = supabaseTarget('test', PROD_URL, 'k')
    expect(r.problem).toBe('production')
    expect(r.url).not.toContain(PRODUCTION_REF)
    expect(r.key).not.toBe('k')
  })

  it('test mode with no URL or key in config/test-copy.env: not connected', () => {
    for (const [u, k] of [['', 'k'], [TEST_URL, ''], [undefined, undefined], ['  ', 'k']] as const) {
      const r = supabaseTarget('test', u, k)
      expect(r.problem).toBe('missing')
      expect(r.url).toBe('http://127.0.0.1:9')
    }
  })
})

describe('the address the licence allows (docs/MODULES-AND-RATINGS.md §1.2)', () => {
  const OWN_SERVER = 'https://wivo.dentiks.lv'

  it('an empty list is no restriction: an unlicensed build, or a v1 key', () => {
    expect(supabaseTarget('production', CLINIC_URL, 'k', [])).toEqual({ url: CLINIC_URL, key: 'k', problem: null })
  })

  it('the address the licence names: connected', () => {
    expect(supabaseTarget('production', CLINIC_URL, 'k', [CLINIC_URL]))
      .toEqual({ url: CLINIC_URL, key: 'k', problem: null })
  })

  it('an address it does not name: refused, nowhere, and NOT with the real key', () => {
    const r = supabaseTarget('production', CLINIC_URL, 'k', [OWN_SERVER])
    expect(r.problem).toBe('licence-api')
    expect(r.url).toBe('http://127.0.0.1:9')
    expect(r.key).not.toBe('k')
  })

  it('either address while a clinic is moving to its own server', () => {
    for (const url of [CLINIC_URL, OWN_SERVER]) {
      expect(supabaseTarget('production', url, 'k', [CLINIC_URL, OWN_SERVER]).problem, url).toBeNull()
    }
  })

  it('a trailing slash or a path in the licence is still the same server', () => {
    expect(supabaseTarget('production', CLINIC_URL, 'k', [`${CLINIC_URL}/rest/v1`]).problem).toBeNull()
  })

  it('a look-alike host is not the licensed one', () => {
    expect(supabaseTarget('production', `${CLINIC_URL}.evil.example`, 'k', [CLINIC_URL]).problem)
      .toBe('licence-api')
  })

  it('the mode\'s own refusal comes first — the first reason is the one to read', () => {
    // A development build pointed at production is refused for THAT, not for
    // the licence: "use dev:test" is the useful sentence, not "wrong server".
    expect(supabaseTarget('development', PROD_URL, 'k', [PROD_URL]).problem).toBe('dev-production')
  })

  it('it applies in test mode too: a licensed address is not a mode exemption', () => {
    expect(supabaseTarget('test', TEST_URL, 'k', [TEST_URL]).problem).toBeNull()
    expect(supabaseTarget('test', TEST_URL, 'k', [OWN_SERVER]).problem).toBe('licence-api')
  })
})

// ── Part B (RIGA-GO-LIVE.md): the connection from the licence ──────────────

describe('a build with its own address (a clinic installer, Dentiks today; .env for npm run dev)', () => {
  const LICENSED = { url: CLINIC_URL, key: 'k' }

  it("keeps connecting to its own address, with Dentiks's installed licence that has api and org but no conn", () => {
    // That licence gives no connection (licensedBoot: conn null) and restricts by api, as in 2.4.0.
    expect(supabaseTarget('production', CLINIC_URL, 'k', [CLINIC_URL], null)).toEqual({ url: CLINIC_URL, key: 'k', problem: null })
    // And with no licence at all, as today: the build's address.
    expect(supabaseTarget('production', CLINIC_URL, 'k', [], null)).toEqual({ url: CLINIC_URL, key: 'k', problem: null })
  })

  it('a licence whose conn is the same address changes nothing: the built-in key stays', () => {
    expect(supabaseTarget('production', CLINIC_URL, 'k', [CLINIC_URL], { url: `${CLINIC_URL}/`, key: 'other-key' }))
      .toEqual({ url: CLINIC_URL, key: 'k', problem: null })
  })

  it('a licence that connects elsewhere never moves it: refused, nowhere (the bridge rule, §5.6 M2)', () => {
    const r = supabaseTarget('production', CLINIC_URL, 'k', [CLINIC_URL, 'https://own.example'], { url: 'https://own.example', key: 'x' })
    expect(r.problem).toBe('licence-conn')
    expect(r.url).toBe('http://127.0.0.1:9')
    expect(r.key).not.toBe('k')
  })

  it('the api restriction still applies over it, as before part B', () => {
    expect(supabaseTarget('production', CLINIC_URL, 'k', ['https://own.example'], null).problem).toBe('licence-api')
  })
})

describe('the shared build: no address of its own, the licence connects it', () => {
  const CONN = { url: CLINIC_URL, key: 'sb_publishable_x' }

  it("connects to the licence's connection, with the licence's key", () => {
    expect(supabaseTarget('production', undefined, undefined, [CLINIC_URL], CONN))
      .toEqual({ url: CLINIC_URL, key: 'sb_publishable_x', problem: null })
    expect(supabaseTarget('production', '', '', [CLINIC_URL], CONN).url).toBe(CLINIC_URL)
  })

  it('fail closed: without a licence that names a connection it connects nowhere, and says why (B1.5)', () => {
    for (const mode of ['production', 'development']) {
      const r = supabaseTarget(mode, undefined, undefined, [], null)
      expect(r, mode).toEqual({ url: 'http://127.0.0.1:9', key: 'no-licence', problem: 'no-licence' })
    }
    // Only a URL, or only a key, is not an address of its own either.
    expect(supabaseTarget('production', CLINIC_URL, '', [], null).problem).toBe('no-licence')
    expect(supabaseTarget('production', '', 'k', [], null).problem).toBe('no-licence')
  })

  it('refuses production from a licence too, in every mode (B1.6)', () => {
    const conn = { url: PROD_URL, key: 'k' }
    expect(supabaseTarget('production', undefined, undefined, [PROD_URL], conn).problem).toBe('production-refused')
    expect(supabaseTarget('development', undefined, undefined, [PROD_URL], conn).problem).toBe('dev-production')
    expect(supabaseTarget('production', undefined, undefined, [PROD_URL], conn).url).not.toContain(PRODUCTION_REF)
  })

  it('test mode ignores the licence: config/test-copy.env and the test copy, exactly as before', () => {
    expect(supabaseTarget('test', TEST_URL, 'k', [], CONN)).toEqual({ url: TEST_URL, key: 'k', problem: null })
    expect(supabaseTarget('test', undefined, undefined, [], CONN).problem).toBe('missing')
  })
})

// ── Hardening: only the test copy, and its own session ─────────────────────

import { createClient } from '@supabase/supabase-js'
import { allowedInTestMode, guardTestFetch, installTestModeNetworkGuard, isSupabaseHost, TEST_ORIGIN, TEST_STORAGE_KEY, TestCopyRefused } from './testCopy'
import { supabaseOptions } from './supabaseOptions'

describe('test mode accepts only the test copy, not just "not production"', () => {
  it('any other project, or junk, is refused the same way', () => {
    for (const url of ['https://abcdefghijklmnopqrst.supabase.co', 'https://evil.example', 'http://jhqyvancrzykxhzwnost.supabase.co',
                       'https://jhqyvancrzykxhzwnost.supabase.co.evil.example', 'not a url']) {
      const r = supabaseTarget('test', url, 'k')
      expect(r.problem, url).toBe('not-test-copy')
      expect(r.url).toBe('http://127.0.0.1:9')
      expect(r.key).not.toBe('k')
    }
  })

  it('the test copy with a trailing slash is the test copy', () => {
    expect(supabaseTarget('test', `${TEST_URL}/`, 'k')).toEqual({ url: TEST_ORIGIN, key: 'k', problem: null })
  })
})

/**
 * The real Supabase client, built as the app builds it in test mode, with
 * every request it would send recorded instead of sent.
 */
function clientIn(mode: 'test' | 'development', url: string) {
  const sent: string[] = []
  const inner = (async (input: RequestInfo | URL) => {
    sent.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  const target = supabaseTarget(mode, url, 'anon-key')
  const client = createClient(target.url, target.key, {
    ...supabaseOptions(mode === 'test', inner),
    auth: { ...(supabaseOptions(mode === 'test').auth ?? {}), persistSession: false, autoRefreshToken: false },
  })
  return { client, sent }
}

/** One call of every kind the app makes: database, function, sign-in, storage, Edge Function. */
async function everyKindOfCall(client: ReturnType<typeof clientIn>["client"]): Promise<void> {
  await client.from('jobs').select('id').limit(1)
  await client.rpc('has_mfa')
  await client.auth.signInWithPassword({ email: 'a@b.ee', password: 'x' })
  await client.storage.from('job-files').createSignedUrl('a/b.stl', 60)
  await client.functions.invoke('file-link', { body: { fileId: 'x' } })
}

describe('every request in test mode goes to the test copy, or is not sent', () => {
  it('with the test copy configured: every request the client makes is addressed to the test copy', async () => {
    const { client, sent } = clientIn('test', TEST_URL)
    await everyKindOfCall(client)
    expect(sent.length).toBeGreaterThanOrEqual(5)
    const outside = sent.filter(u => !u.startsWith(`${TEST_ORIGIN}/`))
    expect(outside).toEqual([])
  })

  it('pointed at production, at another project, or not configured: nothing is sent at all', async () => {
    for (const url of [PROD_URL, 'https://abcdefghijklmnopqrst.supabase.co', '']) {
      const { client, sent } = clientIn('test', url)
      await everyKindOfCall(client)
      expect(sent, url || '(empty)').toEqual([])
    }
  }, 30_000)  // supabase-js retries a refused read for ~7 s before giving up: still nothing sent

  it('the guard refuses before sending, and lets the test copy through', async () => {
    let calls = 0
    const guarded = guardTestFetch((async () => { calls++; return new Response('') }) as typeof fetch)
    await expect(guarded(`${PROD_URL}/rest/v1/jobs`)).rejects.toBeInstanceOf(TestCopyRefused)
    await expect(guarded('http://127.0.0.1:9/rest/v1/jobs')).rejects.toBeInstanceOf(TestCopyRefused)
    expect(calls).toBe(0)
    await guarded(new URL(`${TEST_ORIGIN}/functions/v1/file-link`))
    expect(calls).toBe(1)
    expect(allowedInTestMode(`${TEST_ORIGIN}/storage/v1/upload/resumable`)).toBe(true)
  })

  it('outside test mode the client is left as it was (no guard, no separate session)', () => {
    expect('auth' in supabaseOptions(false)).toBe(false)
  })
})

describe('test mode keeps its own session', () => {
  it('its sign-in is stored under its own key, never the normal app\'s', () => {
    const options = supabaseOptions(true)
    expect(options.auth?.storageKey).toBe(TEST_STORAGE_KEY)
    // The normal app keeps supabase-js's default, sb-<project>-auth-token.
    expect(TEST_STORAGE_KEY).not.toMatch(/^sb-/)
  })

  it('the desktop\'s main process gives test mode its own userData folder, before anything reads it', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const src = readFileSync(join(__dirname, '../../../main/index.ts'), 'utf8')
    const setPath = src.indexOf("app.setPath('userData'")
    expect(setPath).toBeGreaterThan(-1)
    expect(src.slice(Math.max(0, setPath - 200), setPath)).toContain("import.meta.env.MODE === 'test'")
    for (const later of ['requestSingleInstanceLock', 'initSentryMain(', 'app.whenReady']) {
      const at = src.indexOf(later)
      if (at > -1) expect(at, later).toBeGreaterThan(setPath)
    }
  })
})

describe('the rest of the app in test mode (fetch, uploads, realtime)', () => {
  function fakeWindow() {
    const sent: string[] = []
    const opened: string[] = []
    const sockets: string[] = []
    class XHR { open(_m: string, url: string) { opened.push(url) } }
    class WS { constructor(url: string) { sockets.push(url) } }
    const w = {
      fetch: (async (input: RequestInfo | URL) => { sent.push(String(input)); return new Response('') }) as typeof fetch,
      XMLHttpRequest: XHR, WebSocket: WS,
    }
    installTestModeNetworkGuard(w as unknown as Parameters<typeof installTestModeNetworkGuard>[0])
    return { w, sent, opened, sockets }
  }

  it('a fetch, an upload or a socket to another Supabase project is refused; the test copy and the app\'s own files pass', async () => {
    const { w, sent, opened, sockets } = fakeWindow()
    await expect(w.fetch(`${PROD_URL}/rest/v1/jobs`)).rejects.toBeInstanceOf(TestCopyRefused)
    await expect(w.fetch('https://abcdefghijklmnopqrst.functions.supabase.co/x')).rejects.toBeInstanceOf(TestCopyRefused)
    await w.fetch(`${TEST_ORIGIN}/rest/v1/jobs`)
    await w.fetch('sounds/notify.mp3')
    expect(sent).toEqual([`${TEST_ORIGIN}/rest/v1/jobs`, 'sounds/notify.mp3'])

    const xhr = new w.XMLHttpRequest()
    expect(() => xhr.open('POST', `${PROD_URL}/storage/v1/upload/resumable`)).toThrow(TestCopyRefused)
    xhr.open('POST', `${TEST_ORIGIN}/storage/v1/upload/resumable`)
    expect(opened).toEqual([`${TEST_ORIGIN}/storage/v1/upload/resumable`])

    const Ws = w.WebSocket as unknown as new (url: string) => unknown
    expect(() => new Ws(`wss://${PRODUCTION_REF}.supabase.co/realtime/v1/websocket`)).toThrow(TestCopyRefused)
    new Ws(`wss://jhqyvancrzykxhzwnost.supabase.co/realtime/v1/websocket`)
    expect(sockets).toEqual(['wss://jhqyvancrzykxhzwnost.supabase.co/realtime/v1/websocket'])
  })

  it('knows a Supabase host from anything else', () => {
    expect(isSupabaseHost(`${PROD_URL}/x`)).toBe(true)
    expect(isSupabaseHost('https://abc.functions.supabase.co/x')).toBe(true)
    expect(isSupabaseHost('https://github.com/x')).toBe(false)
    expect(isSupabaseHost('sounds/x.mp3')).toBe(false)
  })
})
