/**
 * wivo-update's owner claim (ownerClaim.ts, through handleUpdateRequest) on
 * the real migrations in PGlite, with a made-up Auth that records what it was
 * asked (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.3 step 6, 6.5).
 *
 * - setup_clinic only with the setup secret; the hash only, never the code.
 * - claim: the input checked before anything else; the account is made only
 *   after the database said the code matches; wrong codes count and lock;
 *   one use; "already has an owner"; expired; Auth's refusals; an owner
 *   that cannot be recorded leaves no account behind.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant } from '../../../sql/test/harness'
import { claimCodeSha256 } from './generated/claimCode.ts'
import { authFailure, claimInput, clinicRowFrom, type AuthFailure, type ClaimAuth } from './ownerClaim.ts'
import { handleUpdateRequest, type Db, type RequestDeps } from './wivoUpdate.ts'

const SECRET = 's'.repeat(40)
const ORG = '7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b'
const CODE = 'K7QM-3VXA-P9DT-HW2C'
const WRONG_CODE = 'AAAA-AAAA-AAAA-AAAA'
const PASSWORD = 'a long enough password'

let pg: PGlite
/** The transaction a claim is in: the made-up Auth writes through it, as GoTrue's own connection would (PGlite has one). */
let current: { query: PGlite['query'] } | null = null

const asDb = (p: { query: PGlite['query']; exec: PGlite['exec'] }): Db => ({
  query: async (text, params) => ({ rows: (await p.query(text, params)).rows as never[] }),
  exec: async text => { await p.exec(text) },
  transaction: fn => pg.transaction(async tx => {
    current = tx
    try { return await fn(asDb(tx as never)) } finally { current = null }
  }),
})

/** Auth's admin API, made up: it inserts into auth.users as GoTrue would (the profile comes from the real trigger). */
function fakeAuth(over: { failure?: AuthFailure; userId?: string } = {}) {
  const made: string[] = []
  const deleted: string[] = []
  const auth: ClaimAuth = {
    createUser: async (email) => {
      if (over.failure) return { userId: null, failure: over.failure }
      if (over.userId) { made.push(over.userId); return { userId: over.userId, failure: null } }
      const { rows } = await (current ?? pg).query<{ id: string }>(
        `insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email])
      made.push(rows[0].id)
      return { userId: rows[0].id, failure: null }
    },
    deleteUser: async (id) => { deleted.push(id) },
  }
  return { auth, made, deleted }
}

const deps = (claimAuth?: ClaimAuth): RequestDeps => ({
  updater: { db: asDb(pg), fetch: async () => null, pinned: [], sources: [] },
  isService: () => false,
  asUser: async () => ({ data: null, error: null }),
  setupSecret: SECRET,
  claimAuth,
})

const setupBody = async (over: Record<string, unknown> = {}) => ({
  action: 'setup_clinic', org: ORG, name: 'Hammaslabor Uus OY', code_prefix: 'HLU', country: 'EE', language: 'et',
  claim_sha256: await claimCodeSha256(CODE.replaceAll('-', '')), ...over,
})
const claimBody = (over: Record<string, unknown> = {}) =>
  ({ action: 'claim', org: ORG, email: 'Mari@Kliinik.ee', password: PASSWORD, code: CODE, ...over })
const ask = (body: unknown, auth?: ClaimAuth, authorization: string | null = null) =>
  handleUpdateRequest(authorization, body, deps(auth))
const results = async () => (await pg.query<{ r: string }>(
  `select detail->>'result' as r from public.audit_log where org_id = $1 and action = 'claim' order by id`, [ORG])).rows.map(x => x.r)

beforeAll(async () => {
  pg = await freshDb()
  await pg.query(`select public.wivo_instance_create('stable')`)
}, 120_000)

describe('the input, before anything is asked of the database', () => {
  it('a claim needs an organisation, an address, a long enough password and something that can be a code', () => {
    expect(claimInput(claimBody())).toEqual({ org: ORG, email: 'mari@kliinik.ee', password: PASSWORD, code: 'K7QM3VXAP9DTHW2C' })
    expect(claimInput(claimBody({ org: 'x' }))).toEqual({ problem: 'bad_request' })
    expect(claimInput(claimBody({ email: 'mari' }))).toEqual({ problem: 'bad_email' })
    expect(claimInput(claimBody({ password: 'short' }))).toEqual({ problem: 'weak_password' })
    expect(claimInput(claimBody({ password: 12345678901 }))).toEqual({ problem: 'weak_password' })
    expect(claimInput(claimBody({ code: 'K7QM-3VXA' }))).toEqual({ problem: 'bad_code' })
    expect(claimInput(null)).toEqual({ problem: 'bad_request' })
  })

  it('the setup request: a UUID, a name, a country, a language, a hash; never a code', async () => {
    const ok = await setupBody()
    expect(clinicRowFrom(ok)).toMatchObject({ org: ORG, name: 'Hammaslabor Uus OY', codePrefix: 'HLU', country: 'EE', language: 'et' })
    expect(clinicRowFrom({ ...ok, code_prefix: undefined })?.codePrefix).toBeNull()
    for (const bad of [{ org: 'x' }, { name: ' ' }, { country: 'EST' }, { language: 'fi' }, { claim_sha256: CODE }, { code_prefix: 'h' }]) {
      expect(clinicRowFrom({ ...ok, ...bad }), JSON.stringify(bad)).toBeNull()
    }
  })

  it("Auth's refusals in our words, never its text", () => {
    expect(authFailure({ code: 'email_exists', message: 'A user with this email address has already been registered' })).toBe('email_taken')
    expect(authFailure({ message: 'User already registered' })).toBe('email_taken')
    expect(authFailure({ code: 'weak_password', message: 'Password should be at least 10 characters' })).toBe('weak_password')
    expect(authFailure({ code: 'unexpected_failure', message: 'Database error' })).toBe('auth')
    expect(authFailure(null)).toBe('auth')
  })
})

describe('setup_clinic', () => {
  it('only with the setup secret: not a user, not without a secret set', async () => {
    expect(await ask(await setupBody(), undefined, 'Bearer someone')).toEqual({ status: 401, body: { ok: false, error: 'not_setup' } })
    expect(await handleUpdateRequest(`Bearer ${SECRET}`, await setupBody(), { ...deps(), setupSecret: null }))
      .toEqual({ status: 401, body: { ok: false, error: 'not_setup' } })
  })

  it('makes the organisation with no owner; a retry changes nothing; a malformed one is refused', async () => {
    expect(await ask(await setupBody({ language: 'fi' }), undefined, `Bearer ${SECRET}`)).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } })
    expect(await ask(await setupBody(), undefined, `Bearer ${SECRET}`)).toEqual({ status: 200, body: { ok: true, result: 'created' } })
    expect(await ask(await setupBody(), undefined, `Bearer ${SECRET}`)).toEqual({ status: 200, body: { ok: true, result: 'already' } })
    expect(await ask(await setupBody({ org: crypto.randomUUID() }), undefined, `Bearer ${SECRET}`)).toEqual({ status: 409, body: { ok: false, error: 'not_allowed' } })
  })
})

describe('claim_status and claim', () => {
  it('before sign-in, anyone may ask whether the clinic can be claimed', async () => {
    const r = await ask({ action: 'claim_status', org: ORG })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ ok: true, state: 'open' })
    expect(r.body.expires).toBeTruthy()
    expect(JSON.stringify(r.body)).not.toMatch(/[0-9a-f]{64}/)
    expect(await ask({ action: 'claim_status', org: crypto.randomUUID() })).toEqual({ status: 200, body: { ok: true, state: 'none' } })
    expect(await ask({ action: 'claim_status', org: 'x' })).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } })
  })

  it('without the service key wired in, the claim is not available', async () => {
    expect(await ask(claimBody())).toEqual({ status: 503, body: { ok: false, error: 'not_available' } })
  })

  it('input that cannot be right is refused before the database is asked, and not counted', async () => {
    const { auth, made } = fakeAuth()
    expect(await ask(claimBody({ code: 'nope' }), auth)).toEqual({ status: 400, body: { ok: false, error: 'bad_code' } })
    expect(await ask(claimBody({ password: 'short' }), auth)).toEqual({ status: 400, body: { ok: false, error: 'weak_password' } })
    expect(made).toEqual([])
    expect(await results()).toEqual([])
  })

  it('wrong codes: two left, one left, then locked for an hour; no account is made; the right code waits too', async () => {
    const { auth, made } = fakeAuth()
    expect(await ask(claimBody({ code: WRONG_CODE }), auth)).toEqual({ status: 403, body: { ok: false, error: 'wrong_code', tries_left: 2 } })
    expect(await ask(claimBody({ code: WRONG_CODE }), auth)).toEqual({ status: 403, body: { ok: false, error: 'wrong_code', tries_left: 1 } })
    const locked = await ask(claimBody({ code: WRONG_CODE }), auth)
    expect(locked).toMatchObject({ status: 429, body: { ok: false, error: 'locked' } })
    expect(Date.parse(String(locked.body.until))).toBeGreaterThan(Date.now() + 59 * 60_000)
    expect(await ask(claimBody(), auth)).toMatchObject({ status: 429, body: { error: 'locked' } })
    expect((await ask({ action: 'claim_status', org: ORG })).body).toMatchObject({ state: 'locked' })
    expect(made).toEqual([])
    await pg.query(`update public.wivo_owner_claim set locked_until = now() - interval '1 second' where org_id = $1`, [ORG])
  })

  it("the right code, but Auth refuses the account: the clinic stays claimable, and the reason is recorded", async () => {
    expect(await ask(claimBody(), fakeAuth({ failure: 'email_taken' }).auth)).toEqual({ status: 409, body: { ok: false, error: 'email_taken' } })
    expect(await ask(claimBody(), fakeAuth({ failure: 'weak_password' }).auth)).toEqual({ status: 400, body: { ok: false, error: 'weak_password' } })
    expect(await ask(claimBody(), fakeAuth({ failure: 'auth' }).auth)).toEqual({ status: 502, body: { ok: false, error: 'failed' } })
    expect((await ask({ action: 'claim_status', org: ORG })).body).toMatchObject({ state: 'open' })
    expect((await results()).slice(-3)).toEqual(['failed', 'failed', 'failed'])
  })

  it('an account that cannot be made the owner is removed again, and nothing is claimed', async () => {
    const someoneElse = await createTenant(pg, 'Elsewhere')
    const { auth, deleted } = fakeAuth({ userId: someoneElse.workerId })
    await expect(ask(claimBody(), auth)).rejects.toThrow(/not a new account/)
    expect(deleted).toEqual([someoneElse.workerId])
    expect((await ask({ action: 'claim_status', org: ORG })).body).toMatchObject({ state: 'open' })
    expect((await results()).at(-1)).toBe('failed')
  })

  it('the right code: the account is made and is the owner; it works once', async () => {
    const { auth, made } = fakeAuth()
    expect(await ask(claimBody(), auth)).toEqual({ status: 200, body: { ok: true } })
    expect(made).toHaveLength(1)
    const { rows } = await pg.query<{ email: string; clinic_id: string; role: string; org_role: string }>(
      `select u.email, p.clinic_id, p.role, p.org_role from auth.users u join public.profiles p on p.id = u.id where u.id = $1`, [made[0]])
    expect(rows).toEqual([{ email: 'mari@kliinik.ee', clinic_id: ORG, role: 'owner', org_role: 'owner' }])
    expect((await ask({ action: 'claim_status', org: ORG })).body).toEqual({ ok: true, state: 'owned' })

    const again = fakeAuth()
    expect(await ask(claimBody({ email: 'other@kliinik.ee' }), again.auth)).toEqual({ status: 409, body: { ok: false, error: 'already_owned' } })
    expect(again.made).toEqual([])
    expect((await results()).slice(-2)).toEqual(['claimed', 'owned'])
  })

  it('nothing to claim for another organisation; an expired claim is refused', async () => {
    expect(await ask(claimBody({ org: crypto.randomUUID() }), fakeAuth().auth)).toEqual({ status: 404, body: { ok: false, error: 'nothing_to_claim' } })

    pg = await freshDb()
    await pg.query(`select public.wivo_instance_create('stable')`)
    await ask(await setupBody(), undefined, `Bearer ${SECRET}`)
    await pg.exec(`alter table public.wivo_owner_claim disable trigger wivo_owner_claim_guard`)
    await pg.query(`update public.wivo_owner_claim set created_at = now() - interval '14 days 1 minute'`)
    await pg.exec(`alter table public.wivo_owner_claim enable trigger wivo_owner_claim_guard`)
    const { auth, made } = fakeAuth()
    expect(await ask(claimBody(), auth)).toEqual({ status: 410, body: { ok: false, error: 'expired' } })
    expect(made).toEqual([])
    expect(await results()).toEqual(['expired'])
  }, 120_000)
})

describe('the function itself (wivo-update/index.ts)', () => {
  const source = readFileSync(join(__dirname, '..', 'wivo-update', 'index.ts'), 'utf8')

  it('wires the claim to Auth with the service key, made only when a claim needs it', () => {
    expect(source).toContain('claimAuth,')
    expect(source).toMatch(/const key = serviceClientKey\(env\)\s*\n\s*if \(!key\) return null/)
    expect(source).not.toMatch(/^const service = createClient/m)
  })

  it('never logs what a person typed (its one log line names a SQLSTATE only)', () => {
    expect(source).not.toMatch(/console\.\w+\([^)]*(password|email|body)/)
    expect(source.match(/console\.\w+\(/g)).toHaveLength(1)
  })
})
