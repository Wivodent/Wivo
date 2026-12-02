/**
 * The first owner of a clinic set up by provisioning (docs/PLAN-SELF-SERVE-
 * ONBOARDING.md 6.3 step 6 and 6.5), as three `wivo-update` actions:
 *
 *   { action: 'setup_clinic', org, name, code_prefix?, country, language, claim_sha256 }
 *       the one-time setup secret only (the caller checked it): the
 *       organisation row with no owner, the instance claimed for it, the
 *       claim code's HASH, and the setup in the clinic's audit log
 *       (sql/173 wivo_setup_clinic). The code itself never reaches the
 *       project. A retry for the same organisation changes nothing.
 *
 *   { action: 'claim_status', org }
 *       before sign-in: may this clinic still be claimed? 'none', 'open',
 *       'owned', 'locked' (until) or 'expired'. Never the hash.
 *
 *   { action: 'claim', org, email, password, code }
 *       before sign-in: creates the account and makes it the organisation's
 *       owner, ONLY if the organisation has no owner, the claim is unused and
 *       under 14 days old, not locked, and the code's hash matches. Three
 *       wrong codes in a row lock claiming for an hour. Every attempt is in
 *       the clinic's own audit log (sql/173), with no password and no code.
 *
 * Nothing here is callable with the anon key at the database level: every
 * function in sql/173 runs only over the project's own database connection,
 * which only this Edge Function has. The account is made with the project's
 * own service key (Auth's admin API), inside the database transaction that
 * holds the claim's row lock, so two claims at once cannot both win; if the
 * owner cannot be recorded, the account is removed again.
 *
 * The decision (state, lock, expiry, the hash compare) is the database's, so
 * it holds whoever calls; this file checks the input, hashes the code
 * exactly as the provisioning side did (generated/claimCode.ts, a copy of
 * shared/onboarding/claimCode.ts) and turns results into answers.
 *
 * No imports but the generated copy: Deno and Vitest load it as it is.
 */
import {
  claimCodeSha256, isSha256Hex, isUuid, normaliseClaimCode, ownerEmail, ownerPasswordOk,
} from './generated/claimCode.ts'

/** The project's own database connection: the part of wivoUpdate.ts's Db this needs. */
export interface ClaimDb {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>
  transaction<T>(fn: (tx: ClaimDb) => Promise<T>): Promise<T>
}

/** Why Auth would not make the account, in the few words the app turns into a sentence. */
export type AuthFailure = 'email_taken' | 'weak_password' | 'auth'

/** Auth's admin API with the project's own service key (../wivo-update/index.ts). */
export interface ClaimAuth {
  createUser(email: string, password: string): Promise<{ userId: string | null; failure: AuthFailure | null }>
  deleteUser(userId: string): Promise<void>
}

export interface Answer {
  status: number
  body: Record<string, unknown>
}

const no = (status: number, error: string, more: Record<string, unknown> = {}): Answer =>
  ({ status, body: { ok: false, error, ...more } })

const obj = (body: unknown): Record<string, unknown> =>
  (body && typeof body === 'object' ? body : {}) as Record<string, unknown>

/** An Auth error, as supabase-js gives it, in our words. Never its text: it can quote what was typed. */
export function authFailure(error: { code?: unknown; message?: unknown; status?: unknown } | null | undefined): AuthFailure {
  const code = typeof error?.code === 'string' ? error.code : ''
  const message = typeof error?.message === 'string' ? error.message : ''
  if (code === 'email_exists' || code === 'user_already_exists' || /already (been )?registered/i.test(message)) return 'email_taken'
  if (code === 'weak_password' || /password/i.test(code)) return 'weak_password'
  return 'auth'
}

// ─── setup_clinic ────────────────────────────────────────────────────────────

export interface ClinicRow {
  org: string
  name: string
  codePrefix: string | null
  country: string
  language: 'en' | 'et' | 'ru'
  claimSha256: string
}

/** The setup request's fields, or null when one is missing or malformed. The database checks them again. */
export function clinicRowFrom(body: unknown): ClinicRow | null {
  const b = obj(body)
  const name = typeof b.name === 'string' ? b.name.trim() : ''
  const prefix = b.code_prefix === undefined || b.code_prefix === null ? null : b.code_prefix
  const country = typeof b.country === 'string' ? b.country.trim().toUpperCase() : ''
  if (!isUuid(b.org) || name.length < 1 || name.length > 200 || !isSha256Hex(b.claim_sha256)) return null
  if (prefix !== null && (typeof prefix !== 'string' || !/^[A-Z][A-Z0-9]{1,5}$/.test(prefix))) return null
  if (!/^[A-Z]{2}$/.test(country) || !['en', 'et', 'ru'].includes(b.language as string)) return null
  return { org: b.org, name, codePrefix: prefix, country, language: b.language as ClinicRow['language'], claimSha256: b.claim_sha256 }
}

/** The caller has shown the setup secret (wivoUpdate.ts isSetupRequest). */
export async function setupClinic(db: ClaimDb, body: unknown): Promise<Answer> {
  const row = clinicRowFrom(body)
  if (!row) return no(400, 'bad_request')
  try {
    const { rows } = await db.query<{ r: string }>(
      `select public.wivo_setup_clinic($1, $2, $3, $4, $5, $6) as r`,
      [row.org, row.name, row.codePrefix, row.country, row.language, row.claimSha256])
    return { status: 200, body: { ok: true, result: rows[0].r } }
  } catch (e) {
    const code = (e as { code?: unknown }).code
    if (code === '22023') return no(400, 'bad_request')
    // Not an instance yet, another clinic's, or a clinic already there.
    if (code === '42501') return no(409, 'not_allowed')
    throw e
  }
}

// ─── claim_status ────────────────────────────────────────────────────────────

export type ClaimState = 'none' | 'open' | 'owned' | 'locked' | 'expired'

export async function claimStatus(db: ClaimDb, body: unknown): Promise<Answer> {
  const org = obj(body).org
  if (!isUuid(org)) return no(400, 'bad_request')
  const { rows } = await db.query<{ s: { state: ClaimState; until?: string; expires?: string } }>(
    `select public.wivo_claim_status($1) as s`, [org])
  const s = rows[0].s
  return { status: 200, body: { ok: true, state: s.state, ...(s.until ? { until: s.until } : {}), ...(s.expires ? { expires: s.expires } : {}) } }
}

// ─── claim ───────────────────────────────────────────────────────────────────

export interface ClaimInput { org: string; email: string; password: string; code: string }

/** The claim's fields, checked, or the reason they are not usable. Nothing is recorded for these. */
export function claimInput(body: unknown): ClaimInput | { problem: 'bad_request' | 'bad_email' | 'weak_password' | 'bad_code' } {
  const b = obj(body)
  if (!isUuid(b.org)) return { problem: 'bad_request' }
  const email = ownerEmail(b.email)
  if (!email) return { problem: 'bad_email' }
  if (!ownerPasswordOk(b.password)) return { problem: 'weak_password' }
  // A typed string that cannot be a code is not an attempt at one: the app says so before sending.
  const code = normaliseClaimCode(b.code)
  if (!code) return { problem: 'bad_code' }
  return { org: b.org, email, password: b.password, code }
}

type Tried =
  | { result: 'none' | 'owned' | 'expired' | 'match' }
  | { result: 'locked'; until?: string }
  | { result: 'wrong'; tries_left?: number }

type Outcome = Tried | { result: 'claimed' } | { result: 'failed'; failure: AuthFailure }

export async function claim(db: ClaimDb, auth: ClaimAuth, body: unknown): Promise<Answer> {
  const input = claimInput(body)
  if ('problem' in input) return no(400, input.problem)
  const sha = await claimCodeSha256(input.code)

  // Set inside the transaction's callback, read after it.
  const made: { id: string | null } = { id: null }
  let outcome: Outcome
  try {
    outcome = await db.transaction(async (tx): Promise<Outcome> => {
      // wivo_claim_try holds the claim's row until this transaction ends: a second claim waits, then finds it owned.
      const { rows } = await tx.query<{ r: Tried }>(`select public.wivo_claim_try($1, $2) as r`, [input.org, sha])
      const tried = rows[0].r
      if (tried.result !== 'match') return tried
      const user = await auth.createUser(input.email, input.password)
      if (!user.userId) return { result: 'failed', failure: user.failure ?? 'auth' }
      made.id = user.userId
      await tx.query(`select public.wivo_claim_finish($1, $2, $3)`, [input.org, sha, made.id])
      return { result: 'claimed' }
    })
  } catch (e) {
    // The owner could not be recorded: the account must not stay behind without a clinic.
    if (made.id) await auth.deleteUser(made.id).catch(() => {})
    await db.query(`select public.wivo_claim_failed($1, 'error')`, [input.org]).catch(() => {})
    throw e
  }

  switch (outcome.result) {
    case 'claimed': return { status: 200, body: { ok: true } }
    case 'none': return no(404, 'nothing_to_claim')
    case 'owned': return no(409, 'already_owned')
    case 'expired': return no(410, 'expired')
    case 'locked': return no(429, 'locked', outcome.until ? { until: outcome.until } : {})
    case 'wrong': return no(403, 'wrong_code', typeof outcome.tries_left === 'number' ? { tries_left: outcome.tries_left } : {})
    case 'failed':
      await db.query(`select public.wivo_claim_failed($1, $2)`, [input.org, outcome.failure])
      return outcome.failure === 'email_taken' ? no(409, 'email_taken')
        : outcome.failure === 'weak_password' ? no(400, 'weak_password')
        : no(502, 'failed')
    default: return no(500, 'failed')
  }
}
