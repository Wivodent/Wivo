// GENERATED — DO NOT EDIT. A copy of shared/onboarding/claimCode.ts for the Edge Functions
// (supabase/functions/README.md: a deploy may not bundle imports from outside supabase/).
// Regenerate:  node scripts/copy-shared-to-functions.mjs   (generatedCopy.test.ts checks it).

/**
 * The owner claim code (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.5): what a code
 * looks like, how it is read back from what a person typed, and its hash.
 *
 * One file for every side, so they cannot drift apart:
 *   - the provisioning side (scripts/setup-clinic.mjs today, the platform's
 *     worker later) makes the code and sends ONLY its hash to the clinic's
 *     own `wivo-update` (supabase/functions/_shared/generated/claimCode.ts is
 *     a copy of this file, scripts/copy-shared-to-functions.mjs);
 *   - `wivo-update`'s `claim` action hashes what the person typed the same
 *     way and lets the database compare (sql/173);
 *   - the app checks the form before it sends anything.
 *
 * A code is 16 characters from a 32-character alphabet without I, O, 0 and 1
 * (80 bits), shown as four groups of four: `K7QM-3VXA-P9DT-HW2C`. Lower case,
 * spaces and dashes are forgiven when it is typed back. 32 divides 256, so a
 * random byte's low five bits pick a character with no bias.
 *
 * No imports: Deno, Vitest, the browser and Node load it as it is.
 */

export const CLAIM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CLAIM_CODE_LENGTH = 16
/** Decision 15 (Kevin, 2026-12-02): the code lives 14 days. */
export const CLAIM_DAYS = 14
/** Three wrong codes lock claiming for an hour (6.5 step 3). */
export const CLAIM_TRIES = 3
export const CLAIM_LOCK_MINUTES = 60
/** The project's own minimum (6.3 step 8); bcrypt reads at most 72 bytes. */
export const OWNER_PASSWORD_MIN = 10
export const OWNER_PASSWORD_MAX = 72

/** A new code from a cryptographic random source. `random` is for tests only. */
export function makeClaimCode(random: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(CLAIM_CODE_LENGTH)
  if (bytes.length !== CLAIM_CODE_LENGTH) throw new Error('not enough random bytes')
  let out = ''
  for (const b of bytes) out += CLAIM_ALPHABET[b & 31]
  return out
}

/** `K7QM3VXAP9DTHW2C` -> `K7QM-3VXA-P9DT-HW2C`. */
export function formatClaimCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code
}

/** What was typed, as the code it means, or null when it cannot be a code at all. */
export function normaliseClaimCode(typed: unknown): string | null {
  if (typeof typed !== 'string' || typed.length > 64) return null
  const code = typed.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== CLAIM_CODE_LENGTH) return null
  for (const c of code) if (!CLAIM_ALPHABET.includes(c)) return null
  return code
}

/** The SHA-256 of a normalised code, as 64 lower-case hex digits: the only form that ever leaves the provisioning side. */
export async function claimCodeSha256(code: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)))
  return [...digest].map(b => b.toString(16).padStart(2, '0')).join('')
}

export const isSha256Hex = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)

export const isUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)

/** An e-mail address as an account needs it: one @, a dot in the domain, no spaces, at most 254 characters. */
export function ownerEmail(typed: unknown): string | null {
  if (typeof typed !== 'string') return null
  const email = typed.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

/** Long enough for the project's own rule, short enough for bcrypt (counted in bytes). */
export function ownerPasswordOk(password: unknown): password is string {
  return typeof password === 'string' && password.length >= OWNER_PASSWORD_MIN
    && new TextEncoder().encode(password).length <= OWNER_PASSWORD_MAX
}
