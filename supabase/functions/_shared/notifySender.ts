/**
 * What `send-notifications` does each minute, with everything it talks to
 * passed in, so it can be tested without Deno, a database or the network.
 * The function (send-notifications/index.ts) checks the caller and wires
 * these to Supabase, fetch and the VAPID push.
 *
 * Three independent parts, in this order: notification e-mails, bug-report
 * e-mails, phone pushes. Push NEVER depends on e-mail: without
 * RESEND_API_KEY / NOTIFY_FROM (e-mail not set up yet, as on production and
 * the test copy in Run 3) the e-mails are skipped with a warning and the
 * pushes still go. Until this file, a missing e-mail secret returned 500
 * before any push was sent — phones never rang.
 *
 * EMAIL_ALLOW_ONLY (the test copy only, mailAllow.ts): a notice for any
 * other address is marked done without being sent.
 *
 * Resend's limit (mailQuota.ts, sql/125): the first refusal for the daily or
 * monthly limit stops the e-mails of this run (the rest would be refused
 * too), is recorded with record_mail_quota_hit (the log, and the owner's
 * bell once a day) and warned in the function's log. The refused notices
 * stay unsent and are tried again next minute. Pushes still go.
 *
 * Imports carry their `.ts`: Deno needs the extension and Vitest accepts it.
 */
import { mayMail } from './mailAllow.ts'
import { quotaLimit, QUOTA_WARNING, type QuotaKind } from './mailQuota.ts'
import { pushText, pushLang } from './pushText.ts'
import { scrubPersonalData } from './generated/scrub.ts'
import { clientMailSubject, clientMailText, type ClientMailKind } from './generated/clientMail.ts'

export type PushResult = 'ok' | 'gone' | 'failed'

export interface SenderDeps {
  env: (name: string) => string | undefined
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>
  signingKey: (publicKey: string, privateKey: string) => Promise<CryptoKey>
  /** One phone. `message`: the text and that browser's keys (vapid.ts encrypts it); null: an empty push. */
  push: (endpoint: string, signing: CryptoKey, publicKey: string, subject: string,
         message: { keys: { p256dh: string; auth: string }; text: string } | null) => Promise<PushResult>
  warn: (message: string) => void
}

export interface SenderResult {
  ok: boolean
  dry: boolean
  email: { status: 'sent' | 'skipped' | 'error'; sent: number; failed: { id: string; error: string }[]; error?: string; limit?: QuotaKind }
  bugs: { sent: number; error?: string; limit?: QuotaKind }
  /** sql/142: the Network clients' e-mails (subject and a link only). A database before 142: an error here, nothing else. */
  clients: { sent: number; error?: string; limit?: QuotaKind }
  pushes: { sent: number; gone: number; error?: string }
}

type Lang = 'en' | 'et' | 'ru'
type Kind = 'job_shared' | 'stage_handover' | 'question' | 'files_added' | 'stage_reached' | 'assigned' | 'mfa_removed' | 'mfa_reset'
  | 'update_installed' | 'update_failed' | 'update_stale' | 'stage_progress'
  // sql/138, 142, 143: orders from outside. No reference in the subject: the notice's detail is not read here.
  | 'client_order' | 'client_request' | 'client_message' | 'client_review'
  // sql/144
  | 'job_adjust' | 'client_fit'
  // sql/145
  | 'delivery_problem' | 'problem_resolved' | 'received_reminder'
  // sql/151: never the client's name in the subject.
  | 'invoice_ready'
  // sql/153: a client approved or declined a price.
  | 'client_price'
  // sql/160: talk per step. Never the text in the subject.
  | 'mention' | 'step_message' | 'step_handover'
  // sql/190: a step past its due date. The step's name is not in the subject (only its key is known here).
  | 'step_overdue'

const SUBJECT: Record<Lang, Record<Kind, string>> = {
  en: { job_shared: 'Job {code} was shared with you', stage_handover: 'Job {code} was handed over to you', question: 'New question on job {code}', files_added: 'New files on job {code}', stage_reached: 'Job {code} moved to a new stage', assigned: 'You were put on job {code}', mfa_removed: 'An authenticator was removed from your Wivo account', mfa_reset: 'Your Wivo two-factor sign-in was reset', update_installed: 'Wivo was updated', update_failed: 'A Wivo update failed; nothing was changed', update_stale: 'Wivo can\'t confirm that your clinic has the latest updates', stage_progress: 'Job {code} changed stage', client_order: 'A new order from outside', client_request: 'Someone asks to connect through Wivo Network', client_message: 'A client wrote on an order', client_review: 'A client answered a review', job_adjust: 'Job {code} needs adjustment', client_fit: 'A client said how the work fitted', delivery_problem: 'A problem with a delivery', problem_resolved: 'The delivery problem on job {code} was resolved', received_reminder: 'Did job {code} arrive?', invoice_ready: 'An invoice is ready to check', client_price: 'A client answered your price', mention: 'You were mentioned on job {code}', step_message: 'New message on a step of job {code}', step_handover: 'Job {code} was handed over to your step', step_overdue: 'A step of job {code} is past its due date' },
  et: { job_shared: 'Töö {code} jagati teiega', stage_handover: 'Töö {code} anti teile üle', question: 'Uus küsimus tööl {code}', files_added: 'Tööle {code} lisati faile', stage_reached: 'Töö {code} liikus uude etappi', assigned: 'Sind määrati tööle {code}', mfa_removed: 'Sinu Wivo kontolt eemaldati autentimisrakendus', mfa_reset: 'Sinu Wivo kaheastmeline sisselogimine lähtestati', update_installed: 'Wivo uuendati', update_failed: 'Wivo uuendus ebaõnnestus, midagi ei muutunud', update_stale: 'Wivo ei saa kinnitada, et sinu kliinikul on viimased uuendused', stage_progress: 'Töö {code} vahetas etappi', client_order: 'Uus tellimus väljast', client_request: 'Keegi soovib Wivo Networki kaudu ühendust', client_message: 'Klient kirjutas tellimuse juures', client_review: 'Klient vastas ülevaatusele', job_adjust: 'Töö {code} vajab parandamist', client_fit: 'Klient andis teada, kuidas töö sobis', delivery_problem: 'Probleem tarnega', problem_resolved: 'Töö {code} tarneprobleem on lahendatud', received_reminder: 'Kas töö {code} jõudis kohale?', invoice_ready: 'Arve ootab kontrolli', client_price: 'Klient vastas hinnapakkumisele', mention: 'Sind mainiti tööl {code}', step_message: 'Uus sõnum töö {code} etapil', step_handover: 'Töö {code} anti üle sinu etapile', step_overdue: 'Töö {code} üks etapp on tähtajast üle' },
  ru: { job_shared: 'Работа {code} передана вам', stage_handover: 'Этап работы {code} передан вам', question: 'Новый вопрос по работе {code}', files_added: 'Новые файлы в работе {code}', stage_reached: 'Работа {code} перешла на новый этап', assigned: 'Вас назначили на работу {code}', mfa_removed: 'Из вашей учётной записи Wivo удалён аутентификатор', mfa_reset: 'Двухфакторный вход в Wivo для вас сброшен', update_installed: 'Wivo обновлён', update_failed: 'Обновление Wivo не удалось, ничего не изменено', update_stale: 'Wivo не может подтвердить, что у вашей клиники последние обновления', stage_progress: 'Работа {code} сменила этап', client_order: 'Новый заказ извне', client_request: 'Кто-то просит подключения через Wivo Network', client_message: 'Клиент написал по заказу', client_review: 'Клиент ответил на проверку', job_adjust: 'Работа {code} требует доработки', client_fit: 'Клиент сообщил, как подошла работа', delivery_problem: 'Проблема с доставкой', problem_resolved: 'Проблема с доставкой работы {code} решена', received_reminder: 'Работа {code} доставлена?', invoice_ready: 'Счёт ждёт проверки', client_price: 'Клиент ответил на предложенную цену', mention: 'Вас упомянули в работе {code}', step_message: 'Новое сообщение на этапе работы {code}', step_handover: 'Работа {code} передана на ваш этап', step_overdue: 'Этап работы {code} просрочен' },
}
const OPEN: Record<Lang, string> = { en: 'Open in Wivo', et: 'Ava Wivos', ru: 'Открыть в Wivo' }

interface Pending { id: string; email: string; job_id: string | null; job_code: string | null; kind: Kind; language: string }

export const EMAIL_NOT_SET = 'RESEND_API_KEY or NOTIFY_FROM is not set: e-mail skipped, pushes still sent'

export async function runSender(deps: SenderDeps, dry: boolean): Promise<SenderResult> {
  const key = deps.env('RESEND_API_KEY')
  const from = deps.env('NOTIFY_FROM')
  const emailReady = dry || (!!key && !!from)
  if (!emailReady) deps.warn(EMAIL_NOT_SET)

  const email = emailReady ? await sendEmails(deps, dry, key, from) : { status: 'skipped' as const, sent: 0, failed: [] }
  // Over the limit, bug reports would be refused as well: they wait too.
  const bugs = !emailReady ? { sent: 0, error: 'e-mail not set up' }
    : email.limit ? { sent: 0, limit: email.limit }
      : await sendBugReports(deps, dry, key, from)
  const clients = !emailReady ? { sent: 0, error: 'e-mail not set up' }
    : email.limit || bugs.limit ? { sent: 0, limit: email.limit ?? bugs.limit }
      : await sendClientEmails(deps, dry, key, from)
  const pushes = await sendPushes(deps, dry)
  if (pushes.error) deps.warn(`push: ${pushes.error}`)
  return { ok: email.status !== 'error' && !pushes.error, dry, email, bugs, clients, pushes }
}

async function sendEmails(deps: SenderDeps, dry: boolean, key: string | undefined, from: string | undefined): Promise<SenderResult['email']> {
  const link = deps.env('APP_LINK') ?? ''
  const { data, error } = await deps.rpc('pending_notification_emails', { p_limit: 200 })
  if (error) return { status: 'error', sent: 0, failed: [], error: error.message }

  const sent: string[] = []
  const failed: { id: string; error: string }[] = []
  let limit: QuotaKind | null = null
  for (const n of (data ?? []) as Pending[]) {
    const lang: Lang = (['en', 'et', 'ru'] as const).includes(n.language as Lang) ? n.language as Lang : 'en'
    const code = n.job_code ?? '—'
    // A kind this build does not know yet is still worth an e-mail: never let it
    // stop the loop (and with it every other e-mail).
    const subject = (SUBJECT[lang][n.kind] ?? SUBJECT[lang].files_added).replace('{code}', code)
    const url = n.job_id ? link.replace('{id}', n.job_id)
      : appPage(link, n.kind.startsWith('mfa_') || n.kind.startsWith('update_') ? '/settings' : n.kind.startsWith('client_') ? '/orders' : '/')
    const text = url ? `${subject}\n\n${OPEN[lang]}: ${url}\n` : `${subject}\n`
    if (dry || !mayMail(n.email, deps.env('EMAIL_ALLOW_ONLY'))) { sent.push(n.id); continue }
    const res = await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: n.email, subject, text }),
    })
    if (res.ok) { sent.push(n.id); continue }
    const body = await res.text()
    failed.push({ id: n.id, error: `${res.status} ${body.slice(0, 200)}` })
    limit = quotaLimit(res.status, body)
    if (limit) break
  }
  if (limit) await recordQuota(deps, limit, 'notifications')

  if (!dry && sent.length > 0) {
    const { error: markErr } = await deps.rpc('mark_notifications_emailed', { p_ids: sent })
    if (markErr) return { status: 'error', sent: sent.length, failed, error: markErr.message, ...(limit ? { limit } : {}) }
  }
  return { status: 'sent', sent: sent.length, failed, ...(limit ? { limit } : {}) }
}

// ── The Network clients' e-mails (sql/142) ──────────────────────────────────
type ClientKind = ClientMailKind
/** sql/154 adds the client's language; before it there is none, and the e-mail is in English. */
interface ClientPending { id: string; email: string; kind: ClientKind; ref: string | null; clinic: string; language?: string | null }

/**
 * The subject, and nothing more: never the message, the reason, a name or
 * anything about the patient. In the client's language (sql/154, Network 006;
 * the words are in shared/network/clientMail.ts), English when not known.
 */
export function clientSubject(n: Pick<ClientPending, 'kind' | 'ref' | 'clinic'> & { language?: string | null }): string {
  return clientMailSubject(n.kind, n.ref, n.clinic, n.language)
}

async function sendClientEmails(deps: SenderDeps, dry: boolean, key: string | undefined, from: string | undefined): Promise<SenderResult['clients']> {
  const link = deps.env('NETWORK_LINK') ?? 'https://app.wivodent.com/network'
  const { data, error } = await deps.rpc('pending_client_emails', { p_limit: 200 })
  if (error) return { sent: 0, error: error.message }
  const sent: string[] = []
  let limit: QuotaKind | null = null
  for (const n of (data ?? []) as ClientPending[]) {
    const subject = clientSubject(n)
    if (dry || !mayMail(n.email, deps.env('EMAIL_ALLOW_ONLY'))) { sent.push(n.id); continue }
    const res = await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: n.email, subject, text: clientMailText(subject, link, n.language) }),
    })
    if (res.ok) { sent.push(n.id); continue }
    limit = quotaLimit(res.status, await res.text())
    if (limit) break
  }
  if (limit) await recordQuota(deps, limit, 'client-notifications')
  if (!dry && sent.length > 0) {
    const { error: markErr } = await deps.rpc('mark_client_notifications_emailed', { p_ids: sent })
    if (markErr) return { sent: sent.length, error: markErr.message, ...(limit ? { limit } : {}) }
  }
  return { sent: sent.length, ...(limit ? { limit } : {}) }
}

/** In the function's log, and in mail_quota_hit (sql/125) for the owner. Never throws. */
async function recordQuota(deps: SenderDeps, limit: QuotaKind, source: string): Promise<void> {
  deps.warn(`${QUOTA_WARNING[limit]} [${source}]`)
  try {
    const { error } = await deps.rpc('record_mail_quota_hit', { p_kind: limit, p_source: source })
    if (error) deps.warn(`record_mail_quota_hit: ${error.message}`)
  } catch (e) {
    deps.warn(`record_mail_quota_hit: ${e instanceof Error ? e.message : String(e)}`)
  }
}

/** No job to open (a security notice): the app's own page on the same site. */
function appPage(link: string, path: string): string {
  try { return new URL(link.replace('{id}', 'x')).origin + path } catch { return '' }
}

interface BugReport {
  id: string; org_name: string | null; app_version: string | null; screen: string | null
  message: string; recent_errors: { at?: string; message?: string; stack?: string }[]
  has_screenshot: boolean; created_at: string
}

async function sendBugReports(deps: SenderDeps, dry: boolean, key: string | undefined, from: string | undefined): Promise<SenderResult['bugs']> {
  const to = deps.env('BUG_REPORT_TO')
  if (!to) return { sent: 0, error: 'BUG_REPORT_TO not set' }
  const { data, error } = await deps.rpc('pending_bug_reports', { p_limit: 50 })
  if (error) return { sent: 0, error: error.message }
  const done: string[] = []
  let limit: QuotaKind | null = null
  for (const b of (data ?? []) as BugReport[]) {
    const subject = `Wivo bug: ${b.org_name ?? '—'} · ${b.screen ?? '—'} · v${b.app_version ?? '?'}`
    // Scrubbed again before it leaves the clinic's project (SECURITY-REVIEW-2026-12
    // M6): a desktop older than 2.5 sends the description as typed. A name cannot
    // be recognised; the app asks for none and shows the text before it is sent.
    const errors = (b.recent_errors ?? []).map(e => scrubPersonalData(`- ${e.at ?? ''} ${e.message ?? ''}\n${(e.stack ?? '').split('\n').slice(0, 4).join('\n')}`)).join('\n')
    const text = [
      `Organisation: ${b.org_name ?? '—'}`, `Screen: ${b.screen ?? '—'}`, `Version: ${b.app_version ?? '—'}`,
      `Reported: ${b.created_at}`, `Report id: ${b.id}`,
      `Screenshot: ${b.has_screenshot ? 'yes, in the bug-reports bucket' : 'none'}`,
      '', scrubPersonalData(b.message ?? ''), '', 'Recent errors:', errors || '(none)',
    ].join('\n')
    if (dry) { done.push(b.id); continue }
    const res = await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text }),
    })
    if (res.ok) { done.push(b.id); continue }
    limit = quotaLimit(res.status, await res.text())
    if (limit) break
  }
  if (limit) await recordQuota(deps, limit, 'bug_reports')
  if (!dry && done.length > 0) await deps.rpc('mark_bug_reports_emailed', { p_ids: done })
  return limit ? { sent: done.length, limit } : { sent: done.length }
}

interface PendingPush {
  notification_id: string; subscription_id: string; endpoint: string
  p256dh?: string | null; auth?: string | null
  /** sql/103; absent before it. */
  kind?: string | null; language?: string | null; unread?: number | null
}

/**
 * One push per phone, however many notifications wait for it — its title
 * says what happened or how many wait, and the app shows them all. A notification is done once a phone took the push or turned
 * out to be gone; one whose phones all failed is tried again next minute, for
 * an hour (pending_pushes). Twenty phones at a time, ten seconds each at most.
 */
export const PUSH_BATCH = 500

/** The contact the push services see when no VAPID_SUBJECT is set (a project set up without function secrets). */
export const DEFAULT_VAPID_SUBJECT = 'https://wivodent.com'

/**
 * The push key pair: the one the project made in its own Vault at its first
 * install (sql/171 wivo_push_keys, onboarding 6.3), else the function
 * secrets, as every project set up by hand has them. The apps read the
 * public key the same way round (vapid_public_key, else the built-in one),
 * so the pair that signs is the pair the phones subscribed with.
 */
async function pushKeys(deps: SenderDeps): Promise<{ pub: string; priv: string; subject: string } | null> {
  const subject = deps.env('VAPID_SUBJECT') || DEFAULT_VAPID_SUBJECT
  const { data, error } = await deps.rpc('wivo_push_keys', {})
  const vault = !error && data && typeof data === 'object' && !Array.isArray(data) ? data as { public?: unknown; private?: unknown } : null
  if (typeof vault?.public === 'string' && typeof vault.private === 'string') return { pub: vault.public, priv: vault.private, subject }
  const pub = deps.env('VAPID_PUBLIC_KEY')
  const priv = deps.env('VAPID_PRIVATE_KEY')
  return pub && priv && deps.env('VAPID_SUBJECT') ? { pub, priv, subject } : null
}

async function sendPushes(deps: SenderDeps, dry: boolean): Promise<SenderResult['pushes']> {
  const keys = await pushKeys(deps)
  if (!keys) return { sent: 0, gone: 0, error: 'VAPID keys not set' }
  const { pub, priv, subject } = keys
  const { data, error } = await deps.rpc('pending_pushes', { p_limit: PUSH_BATCH })
  if (error) return { sent: 0, gone: 0, error: error.message }
  const rows = (data ?? []) as PendingPush[]
  if (rows.length === 0) return { sent: 0, gone: 0 }

  const phones = new Map<string, { endpoint: string; notifications: string[]; kinds: string[]; row: PendingPush }>()
  for (const r of rows) {
    const p = phones.get(r.subscription_id) ?? { endpoint: r.endpoint, notifications: [], kinds: [], row: r }
    p.notifications.push(r.notification_id)
    if (r.kind) p.kinds.push(r.kind)
    phones.set(r.subscription_id, p)
  }
  // The words, per phone: what happened, or how many wait (pushText.ts). No
  // job code, patient or name, ever. Encrypted for that browser by `push`.
  const messageFor = (p: { kinds: string[]; row: PendingPush }) => {
    if (!p.row.p256dh || !p.row.auth) return null
    const words = pushText(p.kinds, p.row.unread ?? 0, pushLang(p.row.language))
    return { keys: { p256dh: p.row.p256dh, auth: p.row.auth }, text: JSON.stringify(words) }
  }
  const signing = await deps.signingKey(pub, priv)
  const ok: string[] = []
  const gone: string[] = []
  const done = new Set<string>()
  const list = [...phones]
  for (let i = 0; i < list.length; i += 20) {
    const slice = list.slice(i, i + 20)
    const results: PushResult[] = await Promise.all(slice.map(([, p]) =>
      dry ? Promise.resolve<PushResult>('ok') : deps.push(p.endpoint, signing, pub, subject, messageFor(p))))
    slice.forEach(([id, p], k) => {
      if (results[k] === 'ok') ok.push(id)
      if (results[k] === 'gone') gone.push(id)
      if (results[k] !== 'failed') p.notifications.forEach(n => done.add(n))
    })
  }
  // A full batch may have cut the last notification's phones short (rows come
  // ordered by notification, sql/091): leave it for the next run.
  if (rows.length === PUSH_BATCH) done.delete(rows[rows.length - 1].notification_id)
  if (!dry) {
    const { error: markErr } = await deps.rpc('mark_pushed', {
      p_notifications: [...done], p_ok_subscriptions: ok, p_gone_subscriptions: gone,
    })
    if (markErr) return { sent: ok.length, gone: gone.length, error: markErr.message }
  }
  return { sent: ok.length, gone: gone.length }
}
