/**
 * send-notifications' work (notifySender.ts), against stand-ins for the
 * database, Resend and the push service. The bug this was written for: on a
 * project without the e-mail secrets the function answered 500 before it
 * reached the pushes, so no phone ever rang.
 */
import { describe, it, expect } from 'vitest'
import { runSender, EMAIL_NOT_SET, PUSH_BATCH, DEFAULT_VAPID_SUBJECT, type SenderDeps, type PushResult } from './notifySender'

const VAPID = { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', VAPID_SUBJECT: 'mailto:ops@test.invalid' }
const EMAIL = { RESEND_API_KEY: 're_test', NOTIFY_FROM: 'Wivo <noreply@test.invalid>', APP_LINK: 'https://wivo-test.pages.dev/job/{id}' }

function harness(opts: {
  env?: Record<string, string>
  pending?: ({ notification_id: string; subscription_id: string; endpoint: string } & Record<string, unknown>)[]
  emails?: { id: string; email: string; job_id: string | null; job_code: string | null; kind: string; language: string }[]
  push?: (endpoint: string) => PushResult
  rpcError?: string
  /** Resend's answer to the n-th send (0-based); default 200. */
  resend?: (n: number) => { status: number; body: string }
  bugs?: Record<string, unknown>[]
  /** sql/171: the push pair the project made in its own Vault. */
  vault?: { public: string; private: string }
} = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = []
  const pushed: string[] = []
  const messages: ({ keys: { p256dh: string; auth: string }; text: string } | null)[] = []
  const mailed: { to: string; subject: string }[] = []
  /** Each e-mail's plain text, by the address it went to. */
  const texts: { to: string; text?: string }[] = []
  const warnings: string[] = []
  const signedWith: { publicKey: string; subject: string }[] = []
  const deps: SenderDeps = {
    env: name => opts.env?.[name],
    rpc: async (fn, args) => {
      calls.push({ fn, args })
      if (opts.rpcError === fn) return { data: null, error: { message: `${fn} broke` } }
      if (fn === 'pending_pushes') return { data: opts.pending ?? [], error: null }
      if (fn === 'pending_notification_emails') return { data: opts.emails ?? [], error: null }
      if (fn === 'pending_bug_reports') return { data: opts.bugs ?? [], error: null }
      if (fn === 'wivo_push_keys') return { data: opts.vault ?? null, error: null }
      return { data: [], error: null }
    },
    fetch: async (_url, init) => {
      const body = JSON.parse(init.body) as { to: string; subject: string; text?: string }
      const answer = opts.resend?.(mailed.length) ?? { status: 200, body: '' }
      mailed.push({ to: body.to, subject: body.subject })
      texts.push({ to: body.to, text: body.text })
      return { ok: answer.status < 300, status: answer.status, text: async () => answer.body }
    },
    signingKey: async () => ({}) as CryptoKey,
    push: async (endpoint, _s, publicKey, subject, message) => { pushed.push(endpoint); signedWith.push({ publicKey, subject }); messages.push(message); return opts.push?.(endpoint) ?? 'ok' },
    warn: m => warnings.push(m),
  }
  const called = (fn: string) => calls.filter(c => c.fn === fn)
  return { deps, calls, called, pushed, messages, mailed, texts, warnings, signedWith }
}

const phone = (n: string, sub = 's1') => ({ notification_id: n, subscription_id: sub, endpoint: `https://web.push.apple.com/${sub}` })

describe('without the e-mail secrets', () => {
  it('skips e-mail with a warning, and still sends the pushes (the bug)', async () => {
    const h = harness({ env: VAPID, pending: [phone('n1')] })
    const r = await runSender(h.deps, false)
    expect(h.warnings).toEqual([EMAIL_NOT_SET])
    expect(h.called('pending_notification_emails')).toEqual([])
    expect(h.called('pending_bug_reports')).toEqual([])
    expect(h.mailed).toEqual([])
    expect(h.pushed).toEqual(['https://web.push.apple.com/s1'])
    expect(h.called('mark_pushed')[0].args).toEqual({ p_notifications: ['n1'], p_ok_subscriptions: ['s1'], p_gone_subscriptions: [] })
    expect(r).toMatchObject({ ok: true, email: { status: 'skipped', sent: 0 }, pushes: { sent: 1, gone: 0 } })
  })

  it('one secret of the two is not enough either', async () => {
    const h = harness({ env: { ...VAPID, RESEND_API_KEY: 're_test' }, pending: [phone('n1')] })
    expect((await runSender(h.deps, false)).email.status).toBe('skipped')
    expect(h.pushed).toHaveLength(1)
  })
})

describe('with the e-mail secrets', () => {
  it('sends e-mails (subject in the recipient\'s language, job link) and pushes', async () => {
    const h = harness({
      env: { ...VAPID, ...EMAIL },
      emails: [{ id: 'n1', email: 'tech@test.invalid', job_id: 'j1', job_code: 'TAL-26-0042', kind: 'stage_reached', language: 'et' }],
      pending: [phone('n1')],
    })
    const r = await runSender(h.deps, false)
    expect(h.warnings).toEqual([])
    expect(h.mailed).toEqual([{ to: 'tech@test.invalid', subject: 'Töö TAL-26-0042 liikus uude etappi' }])
    expect(h.called('mark_notifications_emailed')[0].args).toEqual({ p_ids: ['n1'] })
    expect(h.pushed).toHaveLength(1)
    expect(r).toMatchObject({ ok: true, email: { status: 'sent', sent: 1 }, pushes: { sent: 1 } })
  })

  it('on the test copy (EMAIL_ALLOW_ONLY) only allowed addresses are mailed; the rest are marked done', async () => {
    const h = harness({
      env: { ...VAPID, ...EMAIL, EMAIL_ALLOW_ONLY: '@wivodent.com' },
      emails: [
        { id: 'n1', email: 'kevin@wivodent.com', job_id: 'j1', job_code: 'TAL-26-0001', kind: 'question', language: 'en' },
        { id: 'n2', email: 'real.person@kliinik.ee', job_id: 'j1', job_code: 'TAL-26-0001', kind: 'question', language: 'en' },
      ],
    })
    await runSender(h.deps, false)
    expect(h.mailed.map(m => m.to)).toEqual(['kevin@wivodent.com'])
    expect(h.called('mark_notifications_emailed')[0].args).toEqual({ p_ids: ['n1', 'n2'] })
  })

  it('a security notice (sql/097) has its own subject, not a job\'s', async () => {
    const texts: string[] = []
    const h = harness({
      env: { ...VAPID, ...EMAIL },
      emails: [
        { id: 'n1', email: 'mari@test.invalid', job_id: null, job_code: null, kind: 'mfa_reset', language: 'et' },
        { id: 'n2', email: 'kai@test.invalid', job_id: null, job_code: null, kind: 'mfa_removed', language: 'en' },
      ],
    })
    const fetch = h.deps.fetch
    h.deps.fetch = async (url, init) => { texts.push((JSON.parse(init.body) as { text: string }).text); return fetch(url, init) }
    await runSender(h.deps, false)
    // The link opens Settings, not a job page with "{id}" in it.
    expect(texts[0]).toBe('Sinu Wivo kaheastmeline sisselogimine lähtestati\n\nAva Wivos: https://wivo-test.pages.dev/settings\n')
    expect(h.mailed).toEqual([
      { to: 'mari@test.invalid', subject: 'Sinu Wivo kaheastmeline sisselogimine lähtestati' },
      { to: 'kai@test.invalid', subject: 'An authenticator was removed from your Wivo account' },
    ])
  })

  it('an e-mail error does not stop the pushes', async () => {
    const h = harness({ env: { ...VAPID, ...EMAIL }, pending: [phone('n1')], rpcError: 'pending_notification_emails' })
    const r = await runSender(h.deps, false)
    expect(r.email).toMatchObject({ status: 'error', error: 'pending_notification_emails broke' })
    expect(h.pushed).toHaveLength(1)
    expect(r.ok).toBe(false)
  })
})

describe('pushes', () => {
  it('one push per phone however many notifications wait; gone phones are dropped; failed ones are retried', async () => {
    const h = harness({
      env: VAPID,
      pending: [phone('n1', 'a'), phone('n2', 'a'), phone('n3', 'gone'), phone('n4', 'bad')],
      push: e => (e.endsWith('/gone') ? 'gone' : e.endsWith('/bad') ? 'failed' : 'ok'),
    })
    const r = await runSender(h.deps, false)
    expect(h.pushed.sort()).toEqual(['https://web.push.apple.com/a', 'https://web.push.apple.com/bad', 'https://web.push.apple.com/gone'])
    expect(h.called('mark_pushed')[0].args).toEqual({
      p_notifications: ['n1', 'n2', 'n3'], p_ok_subscriptions: ['a'], p_gone_subscriptions: ['gone'],
    })
    expect(r.pushes).toEqual({ sent: 1, gone: 1 })
  })

  it('each phone gets its words in its person\'s language, with no job code or name; several waiting: how many', async () => {
    const keys = { p256dh: 'BP', auth: 'au' }
    const row = (n: string, sub: string, kind: string, language: string, unread: number) =>
      ({ ...phone(n, sub), ...keys, kind, language, unread })
    const h = harness({ env: VAPID, pending: [row('n1', 'et1', 'assigned', 'et', 1), row('n2', 'en3', 'stage_reached', 'en', 3)] })
    await runSender(h.deps, false)
    const byEndpoint = Object.fromEntries(h.pushed.map((e, i) => [e.split('/').pop(), h.messages[i]]))
    expect(JSON.parse(byEndpoint.et1!.text)).toEqual({ title: 'Sulle määrati töö', body: 'Ava Wivo, et tööd näha' })
    expect(JSON.parse(byEndpoint.en3!.text)).toEqual({ title: '3 new notifications', body: 'Open Wivo to see them' })
    expect(byEndpoint.et1!.keys).toEqual(keys)
  })

  it('a phone without keys (or before sql/103) still gets a push, an empty one', async () => {
    const h = harness({ env: VAPID, pending: [phone('n1')] })
    await runSender(h.deps, false)
    expect(h.messages).toEqual([null])
  })

  it('without the VAPID keys: nothing pushed, said in the result and the log', async () => {
    const h = harness({ env: EMAIL, pending: [phone('n1')] })
    const r = await runSender(h.deps, false)
    expect(h.pushed).toEqual([])
    expect(r.pushes.error).toBe('VAPID keys not set')
    expect(h.warnings).toContain('push: VAPID keys not set')
    expect(r.ok).toBe(false)
  })

  it('a full batch leaves its last notification for the next run', async () => {
    const pending = Array.from({ length: PUSH_BATCH }, (_, i) => phone(`n${i}`, `s${i}`))
    const h = harness({ env: VAPID, pending })
    await runSender(h.deps, false)
    const marked = h.called('mark_pushed')[0].args.p_notifications as string[]
    expect(marked).toHaveLength(PUSH_BATCH - 1)
    expect(marked).not.toContain(`n${PUSH_BATCH - 1}`)
  })

  it('dry run: nothing is sent or marked, e-mail secrets or not', async () => {
    const h = harness({ env: VAPID, pending: [phone('n1')] })
    const r = await runSender(h.deps, true)
    expect(h.pushed).toEqual([])
    expect(h.called('mark_pushed')).toEqual([])
    expect(h.warnings).toEqual([])
    expect(r).toMatchObject({ dry: true, pushes: { sent: 1 } })
  })
})

describe("Resend's sending limit (sql/125)", () => {
  const DAILY = '{"statusCode":429,"message":"You have reached your daily email sending quota.","name":"daily_quota_exceeded"}'
  const mail = (id: string) => ({ id, email: `${id}@test.invalid`, job_id: 'j1', job_code: 'RIG-26-0001', kind: 'files_added', language: 'en' })

  it('stops at the first refusal, records it, warns, marks only what went, and still pushes', async () => {
    const h = harness({
      env: { ...VAPID, ...EMAIL, BUG_REPORT_TO: 'bugs@test.invalid' },
      emails: [mail('n1'), mail('n2'), mail('n3')],
      bugs: [{ id: 'b1', org_name: 'Riga', app_version: '2.1.0', screen: 'x', message: 'm', recent_errors: [], has_screenshot: false, created_at: 'now' }],
      resend: n => (n === 0 ? { status: 200, body: '' } : { status: 429, body: DAILY }),
      pending: [phone('n1')],
    })
    const r = await runSender(h.deps, false)
    expect(h.mailed.map(m => m.to)).toEqual(['n1@test.invalid', 'n2@test.invalid'])
    expect(h.called('record_mail_quota_hit').map(c => c.args)).toEqual([{ p_kind: 'daily', p_source: 'notifications' }])
    expect(h.called('mark_notifications_emailed')[0].args).toEqual({ p_ids: ['n1'] })
    expect(h.called('pending_bug_reports')).toEqual([])
    expect(h.warnings.join('\n')).toMatch(/daily sending limit/)
    expect(r.email.limit).toBe('daily')
    expect(r.bugs.limit).toBe('daily')
    expect(h.pushed).toHaveLength(1)
  })

  it('a refusal that is not the limit does not stop the others or record anything', async () => {
    const h = harness({
      env: { ...VAPID, ...EMAIL },
      emails: [mail('n1'), mail('n2')],
      resend: n => (n === 0 ? { status: 422, body: '{"name":"validation_error"}' } : { status: 200, body: '' }),
    })
    const r = await runSender(h.deps, false)
    expect(h.mailed).toHaveLength(2)
    expect(h.called('record_mail_quota_hit')).toEqual([])
    expect(r.email.limit).toBeUndefined()
  })

  it('a failed record is only a warning', async () => {
    const h = harness({
      env: { ...VAPID, ...EMAIL }, emails: [mail('n1')], rpcError: 'record_mail_quota_hit',
      resend: () => ({ status: 429, body: DAILY }),
    })
    const r = await runSender(h.deps, false)
    expect(h.warnings.some(w => w.startsWith('record_mail_quota_hit:'))).toBe(true)
    expect(r.email.status).toBe('sent')
  })
})

describe('the Network clients’ e-mails (sql/142)', () => {
  it('subject and a link to the Network only; marked done; a database before 142 changes nothing else', async () => {
    const h = harness({ env: { ...EMAIL, ...VAPID } })
    const rpc = h.deps.rpc
    h.deps.rpc = async (fn, args) => fn === 'pending_client_emails'
      ? { data: [{ id: 'c1', email: 'tess@fake.test', kind: 'message', ref: 'TF-DE-261127-001', clinic: 'Dentiks' }], error: null }
      : rpc(fn, args)
    const bodies: string[] = []
    const fetch = h.deps.fetch
    h.deps.fetch = async (url, init) => { bodies.push(init.body); return fetch(url, init) }
    const r = await runSender(h.deps, false)
    expect(r.clients).toEqual({ sent: 1 })
    expect(h.mailed).toContainEqual({ to: 'tess@fake.test', subject: 'New message on TF-DE-261127-001 from Dentiks' })
    const sent = JSON.parse(bodies.find(b => b.includes('tess@fake.test'))!) as { text: string }
    expect(sent.text).toBe('New message on TF-DE-261127-001 from Dentiks\n\nOpen Wivo Network: https://app.wivodent.com/network\n')
    expect(h.called('mark_client_notifications_emailed')[0].args).toEqual({ p_ids: ['c1'] })

    const old = harness({ env: { ...EMAIL, ...VAPID }, rpcError: 'pending_client_emails' })
    const r2 = await runSender(old.deps, false)
    expect(r2.ok).toBe(true)
    expect(r2.clients.error).toMatch(/broke/)
  })

  it('in the client’s language when the clinic knows it (sql/154, Network 006)', async () => {
    const h = harness({ env: { ...EMAIL, ...VAPID } })
    const rpc = h.deps.rpc
    h.deps.rpc = async (fn, args) => fn === 'pending_client_emails'
      ? { data: [{ id: 'c2', email: 'anna@fake.test', kind: 'sent', ref: 'TF-DE-261127-002', clinic: 'Dentiks', language: 'lv' }], error: null }
      : rpc(fn, args)
    const bodies: string[] = []
    const fetch = h.deps.fetch
    h.deps.fetch = async (url, init) => { bodies.push(init.body); return fetch(url, init) }
    await runSender(h.deps, false)
    expect(h.mailed).toContainEqual({ to: 'anna@fake.test', subject: 'Jūsu pasūtījums TF-DE-261127-002 ir ceļā' })
    const sent = JSON.parse(bodies.find(b => b.includes('anna@fake.test'))!) as { text: string }
    expect(sent.text).toBe('Jūsu pasūtījums TF-DE-261127-002 ir ceļā\n\nAtvērt Wivo Network: https://app.wivodent.com/network\n')
  })

  it('every kind has its subject; the order is "on its way" once sent', async () => {
    const { clientSubject } = await import('./notifySender')
    const n = (kind: string) => clientSubject({ kind: kind as never, ref: 'TF-DE-261127-001', clinic: 'Dentiks' })
    expect(n('sent')).toBe('Your order TF-DE-261127-001 is on its way')
    expect(n('accepted')).toBe('Dentiks accepted TF-DE-261127-001')
    expect(n('connected')).toBe('Dentiks confirmed your connection')
    for (const k of ['message', 'accepted', 'rejected', 'ready', 'sent', 'connected', 'declined', 'received_reminder', 'problem_resolved', 'cancelled', 'reinstated']) expect(n(k)).toBeTruthy()
    expect(n('cancelled')).toBe('Dentiks cancelled TF-DE-261127-001')
    // sql/145: the reminder and a resolved problem; still only the reference and the clinic.
    expect(n('received_reminder')).toBe('Did your order TF-DE-261127-001 arrive?')
    expect(n('problem_resolved')).toBe('Dentiks resolved the delivery problem on TF-DE-261127-001')
  })

  it('the clinic’s own notices about orders have their subjects and open Orders', async () => {
    const h = harness({ env: { ...EMAIL, ...VAPID }, emails: [{ id: 'n1', email: 'owner@fake.test', job_id: null, job_code: null, kind: 'client_message', language: 'en' }] })
    await runSender(h.deps, false)
    expect(h.mailed[0].subject).toBe('A client wrote on an order')
  })
})

describe('the push keys made inside the project (sql/171)', () => {
  it('the Vault\'s pair wins over the function secrets: the apps subscribe with the Vault\'s public key', async () => {
    const h = harness({ env: VAPID, pending: [phone('n1')], vault: { public: 'vaultpub', private: 'vaultpriv' } })
    await runSender(h.deps, false)
    expect(h.signedWith).toEqual([{ publicKey: 'vaultpub', subject: 'mailto:ops@test.invalid' }])
  })

  it('a project with no function secrets at all pushes with the Vault\'s pair and Wivo\'s contact', async () => {
    const h = harness({ pending: [phone('n1')], vault: { public: 'vaultpub', private: 'vaultpriv' } })
    const r = await runSender(h.deps, false)
    expect(r.pushes).toEqual({ sent: 1, gone: 0 })
    expect(h.signedWith).toEqual([{ publicKey: 'vaultpub', subject: DEFAULT_VAPID_SUBJECT }])
  })

  it('a database without sql/171 (the call fails): the function secrets, as before', async () => {
    const h = harness({ env: VAPID, pending: [phone('n1')], rpcError: 'wivo_push_keys' })
    await runSender(h.deps, false)
    expect(h.signedWith).toEqual([{ publicKey: 'pub', subject: 'mailto:ops@test.invalid' }])
  })
})

describe('a bug report, mailed to Wivo (SECURITY-REVIEW-2026-12 M6)', () => {
  it('the description and the errors are scrubbed again: an older desktop sent them as typed', async () => {
    const h = harness({
      env: { ...EMAIL, BUG_REPORT_TO: 'bugs@test.invalid' },
      bugs: [{
        id: 'b1', org_name: 'Dentiks', app_version: '2.4.2', screen: 'patients', has_screenshot: false, created_at: '2026-12-08T06:30:00Z',
        message: 'The card of mari@example.com, +371 2612 3456, 010190-12345 will not open',
        recent_errors: [{ at: '2026-12-08T06:29:00Z', message: 'duplicate for kati@example.com 49001010000', stack: 'at save (x.ts:1:2)' }],
      }],
    })
    await runSender(h.deps, false)
    const mail = h.texts.find(m => m.to === 'bugs@test.invalid')
    expect(mail?.text).toContain('The card of [email], [number], [personal-code] will not open')
    expect(mail?.text).toContain('duplicate for [email] [personal-code]')
    expect(mail?.text).not.toMatch(/mari@|kati@|2612|010190|49001010000/)
    expect(h.called('mark_bug_reports_emailed')).toHaveLength(1)
  })
})
