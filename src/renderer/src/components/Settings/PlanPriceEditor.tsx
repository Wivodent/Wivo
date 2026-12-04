/**
 * Settings -> Patient price list: what the service editor (ServiceEditor.tsx)
 * and the plan builder share: the labels of a price's unit and of a mouth-map
 * mark, the patient's words per language for a material or a framework, and
 * the clinic's treatment plan defaults (docs/PLAN-TREATMENT-PLAN.md 5.6).
 *
 * None of it reaches the website: the public catalogue copies nothing from
 * `raviplaan` (shared/portal/publicQuote.test.ts).
 */
import { useState } from 'react'
import { PLAN_LANGS, type PlanMark, type PlanNames, type PlanUnitKind } from '@shared/portal/publicService'
import { NETWORK_LANGUAGES } from '@shared/i18n'
import type { PlanSettingKey } from '@shared/plan'
import { useSettings, usePlanSettings } from '../../stores/useSettings'
import { t } from '@/lib/i18n'

export const UNIT_KIND_LABEL = (k: PlanUnitKind): string => ({
  tooth: t('planPrice.unitTooth'), bridge: t('planPrice.unitBridge'), arch: t('planPrice.unitArch'),
  mouth: t('planPrice.unitMouth'), item: t('planPrice.unitItem'), implant: t('planPrice.unitImplant'),
})[k]

export const MARK_LABEL = (m: PlanMark): string => ({
  restoration: t('planPrice.markRestoration'), extraction: t('planPrice.markExtraction'), implant: t('planPrice.markImplant'),
  surface: t('planPrice.markSurface'), none: t('planPrice.markNone'),
})[m]

const langLabel = (l: string): string => NETWORK_LANGUAGES.find(x => x.key === l)?.label ?? l.toUpperCase()

const num = (v: string): number => {
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** The patient's words in en, et, ru and lv; empty: the clinic's own name. */
export function NamesFields({ names, onChange, placeholder, compact }: {
  names: PlanNames | undefined
  onChange: (n: PlanNames | undefined) => void
  placeholder: string
  compact?: boolean
}) {
  const set = (l: (typeof PLAN_LANGS)[number], v: string) => {
    const next = { ...(names ?? {}), [l]: v.trim() ? v : undefined }
    const kept = Object.fromEntries(Object.entries(next).filter(([, x]) => x)) as PlanNames
    onChange(Object.keys(kept).length ? kept : undefined)
  }
  return (
    <div className={`grid gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 mt-2'}`}>
      {PLAN_LANGS.map(l => (
        <div key={l}>
          {!compact && <label className="label">{t('planPrice.patientWordsIn', { language: langLabel(l) })}</label>}
          <input className="input text-sm" value={names?.[l] ?? ''} placeholder={compact ? `${l.toUpperCase()} · ${placeholder}` : placeholder}
            aria-label={t('planPrice.patientWordsIn', { language: langLabel(l) })}
            onChange={e => set(l, e.target.value)} />
        </div>
      ))}
    </div>
  )
}

/**
 * The clinic's treatment plan defaults (5.6), owner-set like the rest of the
 * price list: the package discount a new option starts from and the most a
 * doctor may enter, the longest visit the split makes, whether every scan of
 * an option shares one visit, the deposit, how many days presented prices
 * hold, and the clinic's own interest-free instalments (months; empty: off,
 * and the patient sees no monthly amount, 4.7). Arithmetic only.
 *
 * A booked plan visit's calendar type is each visit's own (the service
 * editor's visits table, `tyyp`). The older type-per-kind setting
 * (`planVisitTypes`) has no screen any more; it stays stored for the visits of
 * lists saved before, which have a kind and no type.
 */
export function PlanDefaults() {
  const { setPlanSetting } = useSettings()
  const s = usePlanSettings()
  const [months, setMonths] = useState(s.planInstalments ? String(s.planInstalments) : '')
  const field = (key: Extract<PlanSettingKey, 'planDiscountPct' | 'planDiscountMaxPct' | 'planMaxVisitMin' | 'planDeposit' | 'planValidDays' | 'planPayAllDiscountPct' | 'planIdlePinMin' | 'planLabBufferDays'>, label: string, max: number) => (
    <div className="w-36">
      <label className="label">{label}</label>
      <input type="number" min={0} max={max} className="input text-sm" value={s[key]}
        onChange={e => { const n = num(e.target.value); setPlanSetting(key, Math.min(n, max)) }} />
    </div>
  )
  return (
    <details className="mb-3 max-w-2xl rounded-xl border border-ink-faint/20 px-3 py-2" data-plan-defaults>
      <summary className="cursor-pointer text-xs font-semibold text-ink-soft">{t('planPrice.defaultsHeading')}</summary>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        {field('planDiscountPct', t('planPrice.defaultDiscount'), 100)}
        {field('planDiscountMaxPct', t('planPrice.maxDiscount'), 100)}
        {field('planMaxVisitMin', t('planPrice.longestVisit'), 600)}
        {field('planDeposit', t('planPrice.deposit'), 1_000_000)}
        {field('planValidDays', t('planPrice.validDays'), 365)}
        {field('planPayAllDiscountPct', t('planPrice.payAllPct'), 100)}
        {/* The clinic's own interest-free instalments (4.7): empty is off; the patient's view then shows no monthly amount. */}
        <div className="w-44">
          <label className="label">{t('planPrice.instalments')}</label>
          <input type="number" min={2} max={60} className="input text-sm" value={months} placeholder={t('planPrice.instalmentsOff')}
            onChange={e => {
              // What is typed stays in the field ("1" on the way to "12"); below 2 months is off.
              setMonths(e.target.value)
              const n = Math.round(num(e.target.value))
              setPlanSetting('planInstalments', e.target.value.trim() === '' || n < 2 ? null : Math.min(n, 60))
            }} />
        </div>
        <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
          <input type="checkbox" checked={s.planScanTogether} onChange={e => setPlanSetting('planScanTogether', e.target.checked)} />
          {t('planPrice.scansTogether')}
        </label>
        {/* T5: a job made from a plan is due this many working days before the first visit that waits for the lab. */}
        {field('planLabBufferDays', t('planPrice.labBufferDays'), 30)}
      </div>
      {/* T9: accepting needs only the patient's agreement; a code only if the clinic wants one; a PIN after a pause. */}
      <div className="mt-3 flex flex-wrap items-end gap-3" data-plan-accept-settings>
        {field('planIdlePinMin', t('planPrice.idlePinMin'), 120)}
        <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
          <input type="checkbox" checked={s.planAcceptCode} onChange={e => setPlanSetting('planAcceptCode', e.target.checked)} />
          {t('planPrice.acceptCode')}
        </label>
      </div>
      <p className="mt-1 text-[11px] text-ink-faint">{t('planPrice.acceptHelp')}</p>
      {/* Q44, change 3: the service editor flags a missing name only in these and the clinic's own language. */}
      <fieldset className="mt-3" data-plan-patient-langs>
        <legend className="label">{t('planPrice.patientLangs')}</legend>
        <div className="flex flex-wrap gap-3">
          {PLAN_LANGS.map(l => (
            <label key={l} className="flex items-center gap-1.5 text-xs text-ink-soft">
              <input type="checkbox" checked={s.planPatientLangs.includes(l)}
                onChange={e => setPlanSetting('planPatientLangs', e.target.checked
                  ? PLAN_LANGS.filter(x => x === l || s.planPatientLangs.includes(x))
                  : s.planPatientLangs.filter(x => x !== l))} />
              {langLabel(l)}
            </label>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-ink-faint">{t('planPrice.patientLangsHelp')}</p>
      </fieldset>
      <p className="mt-1 text-[11px] text-ink-faint">{t('planPrice.defaultsHelp')}</p>
    </details>
  )
}
