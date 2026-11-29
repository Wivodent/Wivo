/**
 * Pieces the payroll tabs share (People, Pay rates, Payouts): a payout row that
 * opens to its lines, its delete button, and the date and month labels.
 */
import { useState } from 'react'
import { Trash2, ChevronDown, ChevronRight } from 'lucide-react'
import { format, parseISO, isValid } from 'date-fns'
import { t, dateLocale } from '@/lib/i18n'
import type { WorkerPayout } from '../../hooks/useWorkerPay'

/** 'august 2026' from a period start, or the raw value if it is not a date. */
export function monthLabel(periodStart: string): string {
  const d = parseISO(periodStart)
  return isValid(d) ? format(d, 'LLLL yyyy', { locale: dateLocale }) : periodStart
}


export function fmtDate(d: string | null): string {
  if (!d) return '—'
  const parsed = parseISO(d)
  return isValid(parsed) ? format(parsed, 'dd.MM.yy') : '—'
}

// ─── Payout delete ────────────────────────────────────────────────────────────
// Two clicks, and a louder warning once the money is marked as paid — undoing a
// Expandable payout row — shows lines (jobs) when expanded
export function PayoutRow({ payout: p, isOwner, periodLabel, onMarkPaid, onUnmarkPaid, onDelete }: {
  payout: WorkerPayout; isOwner: boolean
  /** Set only where the row can be from a month other than the one on screen. */
  periodLabel?: string
  onMarkPaid: () => void; onUnmarkPaid: () => void; onDelete: () => void
}) {
  const [expanded, setExpanded] = useState(false)

  // Only per-tooth lines count — the same qty column also holds hours, jobs and
  // job prices, and summing those together would be a number of nothing.
  const teeth = p.lines.reduce((n, l) => l.kind === 'hammas' ? n + l.qty : n, 0)

  return (
    <div className="rounded-lg border border-ink-faint/20 overflow-hidden">
      <div className="flex items-center gap-2 text-xs px-3 py-2 cursor-pointer hover:bg-bg-sidebar/50 transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        <span className="text-ink-faint">
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
        <div className="flex-1">
          <p className="font-semibold text-ink tabular-nums">
            {Number(p.total).toFixed(2)} €
            {periodLabel && (
              <span className="ml-2 text-[11px] font-medium text-accent">{periodLabel}</span>
            )}
          </p>
          <p className="text-[11px] text-ink-faint">
            {p.lines.length} {t('workers.lineLines', { p })} · {p.status === 'makstud'
              ? t('workers.paid2', { paid_at: fmtDate(p.paid_at) })
              : t('workers.confirmedUnpaid')}
          </p>
        </div>
        {isOwner && (
          <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
            {p.status !== 'makstud' ? (
              <button onClick={onMarkPaid} className="btn-ghost text-xs border border-ink-faint/25">
                {t('workers.markAsPaid')}
              </button>
            ) : (
              <button onClick={onUnmarkPaid}
                className="text-[11px] text-ink-faint hover:text-ink transition-colors"
                title={t('workers.undoMarkingAsPaid')}
              >
                {t('workers.undo')}
              </button>
            )}
            <PayoutDeleteButton paid={p.status === 'makstud'} onDelete={onDelete} />
          </div>
        )}
      </div>

      {expanded && p.lines.length > 0 && (
        <div className="border-t border-ink-faint/10 bg-bg-sidebar/30 px-3 py-2 space-y-1">
          <div className="grid grid-cols-[1fr_50px_60px_70px] gap-1 text-[10px] font-semibold text-ink-faint uppercase mb-1">
            <span>{t('workers.description')}</span>
            <span className="text-right">{t('workers.qty')}</span>
            <span className="text-right">{t('workers.rate2')}</span>
            <span className="text-right">{t('workers.amount')}</span>
          </div>
          {p.lines.map(line => (
            <div key={line.id} className="grid grid-cols-[1fr_50px_60px_70px] gap-1 text-[11px]">
              <span className="text-ink truncate" title={line.description}>{line.description}</span>
              <span className="text-ink-muted text-right tabular-nums">{line.qty}</span>
              <span className="text-ink-muted text-right tabular-nums">{line.rate.toFixed(2)} €</span>
              <span className="text-ink font-medium text-right tabular-nums">{line.amount.toFixed(2)} €</span>
            </div>
          ))}
          <div className="grid grid-cols-[1fr_50px_60px_70px] gap-1 text-[11px] border-t border-ink-faint/15 pt-1 mt-1">
            <span className="font-semibold text-ink">
              {t('workers.total')}
              {teeth > 0 && (
                <span className="ml-1.5 font-normal text-ink-faint tabular-nums">
                  {teeth} {t('workers.toothTeeth', { teeth })}
                </span>
              )}
            </span>
            <span />
            <span />
            <span className="font-bold text-ink text-right tabular-nums">{Number(p.total).toFixed(2)} €</span>
          </div>
        </div>
      )}
    </div>
  )
}

// record of something that left the bank should feel different from undoing a
// draft.
export function PayoutDeleteButton({ paid, onDelete }: { paid: boolean; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false)

  if (!confirm) {
    return (
      <button
        onClick={() => setConfirm(true)}
        className="p-1 rounded text-ink-faint hover:text-red-500 transition-colors"
        title={t('workers.deletePayout')}
      >
        <Trash2 size={11} />
      </button>
    )
  }
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-red-600 font-medium">
        {paid ? t('workers.paidPayoutDelete') : t('workers.delete')}
      </span>
      <button
        onClick={() => { onDelete(); setConfirm(false) }}
        className="text-[10px] bg-red-500 text-white px-1.5 py-0.5 rounded"
      >
        {t('workers.yes')}
      </button>
      <button onClick={() => setConfirm(false)} className="text-[10px] text-ink-faint">{t('workers.no')}</button>
    </div>
  )
}

