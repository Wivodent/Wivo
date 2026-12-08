/**
 * "Report a bug" sends what the person was shown, with e-mails, phone numbers
 * and personal codes removed from the description too
 * (docs/SECURITY-REVIEW-2026-12.md, M6).
 */
import { describe, expect, it } from 'vitest'
import { BUG_MESSAGE_MAX, bugReportPayload } from './bugReport'

const base = { screen: 'patients', version: '2.5.0', errors: [], withScreenshot: false }

describe('bugReportPayload', () => {
  it('scrubs the description: e-mail, phone, Estonian and Latvian personal codes', () => {
    const p = bugReportPayload({
      ...base,
      message: '  The card of mari@example.com (+371 2612 3456, 49001010000, 010190-12345) will not open  ',
    })
    expect(p.p_message).toBe('The card of [email] ([number], [personal-code], [personal-code]) will not open')
    expect(p.p_message).not.toMatch(/mari|2612|49001010000|010190/)
  })

  it('the arguments of submit_bug_report, nothing else; the organisation comes from the session', () => {
    const p = bugReportPayload({ ...base, message: 'Save fails', withScreenshot: true })
    expect(p).toEqual({ p_message: 'Save fails', p_screen: 'patients', p_app_version: '2.5.0', p_recent_errors: [], p_with_screenshot: true })
    expect(bugReportPayload({ ...base, version: null, message: 'x' }).p_app_version).toBe('')
  })

  it('the recent errors are scrubbed again, their times kept', () => {
    const p = bugReportPayload({
      ...base, message: 'x',
      errors: [{ at: '2026-12-08T06:30:00.000Z', message: 'duplicate for kati@example.com', stack: 'at save (x.ts:12:3) 37605030299' }],
    })
    expect(p.p_recent_errors).toEqual([{ at: '2026-12-08T06:30:00.000Z', message: 'duplicate for [email]', stack: 'at save (x.ts:12:3) [personal-code]' }])
  })

  it('capped as the database caps it', () => {
    expect(bugReportPayload({ ...base, message: 'a'.repeat(BUG_MESSAGE_MAX + 50) }).p_message).toHaveLength(BUG_MESSAGE_MAX)
  })
})
