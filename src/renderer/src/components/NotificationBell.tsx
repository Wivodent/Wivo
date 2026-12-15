/**
 * The bell in the top bar. Says what happened and to which job (by code) —
 * the same and only facts the e-mail carries.
 */
import { useEffect, useRef, useState } from 'react'
import { Floating } from './ui/Layer'
import { problemReasonText } from '../lib/delivery'
import { isAutoReason } from '@shared/billing/autoInvoice'
import { autoReasonText } from './Invoices/AutoInvoiceNote'
import { takeOpenNotificationsRequest, onOpenNotificationsRequest } from '../lib/openNotifications'
import { formatDistanceToNow } from 'date-fns'
import { Bell } from 'lucide-react'
import { useNotifications, type AppNotification } from '../hooks/useNotifications'
import { usePipeline } from '../context/PipelineContext'
import { t, dateLocale } from '@/lib/i18n'

/**
 * The stages a stage_assigned notification names (sql/126): `stages` when the
 * person was put on several at once, else the one `stage`.
 */
export function assignedStages(detail: Record<string, unknown>): string[] {
  const list = Array.isArray(detail.stages) ? detail.stages.filter((s): s is string => typeof s === 'string' && s !== '') : []
  if (list.length > 0) return list
  return typeof detail.stage === 'string' && detail.stage !== '' ? [detail.stage] : []
}

export const text = (n: AppNotification, stageLabel: (key: string) => string): string => {
  const code = n.job_code ?? '—'
  if (n.kind === 'mfa_removed') {
    return n.detail.signed_out ? t('notifications.mfaRemovedLast') : t('notifications.mfaRemoved', { name: String(n.detail.name ?? '') })
  }
  if (n.kind === 'mfa_reset') {
    return t('notifications.mfaReset', { by: String(n.detail.by ?? ''), reason: String(n.detail.reason ?? '') })
  }
  if (n.kind === 'stage_reached') {
    const stage = stageLabel(String(n.detail.to ?? ''))
    return n.detail.revision ? t('notifications.remakeReachedStage', { code, stage }) : t('notifications.reachedStage', { code, stage })
  }
  // sql/160: an @mention, a message on a step, a handover to my step.
  if (n.kind === 'mention') {
    return n.detail.stage_key ? t('notifications.mentionOnStep', { code, stage: stageLabel(String(n.detail.stage_key)) }) : t('notifications.mention', { code })
  }
  // sql/190: a step past its due date (its people and the owner, once).
  if (n.kind === 'step_overdue') return t('notifications.stepOverdue', { code, stage: stageLabel(String(n.detail.stage_key ?? '')) })
  // sql/200: "New job from plan: Anna Aavik, Crown, due 25 Mar".
  if (n.kind === 'plan_job') {
    const due = typeof n.detail.due === 'string' ? n.detail.due.slice(0, 10) : ''
    return due
      ? t('notifications.planJob', { patient: String(n.detail.patient ?? ''), work: String(n.detail.work ?? code), due })
      : t('notifications.planJobNoDue', { patient: String(n.detail.patient ?? ''), work: String(n.detail.work ?? code) })
  }
  // sql/213: an open step I may take; a request to take one (the owner); the owner's answer.
  if (n.kind === 'step_free') return t('notifications.stepFree', { code, stage: stageLabel(String(n.detail.stage_key ?? '')) })
  if (n.kind === 'step_take_request') return t('notifications.stepTakeRequest', { code, stage: stageLabel(String(n.detail.stage_key ?? '')) })
  if (n.kind === 'step_take_answer') {
    const stage = stageLabel(String(n.detail.stage_key ?? ''))
    return n.detail.ok ? t('notifications.stepTakeOk', { code, stage }) : t('notifications.stepTakeDeclined', { code, stage })
  }
  if (n.kind === 'step_message') return t('notifications.stepMessage', { code, stage: stageLabel(String(n.detail.stage_key ?? '')) })
  if (n.kind === 'step_handover') {
    return t('notifications.stepHandover', { code, from: stageLabel(String(n.detail.from_key ?? '')), to: stageLabel(String(n.detail.to_key ?? '')) })
  }
  // sql/123: the job moved (for someone else on it who asked); put on one of its stages.
  if (n.kind === 'stage_progress') return t('notifications.stageProgress', { code, stage: stageLabel(String(n.detail.to ?? '')) })
  if (n.kind === 'stage_assigned') {
    const stages = assignedStages(n.detail).map(stageLabel)
    if (stages.length > 1) {
      const list = stages.join(', ')
      return n.detail.new ? t('notifications.newJobOnStages', { code, stages: list }) : t('notifications.putOnStages', { code, stages: list })
    }
    const stage = stages[0] ?? ''
    return n.detail.new ? t('notifications.newJobOnStage', { code, stage }) : t('notifications.putOnStage', { code, stage })
  }
  // sql/138: an order or a request to connect from outside (Wivo Network). Nothing about the patient.
  if (n.kind === 'client_order') return t('notifications.clientOrder')
  if (n.kind === 'client_request') return t('notifications.clientRequest')
  // sql/142: a client wrote on an order, or answered a review (sql/143).
  if (n.kind === 'client_message') return t('notifications.clientMessage', { ref: String(n.detail.ref ?? '') })
  // sql/144: a job needs adjustment; a client said how the sent work fitted.
  if (n.kind === 'job_adjust') return t('notifications.jobAdjust', { code })
  // sql/145: a delivery problem (on an order, or our own job); resolved; "Did your order arrive?".
  if (n.kind === 'delivery_problem') {
    const reason = problemReasonText(String(n.detail.reason ?? ''))
    return n.detail.ref ? t('notifications.deliveryProblemOrder', { ref: String(n.detail.ref), reason }) : t('notifications.deliveryProblem', { code, reason })
  }
  if (n.kind === 'problem_resolved') return t('notifications.problemResolved', { code })
  if (n.kind === 'received_reminder') return t('notifications.receivedReminder', { code })
  if (n.kind === 'client_fit') {
    return n.detail.decision === 'fitted'
      ? t('notifications.clientFitted', { ref: String(n.detail.ref ?? '') })
      : t('notifications.clientAdjust', { ref: String(n.detail.ref ?? '') })
  }
  if (n.kind === 'client_review') {
    return n.detail.decision === 'approved'
      ? t('notifications.clientApproved', { ref: String(n.detail.ref ?? '') })
      : t('notifications.clientChanges', { ref: String(n.detail.ref ?? '') })
  }
  // sql/130: made the one who makes an option of the job ("Metal bar").
  if (n.kind === 'option_assigned') {
    const options = Array.isArray(n.detail.options) ? n.detail.options.filter((o): o is string => typeof o === 'string').join(', ') : ''
    return t('notifications.optionAssigned', { code, options })
  }
  if (n.kind === 'assigned') {
    return n.detail.role === 'designer' ? t('notifications.assignedDesigner', { code }) : t('notifications.assignedTechnician', { code })
  }
  if (n.kind === 'job_shared') return t('notifications.jobShared', { code, from: String(n.detail.from_org ?? '') })
  if (n.kind === 'stage_handover') return t('notifications.handedOver', { code })
  if (n.kind === 'files_added') return t('notifications.filesAdded', { code })
  // This clinic's Wivo updates (sql/119), for approvers.
  if (n.kind === 'update_installed') return t('notifications.updateInstalled', { version: String(n.detail.to ?? '') })
  if (n.kind === 'update_failed') return t('notifications.updateFailed', { version: String(n.detail.to ?? '') })
  if (n.kind === 'update_stale') return t('notifications.updateStale')
  // sql/125: Resend's limit, for owners.
  // sql/151: an automatic invoice waits to be checked (why it is a draft), or could not be made.
  if (n.kind === 'invoice_ready') {
    if (n.detail.failed) return t('notifications.autoInvoiceFailed')
    const reasons = (Array.isArray(n.detail.reasons) ? n.detail.reasons : []).filter(isAutoReason)
    const client = String(n.detail.client ?? '')
    return reasons.length ? t('notifications.invoiceReadyWhy', { client, why: reasons.map(autoReasonText).join('; ') }) : t('notifications.invoiceReady', { client })
  }
  // sql/153: a client's answer to the clinic's price for an order.
  if (n.kind === 'client_price') {
    const ref = String(n.detail.ref ?? '')
    const price = n.detail.price != null ? `${n.detail.price} €` : ''
    return n.detail.decision === 'approved' ? t('notifications.clientPriceApproved', { ref, price }) : t('notifications.clientPriceDeclined', { ref, price })
  }
  if (n.kind === 'mail_quota') return n.detail.limit === 'monthly' ? t('notifications.mailQuotaMonthly') : t('notifications.mailQuotaDaily')
  return t('notifications.question', { code })
}

/**
 * The bell takes the colours of the bar it sits on: the desktop top bar is
 * the nav bar (light in Contrast, dark text), the phone header is the chrome
 * bar (navy in Contrast, white text). White chrome text on the light nav bar
 * was the invisible bell (Contrast, test copy 2026-12-01).
 */
export const BELL_TONE = {
  nav: 'text-nav hover:text-nav border border-nav/20',
  // The desktop top bar since the 2026 look: straight on the page.
  page: 'text-page-ink hover:bg-page-ink/[0.08] h-11 w-11 justify-center rounded-full',
  chrome: 'text-chrome-text hover:text-chrome-text border border-chrome-faint/40',
} as const

export function NotificationBell({ onOpen, tone }: {
  onOpen: (n: AppNotification) => void
  /** The bar it sits on: TopBar (page), the phone header (chrome); nav: a bar of the nav colour. */
  tone: keyof typeof BELL_TONE
}) {
  const { items, unread, markRead } = useNotifications()
  const { stageMap } = usePipeline()
  const stageLabel = (key: string): string => stageMap[key]?.label ?? key
  const [open, setOpen] = useState(false)
  const bell = useRef<HTMLButtonElement>(null)
  // A tapped push opens this list (sw.js, lib/openNotifications).
  useEffect(() => {
    if (takeOpenNotificationsRequest()) setOpen(true)
    return onOpenNotificationsRequest(() => setOpen(true))
  }, [])

  return (
    <div className="relative">
      <button ref={bell} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog" data-notification-bell
        aria-label={unread > 0 ? t('notifications.withUnread', { n: unread }) : t('notifications.notifications')}
        title={unread > 0 ? t('notifications.withUnread', { n: unread }) : t('notifications.notifications')}
        className={`relative btn-ghost hover:bg-transparent px-2 ${BELL_TONE[tone]}`}>
        <Bell size={tone === 'page' ? 19 : 14} />
        {/* On the desktop top bar a red dot (Overview v2, 13; the count is in its name);
            in the phone's header the count. */}
        {unread > 0 && tone === 'page' && (
          <span className="absolute top-2.5 right-2.5 h-2.5 w-2.5 rounded-full bg-late ring-2 ring-bg" aria-hidden="true" data-bell-dot />
        )}
        {unread > 0 && tone !== 'page' && (
          <span className="absolute count-badge text-[10px] min-w-[16px] h-[16px] px-1 -top-1 -right-1">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {/* At the body's level (ui/Layer): no card or glass surface can cover it. */}
      <Floating anchor={bell} open={open} onClose={() => setOpen(false)} placement="bottom-end" data="notifications"
        role="dialog" label={t('notifications.notifications')}
        className="w-80 max-w-[calc(100vw-1rem)] rounded-xl bg-bg-card shadow-panel border border-ink-faint/20 p-2">
          <div className="flex items-center px-2 py-1">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('notifications.notifications')}</span>
            {unread > 0 && (
              <button type="button" onClick={() => markRead.mutate(undefined)} className="ml-auto text-xs text-accent hover:underline">
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-ink-muted">{t('notifications.none')}</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {items.map(n => (
                <li key={n.id}>
                  <button type="button"
                    onClick={() => { if (!n.read_at) markRead.mutate([n.id]); setOpen(false); onOpen(n) }}
                    className={`w-full text-left rounded-lg px-2 py-2 text-sm hover:bg-bg-sidebar ${n.read_at ? 'text-ink-muted' : 'text-ink font-medium'}`}>
                    {text(n, stageLabel)}
                    <span className="block text-[11px] font-normal text-ink-muted">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: dateLocale })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Floating>
    </div>
  )
}
