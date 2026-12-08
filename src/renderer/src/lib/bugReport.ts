/**
 * What "Report a bug" sends (docs/SECURITY-REVIEW-2026-12.md, M6): made once,
 * shown to the person as it is, and sent as it was shown. Nothing is added
 * after the review step, so what they checked is what leaves the app.
 *
 * The description is scrubbed like the recent errors (shared/privacy/scrub):
 * e-mail addresses, phone-like numbers and Estonian / Latvian personal codes
 * are replaced. A name cannot be recognised, so the dialog asks for none and
 * the review shows the text for the person to check. The organisation is not
 * in the payload: the database adds it from the session (sql/079).
 */
import { scrubPersonalData } from '@shared/privacy/scrub'
import type { LoggedError } from './errorLog'

/** sql/079 keeps at most this much of the description. */
export const BUG_MESSAGE_MAX = 5000

/** The arguments of `submit_bug_report` (sql/079), exactly. */
export interface BugReportPayload {
  p_message: string
  p_screen: string
  p_app_version: string
  p_recent_errors: LoggedError[]
  p_with_screenshot: boolean
}

export function bugReportPayload(o: {
  message: string
  screen: string
  version: string | null
  errors: readonly LoggedError[]
  withScreenshot: boolean
}): BugReportPayload {
  return {
    p_message: scrubPersonalData(o.message.trim()).slice(0, BUG_MESSAGE_MAX),
    p_screen: o.screen.slice(0, 80),
    p_app_version: (o.version ?? '').slice(0, 40),
    // Scrubbed when they were logged (lib/errorLog); again here, so the
    // payload does not depend on how it was filled.
    p_recent_errors: o.errors.map(e => ({
      at: e.at,
      message: scrubPersonalData(e.message),
      ...(e.stack ? { stack: scrubPersonalData(e.stack) } : {}),
    })),
    p_with_screenshot: o.withScreenshot,
  }
}
