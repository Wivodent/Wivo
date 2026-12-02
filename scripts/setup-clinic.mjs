#!/usr/bin/env node
/**
 * Step 0's organisation row and owner claim code, for a clinic's NEW project
 * (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.3 step 6, 6.5, 11). Kevin runs it
 * after `wivo-update`'s first install, while the one-time setup secret is
 * still set, and before deleting it.
 *
 *   npm run setup-clinic -- --url https://<ref>.supabase.co --name "Hammaslabor OY" \
 *       --country EE --language et [--prefix HLB] [--org <uuid>] [--dry-run]
 *
 * What it does:
 *   1. makes a claim code (16 characters, crypto RNG, shown as XXXX-XXXX-XXXX-XXXX);
 *   2. sends the project's own `wivo-update` { action: 'setup_clinic' } with
 *      the organisation (its id: --org, else a new one), name, country,
 *      language, optional job code prefix, and ONLY THE CODE'S HASH,
 *      authorised by the setup secret (WIVO_SETUP_SECRET in the environment,
 *      else asked for, hidden; never an argument, so never in the shell's
 *      history);
 *   3. prints the organisation id (the licence's --org) and the code, once.
 *      The code is in no file and no log. Give it to the buyer with the
 *      licence; it works for 14 days, once.
 *
 * A retry for the same --org changes nothing on the project (it answers
 * "already") and prints no code: the first code stands. A lost code has no
 * repair from here (the product rule: no access after setup); the buyer's
 * own dashboard is the way (docs/CLINIC-SETUP.md 11.4).
 *
 * Refused before anything is sent: production, the test copy (real data) and
 * every clinic's own project in clinics/*.json (scripts/fake-project.mjs
 * refusedRef). --dry-run prints what would be sent, with the hash, and sends
 * nothing.
 *
 * The work is in setupClinic(), with the network and the random source
 * passed in, so scripts/setupClinic.test.ts runs it with no network at all.
 * The code's rules are shared/onboarding/claimCode.ts's; the same test checks
 * this copy against it.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { argv, env, exit, stdin, stdout } from 'node:process'
import { fileURLToPath } from 'node:url'
import { refOfProjectUrl, refusedRef } from './fake-project.mjs'

/** As shared/onboarding/claimCode.ts (the test compares them). */
export const CLAIM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CLAIM_CODE_LENGTH = 16
export const CLAIM_DAYS = 14

export function makeClaimCode(random = n => randomBytes(n)) {
  const bytes = random(CLAIM_CODE_LENGTH)
  if (bytes.length !== CLAIM_CODE_LENGTH) throw new Error('not enough random bytes')
  return [...bytes].map(b => CLAIM_ALPHABET[b & 31]).join('')
}

export const formatClaimCode = code => code.match(/.{1,4}/g).join('-')
export const claimCodeSha256 = code => createHash('sha256').update(code, 'utf8').digest('hex')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The options, checked; or `problem`. */
export function setupOptions(args, environment = env) {
  const flag = name => { const i = args.indexOf(name); return i >= 0 && i + 1 < args.length ? args[i + 1] : null }
  const url = (flag('--url') ?? '').replace(/\/+$/, '')
  const ref = refOfProjectUrl(url)
  if (!ref) return { problem: '--url must be the project address, https://<ref>.supabase.co' }
  const refused = refusedRef(ref)
  if (refused) return { problem: `Refused: ${refused}. This tool is only for a new clinic's own new project.` }
  const name = (flag('--name') ?? '').trim()
  if (name.length < 1 || name.length > 200) return { problem: '--name: the clinic\'s name, 1 to 200 characters' }
  const country = (flag('--country') ?? '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(country)) return { problem: '--country: two letters, e.g. EE, LV, LT, FI' }
  const language = flag('--language') ?? ''
  if (!['en', 'et', 'ru'].includes(language)) return { problem: '--language: en, et or ru' }
  const prefix = flag('--prefix')
  if (prefix !== null && !/^[A-Z][A-Z0-9]{1,5}$/.test(prefix)) return { problem: '--prefix: 2 to 6 capital letters or digits, starting with a letter (leave it out to have one made from the name)' }
  const org = flag('--org')
  if (org !== null && !UUID.test(org)) return { problem: '--org: a UUID in lower case (leave it out to have one made)' }
  return {
    url, ref, name, country, language, prefix, org,
    dryRun: args.includes('--dry-run'),
    secret: environment.WIVO_SETUP_SECRET ?? null,
  }
}

/**
 * Makes the code and sends its hash. Returns what to print: the organisation,
 * the code (only when this call made the clinic) and when it expires; or
 * throws with the function's answer.
 */
export async function setupClinic(o, { fetch: send = fetch, random, newOrg = randomUUID, now = () => new Date() } = {}) {
  const org = o.org ?? newOrg()
  const code = makeClaimCode(random)
  const body = {
    action: 'setup_clinic', org, name: o.name, code_prefix: o.prefix ?? null, country: o.country, language: o.language,
    claim_sha256: claimCodeSha256(code),
  }
  const endpoint = `${o.url}/functions/v1/wivo-update`
  if (o.dryRun) return { dryRun: true, endpoint, body }
  if (!o.secret || o.secret.length < 32) throw new Error('The setup secret (WIVO_SETUP_SECRET, at least 32 characters) is needed.')

  const res = await send(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${o.secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const answer = await res.json().catch(() => null)
  if (!res.ok || answer?.ok !== true) {
    throw new Error(`wivo-update refused (${res.status}): ${answer?.error ?? 'no answer'}. Nothing was changed by this call.`)
  }
  const expires = new Date(now().getTime() + CLAIM_DAYS * 86_400_000)
  return answer.result === 'created'
    ? { org, code: formatClaimCode(code), expires: expires.toISOString().slice(0, 10) }
    : { org, code: null, already: true }
}

const ask = question => new Promise(done => {
  const rl = createInterface({ input: stdin, output: stdout, terminal: true })
  stdout.write(question)
  rl._writeToOutput = () => {}
  rl.question('', answer => { rl.close(); stdout.write('\n'); done(answer.trim()) })
})

async function main() {
  const o = setupOptions(argv.slice(2))
  if (o.problem) { console.error(o.problem); exit(2) }
  if (!o.dryRun && !o.secret) o.secret = await ask('The one-time setup secret (hidden): ')
  const r = await setupClinic(o)
  if (r.dryRun) {
    console.log(`Would send to ${r.endpoint}:\n${JSON.stringify(r.body, null, 2)}\n(dry run: nothing sent; this code is thrown away)`)
    return
  }
  console.log(`Organisation:  ${r.org}   (the licence's --org)`)
  if (r.already) {
    console.log('This clinic was already set up: nothing changed, and its first claim code still stands.')
    return
  }
  console.log(`Claim code:    ${r.code}   (works once, until ${r.expires})`)
  console.log('Shown only now. Give it to the buyer with the licence; it is kept nowhere.')
}

if (argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(`\n${e instanceof Error ? e.message : String(e)}`); exit(1) })
}
