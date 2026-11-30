/**
 * Where a bell notification takes you — one answer for the desktop and the
 * phone, so the two cannot send the same notice to different places.
 *
 *   our own job                       → that job
 *   a Network order or a client's     → Orders, that order opened; once the
 *   message on it (sql/138, 142)        order was accepted, the job it became
 *   a request to connect              → Orders, at "Asking to connect"
 *   a security / update notice        → Settings
 *   an automatic invoice to check     → Invoices, that invoice opened (sql/151)
 *   a job shared with us (partners)   → "Shared with us", and only with the
 *                                       partners module; never for anything else
 *   anything else                     → nowhere (the text says it all)
 */
import type { AppNotification } from '../hooks/useNotifications'
import { isSecurityNotice, isUpdateNotice } from '../hooks/useNotifications'

export type NotificationTarget =
  /** `conversation`: open its Conversation tab; `stageId`: and that step's thread (sql/160). */
  | { to: 'job'; jobId: string; conversation?: boolean; stageId?: string }
  | { to: 'order'; orderId: string }
  | { to: 'requests' }
  | { to: 'settings'; group?: 'turvalisus' }
  | { to: 'partner' }
  | { to: 'invoice'; invoiceId: string }
  | null

/** The partnership's own notices: the only ones that may open "Shared with us". */
const PARTNER_KINDS = new Set(['job_shared', 'stage_handover', 'files_added', 'question'])
/** The Network's notices about one order. */
const ORDER_KINDS = new Set(['client_order', 'client_message', 'client_review', 'client_fit', 'delivery_problem', 'client_price'])

/** The team's own talk on a job (sql/160): never a partner's. */
const CONVERSATION_KINDS = new Set(['mention', 'step_message', 'step_handover'])

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function notificationTarget(
  n: Pick<AppNotification, 'kind' | 'job_id' | 'detail'>,
  ctx: { isOwnJob: (jobId: string) => boolean; partnersOn: boolean },
): NotificationTarget {
  if (isSecurityNotice(n)) return { to: 'settings', group: 'turvalisus' }
  if (isUpdateNotice(n)) return { to: 'settings' }
  if (ORDER_KINDS.has(n.kind)) {
    // Accepted already: the job is where the work and its talk now are.
    if (n.job_id && ctx.isOwnJob(n.job_id)) return { to: 'job', jobId: n.job_id }
    const order = n.detail?.order
    return typeof order === 'string' && UUID.test(order) ? { to: 'order', orderId: order } : { to: 'requests' }
  }
  if (n.kind === 'client_request') return { to: 'requests' }
  // sql/151: an automatic invoice to check.
  if (n.kind === 'invoice_ready') {
    const invoice = n.detail?.invoice
    return typeof invoice === 'string' && UUID.test(invoice) ? { to: 'invoice', invoiceId: invoice } : null
  }
  // sql/160: a mention, a step message or a handover opens the job at its conversation (and the step's thread).
  if (CONVERSATION_KINDS.has(n.kind) && n.job_id && ctx.isOwnJob(n.job_id)) {
    const stage = n.detail?.stage
    return { to: 'job', jobId: n.job_id, conversation: true, ...(typeof stage === 'string' && UUID.test(stage) ? { stageId: stage } : {}) }
  }
  if (n.job_id && ctx.isOwnJob(n.job_id)) return { to: 'job', jobId: n.job_id }
  if (PARTNER_KINDS.has(n.kind) && n.job_id && ctx.partnersOn) return { to: 'partner' }
  return null
}
