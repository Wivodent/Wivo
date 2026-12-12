/**
 * A treatment plan on a second screen, by QR code (test finding T2, sql/202).
 * The patient's tablet or phone (the clinic's web app at /screen#<code>)
 * reads what the PC shows and sends the option the patient chose. The work
 * is in ../_shared/planScreen.ts (tested).
 *
 * Deployed with --no-verify-jwt (config.toml): the device has no user token
 * and no key of this project. The code is the guard (64 hex characters, only
 * its hash in the database, one plan, 2 hours, revocable), with a rate limit
 * per hashed address. The service key calls the two device functions and
 * nothing else; every open is audited by the database.
 *
 * Deploy: `supabase functions deploy plan-screen --no-verify-jwt --project-ref <ref>`.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { APP_ALLOWED_HEADERS } from '../_shared/appVersion.ts'
import { serviceClientKey } from '../_shared/serviceAuth.ts'
import { ipKey, take } from '../_shared/ratelimit.ts'
import { handlePlanScreen } from '../_shared/planScreen.ts'

const env = (name: string) => Deno.env.get(name)
const service = createClient(env('SUPABASE_URL') ?? '', serviceClientKey(env), {
  auth: { persistSession: false, autoRefreshToken: false },
})

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': APP_ALLOWED_HEADERS,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** Reads per minute per address: the page asks every 2 seconds; a few devices share a clinic's network. */
const PER_MINUTE = 200

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'bad request' })
  if (!take(await ipKey(req), PER_MINUTE)) return json(429, { error: 'slow down' })

  let body: unknown = null
  try { body = await req.json() } catch { /* empty body: bad request below */ }

  const answer = await handlePlanScreen(body, {
    rpc: async (fn, args) => await service.rpc(fn, args),
    agent: req.headers.get('User-Agent') ?? '',
  })
  return json(answer.status, answer.body)
})

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}
