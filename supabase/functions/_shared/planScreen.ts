/**
 * The Edge Function `plan-screen` (test finding T2, sql/202): a treatment
 * plan on a second screen, by QR code. The patient's tablet or phone sends
 * the code it was given and nothing else:
 *
 *   { token, since?, open? }   -> { status: 'ok', rev, expiresAt, chosen?, state? }
 *                                 state only when rev differs from since;
 *                                 open: true on the page's first load (audited)
 *   { token, choose: optionId } -> { status: 'ok', chosen }
 *
 * A code that is unknown, revoked or past its 2 hours is 410 { status:
 * 'gone' }, whatever the reason: the answer tells a guesser nothing. The
 * database sees only the token's SHA-256 (plan_screen_read and
 * plan_screen_choose, the service key's alone). The function reads no other
 * table and returns nothing but what the PC put on the screen.
 *
 * No imports, so Deno and Vitest load it as it is.
 */

const TOKEN = /^[0-9a-f]{64}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type ScreenRequest =
  | { kind: 'read'; token: string; since: number | null; open: boolean }
  | { kind: 'choose'; token: string; option: string }

export function parseScreenRequest(body: unknown): ScreenRequest | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (typeof b.token !== 'string' || !TOKEN.test(b.token)) return null
  if ('choose' in b) {
    return typeof b.choose === 'string' && UUID.test(b.choose) ? { kind: 'choose', token: b.token, option: b.choose.toLowerCase() } : null
  }
  const since = typeof b.since === 'number' && Number.isInteger(b.since) && b.since >= 1 && b.since < 2 ** 31 ? b.since : null
  return { kind: 'read', token: b.token, since, open: b.open === true }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

type RpcResult = { data: unknown; error: unknown }

export interface ScreenDeps {
  /** A database function with the service key. */
  rpc: (fn: 'plan_screen_read' | 'plan_screen_choose', args: Record<string, unknown>) => Promise<RpcResult>
  /** The device's browser name, for the open's audit entry. */
  agent: string
}

export interface ScreenAnswer { status: number; body: Record<string, unknown> }

const GONE: ScreenAnswer = { status: 410, body: { status: 'gone' } }

export async function handlePlanScreen(body: unknown, deps: ScreenDeps): Promise<ScreenAnswer> {
  const r = parseScreenRequest(body)
  if (!r) return { status: 400, body: { error: 'bad request' } }
  const hash = await sha256Hex(r.token)

  if (r.kind === 'choose') {
    const { data, error } = await deps.rpc('plan_screen_choose', { p_hash: hash, p_option: r.option })
    if (error || !data || typeof data !== 'object') return { status: 500, body: { error: 'try again' } }
    const d = data as Record<string, unknown>
    if (d.status === 'ok') return { status: 200, body: { status: 'ok', chosen: d.chosen } }
    if (d.status === 'bad') return { status: 400, body: { error: 'bad request' } }
    return GONE
  }

  const { data, error } = await deps.rpc('plan_screen_read', {
    p_hash: hash, p_since: r.since, p_open: r.open, p_agent: deps.agent.slice(0, 300),
  })
  if (error || !data || typeof data !== 'object') return { status: 500, body: { error: 'try again' } }
  const d = data as Record<string, unknown>
  if (d.status !== 'ok') return GONE
  const out: Record<string, unknown> = { status: 'ok', rev: d.rev, expiresAt: d.expires_at }
  if (d.chosen) out.chosen = d.chosen
  if (d.state !== undefined) out.state = d.state
  return { status: 200, body: out }
}
