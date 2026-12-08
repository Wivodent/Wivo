/**
 * wivo-update: each clinic's own updater (docs/ARCHITECTURE-INSTANCES.md 5b, 5g;
 * docs/DB-UPDATES-PLAN.md).
 *   { action: 'check' }                    the project's scheduled job (its job secret or service key), or an approver
 *   { action: 'install', version }         an approver, with a code under 5 minutes old
 *   { action: 'adopt', version? }          the owner, with a code under 5 minutes old, once (a database built by hand)
 *   { action: 'first_install', version? }  the one-time setup secret, once, on an empty project
 *   { action: 'setup_clinic', ... }        the one-time setup secret: the organisation row, no owner, and
 *                                          the owner claim code's HASH (onboarding 6.3 step 6)
 *   { action: 'claim_status', org }        before sign-in: may this clinic still be claimed (onboarding 6.5)
 *   { action: 'claim', org, email, password, code }
 *                                          before sign-in: the first owner's account, once, with the claim code
 *   { action: 'capabilities' }             anyone: the actions this deployment answers (the app offers
 *                                          "Set up database updates" only when 'adopt' is among them,
 *                                          which it is only with WIVO_ADOPT_ORG set)
 *
 * Everything that decides is in ../_shared/wivoUpdate.ts, tested against the
 * real migrations. This file only connects it: the project's own database
 * connection (SUPABASE_DB_URL, which Supabase gives every Edge Function), the
 * network, the pinned roots (shared/release, in this function's own code),
 * where the signed list is published (its function secrets, sourcesFromEnv),
 * and the caller's token, which the database checks (update_approval,
 * sql/120; adopt_approval, sql/170).
 *
 * Function secrets (docs/CLINIC-ROLLOUT.md):
 *   WIVO_BUILD, WIVO_RELEASES_REPO   where the signed list is read, as the desktop of that build reads it
 *                                    (WIVO_BUILD=wivo: the shared channel, updates.wivodent.com, no repository);
 *   WIVO_CHANNEL                     `test` for a test project's new instance, `beta` for a shared-channel
 *                                    beta clinic (sql/172), else `stable`;
 *   WIVO_SETUP_SECRET                a first install only; deleted right after it.
 *   WIVO_ADOPT_ORG                   the organisation this project belongs to (clinics/<id>.json orgId):
 *                                    `adopt` only for it, and not at all without it (SECURITY-REVIEW-2026-12 H1).
 * None is a key to anything: the address is not trusted (signatures are), and
 * the setup secret opens only the first install of an empty project.
 *
 * The gateway's JWT check is OFF (verify_jwt = false in supabase/config.toml;
 * deploy with --no-verify-jwt), as for account-security: the caller's token
 * is checked by PostgREST on the first call, made as that user.
 *
 * Env (the platform's): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_DB_URL, and
 * the service key as for send-notifications. The service key is used for one
 * thing only: the owner claim creates the owner's account through Auth's
 * admin API (and removes it again if the owner cannot be recorded). The claim
 * code and the password are never logged or stored (../_shared/ownerClaim.ts).
 */
import postgres from 'npm:postgres@3.4.5'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import {
  channelFromEnv, functionsUrlFromEnv, handleUpdateRequest, limitedFetcher, publishableKeyFromEnv, sourcesFromEnv, type Db,
} from '../_shared/wivoUpdate.ts'
import { PINNED_ROOTS } from '../_shared/generated/release.ts'
import { isServiceRequest, serviceClientKey } from '../_shared/serviceAuth.ts'
import { authFailure, type ClaimAuth } from '../_shared/ownerClaim.ts'
import { APP_ALLOWED_HEADERS, callerVersionHeaders } from '../_shared/appVersion.ts'

const env = (name: string) => Deno.env.get(name)
const noSession = { persistSession: false, autoRefreshToken: false }

/**
 * The owner claim's account (onboarding 6.5): Auth's admin API with the
 * project's own service key. Made on first use, so a project without the key
 * still runs every other action (createClient refuses an empty key).
 */
// deno-lint-ignore no-explicit-any
let service: any = null
const serviceClient = () => {
  const key = serviceClientKey(env)
  if (!key) return null
  service ??= createClient(env('SUPABASE_URL') ?? '', key, { auth: noSession })
  return service
}
const claimAuth: ClaimAuth = {
  createUser: async (email, password) => {
    const client = serviceClient()
    if (!client) return { userId: null, failure: 'auth' }
    const { data, error } = await client.auth.admin.createUser({ email, password, email_confirm: true })
    return { userId: data?.user?.id ?? null, failure: error ? authFailure(error) : (data?.user?.id ? null : 'auth') }
  },
  deleteUser: async (userId) => { await serviceClient()?.auth.admin.deleteUser(userId) },
}

// A bearer token, not a cookie: any origin may ask, only an approver or the project's own job gets an answer.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': APP_ALLOWED_HEADERS,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** postgres.js behind the small Db that wivoUpdate.ts asks for. A migration runs by the simple protocol: several statements, no parameters. */
// deno-lint-ignore no-explicit-any
const asDb = (sql: any): Db => ({
  query: async (text, params = []) => ({ rows: [...await sql.unsafe(text, params)] }),
  exec: async text => { await sql.unsafe(text).simple() },
  transaction: fn => sql.begin((tx: unknown) => fn(asDb(tx))),
})

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json(405, { ok: false, error: 'bad_request' })

  const authorization = req.headers.get('Authorization')
  let body: unknown = null
  try { body = await req.json() } catch { /* answered as bad_request */ }

  // Lazy: nothing connects until a query needs it, so a bad request opens no connection.
  const sql = postgres(env('SUPABASE_DB_URL') ?? '', { max: 1, prepare: false, onnotice: () => {} })
  const asUser = createClient(env('SUPABASE_URL') ?? '', env('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization ?? '', ...callerVersionHeaders(req) } }, auth: noSession,
  })
  try {
    const answer = await handleUpdateRequest(authorization, body, {
      updater: {
        db: asDb(sql), fetch: limitedFetcher(fetch), pinned: PINNED_ROOTS, sources: sourcesFromEnv(env),
        channel: channelFromEnv(env), functionsUrl: functionsUrlFromEnv(env),
      },
      isService: a => isServiceRequest(a, env),
      asUser: fn => asUser.rpc(fn),
      setupSecret: env('WIVO_SETUP_SECRET') ?? null,
      publishableKey: publishableKeyFromEnv(env),
      claimAuth,
      adoptOrg: env('WIVO_ADOPT_ORG') ?? null,
    })
    return json(answer.status, answer.body)
  } catch (e) {
    // The code only: an error's text can quote data.
    const code = (e as { code?: unknown }).code
    console.error(`[wivo-update] failed: ${typeof code === 'string' ? code : 'error'}`)
    return json(500, { ok: false, error: 'failed' })
  } finally {
    await sql.end({ timeout: 5 })
  }
})

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}
