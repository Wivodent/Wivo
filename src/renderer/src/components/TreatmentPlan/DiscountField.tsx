/**
 * The package discount of one option (test finding T1, sql/199): the field,
 * "max 10 %" next to it, and for the owner or an admin who goes above the
 * clinic's maximum a short reason, kept in the audit log. Everyone else stays
 * within the maximum (the database refuses more).
 */
import { discountNeedsReason, discountPctFor } from '@shared/plan'
import { t } from '@/lib/i18n'

export interface DiscountFieldProps {
  pct: number | null
  reason: string | null | undefined
  /** The clinic's "Most a doctor may give", %. */
  max: number
  /** The owner or an admin, not in front of the patient. */
  mayGoOver: boolean
  disabled?: boolean
  onChange: (pct: number | null, reason: string | null) => void
}

export function DiscountField(p: DiscountFieldProps) {
  const over = (p.pct ?? 0) > p.max
  const missing = discountNeedsReason(p.pct, p.reason, { planDiscountMaxPct: p.max })
  return (
    <span className="flex flex-col gap-1" data-plan-discount>
      <label className="flex items-center gap-2 text-ink-soft">
        {t('plan.packageDiscount')}
        <input type="number" min={0} max={p.mayGoOver ? 100 : p.max} step="0.5" disabled={p.disabled} className="input w-20 py-1 text-sm"
          value={p.pct ?? ''} aria-label={t('plan.packageDiscountPct')} aria-describedby="plan-discount-max"
          onChange={e => {
            const v = e.target.value === '' ? null : discountPctFor(Number(e.target.value), { planDiscountMaxPct: p.max }, p.mayGoOver)
            p.onChange(v || null, v && v > p.max ? (p.reason ?? null) : null)
          }} />
        %
        <span id="plan-discount-max" className={`text-xs ${over ? 'font-semibold text-amber-800 dark:text-amber-200' : 'text-ink-muted'}`} data-plan-discount-max>
          {t('plan.discountMaxShort', { n: p.max })}
        </span>
      </label>
      {over && p.mayGoOver && (
        <label className="flex flex-col gap-0.5 text-xs text-ink-soft" data-plan-discount-reason>
          {t('plan.discountReason')}
          <input className={`input py-1 text-sm ${missing ? 'border-amber-500' : ''}`} maxLength={200} disabled={p.disabled}
            value={p.reason ?? ''} placeholder={t('plan.discountReasonPlaceholder')} aria-invalid={missing}
            onChange={e => p.onChange(p.pct, e.target.value || null)} />
          <span className="text-ink-muted">{t('plan.discountReasonHelp', { n: p.max })}</span>
        </label>
      )}
    </span>
  )
}
