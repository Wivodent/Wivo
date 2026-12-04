/**
 * Settings -> Patient price list: a service's part in treatment plans
 * (docs/PLAN-TREATMENT-PLAN.md 5.1). The clinic's own entries, never Wivo's:
 * whether the builder offers it, what one unit of its price is, how the map
 * marks it, Add Job's kind and the work type its job gets, the patient's words
 * in each language, and its materials with their price per unit and who makes
 * them (in-house, or a partner with its lab days and extra days).
 *
 * None of it reaches the website: the public catalogue copies nothing from
 * `raviplaan` (shared/portal/publicQuote.test.ts).
 */
import { useState } from 'react'
import { AlertTriangle, ClipboardList, Plus, Trash2 } from 'lucide-react'
import {
  PLAN_LANGS, PLAN_MARKS, PLAN_STEP_KINDS, PLAN_UNIT_KINDS,
  type PlanMark, type PlanStepKind, type PlanMaterial, type PlanNames, type PlanUnitKind, type PublicService, type PublicServicePlan,
} from '@shared/portal/publicService'
import { RESTORATIONS, restorationLabel, type Restoration } from '@shared/case'
import { NETWORK_LANGUAGES } from '@shared/i18n'
import { outsidePublishedRange, type PlanSettingKey } from '@shared/plan'
import { useSettings, usePlanSettings, useWorkTypes } from '../../stores/useSettings'
import { usePartnerOrgs } from '../../hooks/usePartners'
import { t } from '@/lib/i18n'

export const UNIT_KIND_LABEL = (k: PlanUnitKind): string => ({
  tooth: t('planPrice.unitTooth'), bridge: t('planPrice.unitBridge'), arch: t('planPrice.unitArch'),
  mouth: t('planPrice.unitMouth'), item: t('planPrice.unitItem'), implant: t('planPrice.unitImplant'),
})[k]

export const MARK_LABEL = (m: PlanMark): string => ({
  restoration: t('planPrice.markRestoration'), extraction: t('planPrice.markExtraction'), implant: t('planPrice.markImplant'),
  surface: t('planPrice.markSurface'), none: t('planPrice.markNone'),
})[m]

export const STEP_KIND_LABEL = (k: PlanStepKind): string => ({
  treatment: t('plan.stepTreatment'), surgery: t('plan.stepSurgery'), scan: t('plan.stepScan'),
  fit: t('plan.stepFit'), check: t('plan.stepCheck'), other: t('plan.stepOther'),
})[k]

const langLabel = (l: string): string => NETWORK_LANGUAGES.find(x => x.key === l)?.label ?? l.toUpperCase()

const num = (v: string): number => {
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

export function PlanPriceEditor({ teenus, onPatch }: {
  teenus: PublicService
  onPatch: (patch: Partial<PublicService>) => void
}) {
  const plan = teenus.raviplaan
  const { types } = useWorkTypes()
  const { data: partners = [] } = usePartnerOrgs()
  const [names, setNames] = useState(false)

  if (!plan) {
    return (
      <div className="border-t border-ink-faint/15 pt-3">
        <p className="text-xs text-ink-muted">{t('planPrice.notInPlans')}</p>
        <button type="button" data-plan-offer
          onClick={() => onPatch({ raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', materjalid: [] } })}
          className="btn-ghost text-xs border border-ink-faint/30 mt-2 flex items-center gap-1.5">
          <ClipboardList size={12} /> {t('planPrice.offerInPlans')}
        </button>
      </div>
    )
  }

  const patch = (p: Partial<PublicServicePlan>) => onPatch({ raviplaan: { ...plan, ...p } })
  const patchMaterial = (i: number, p: Partial<PlanMaterial>) =>
    patch({ materjalid: plan.materjalid.map((m, n) => (n === i ? { ...m, ...p } : m)) })
  // A key that stays: plan items keep it, so renaming the material orphans nothing.
  const addMaterial = () => {
    const taken = new Set(plan.materjalid.map(m => m.key))
    let key = `m${plan.materjalid.length + 1}`
    for (let i = 2; taken.has(key); i++) key = `m${plan.materjalid.length + i}`
    patch({ materjalid: [...plan.materjalid, { key, nimi: '', hind: 0, teeb: 'in_house', laboriPaevad: 0, lisaPaevad: 0, toon: false }] })
  }
  const outside = outsidePublishedRange(teenus)
  const activePartners = partners.filter(p => p.status === 'active')

  return (
    <div className="border-t border-ink-faint/15 pt-3 space-y-3" data-plan-part>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink-soft flex items-center gap-1.5">
          <ClipboardList size={12} className="text-accent" /> {t('planPrice.heading')}
        </p>
        <button type="button" onClick={() => onPatch({ raviplaan: undefined })} className="text-[10px] text-ink-faint hover:text-red-500">
          {t('planPrice.removeFromPlans')}
        </button>
      </div>
      <p className="text-[11px] text-ink-faint leading-relaxed">{t('planPrice.neverPublic')}</p>

      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <input type="checkbox" checked={plan.pakutav} onChange={e => patch({ pakutav: e.target.checked })} />
        {t('planPrice.offered')}
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="label">{t('planPrice.unit')}</label>
          <select className="input text-sm" value={plan.kind} onChange={e => patch({ kind: e.target.value as PlanUnitKind })}>
            {PLAN_UNIT_KINDS.map(k => <option key={k} value={k}>{UNIT_KIND_LABEL(k)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t('planPrice.mark')}</label>
          <select className="input text-sm" value={plan.marks} onChange={e => patch({ marks: e.target.value as PlanMark })}>
            {PLAN_MARKS.map(m => <option key={m} value={m}>{MARK_LABEL(m)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t('planPrice.restoration')}</label>
          <select className="input text-sm" value={plan.restoration ?? ''} onChange={e => patch({ restoration: e.target.value || undefined })}>
            <option value="">{t('planPrice.noLabWork')}</option>
            {RESTORATIONS.map(r => <option key={r} value={r}>{restorationLabel(r as Restoration)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t('planPrice.workType')}</label>
          <select className="input text-sm" value={plan.workType ?? ''} onChange={e => patch({ workType: e.target.value || undefined })}>
            <option value="">{t('planPrice.noWorkType')}</option>
            {types.map(w => <option key={w.nimi} value={w.nimi}>{w.nimi}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t('planPrice.pricePerUnit')}</label>
          <input type="number" min={0} step="0.01" className="input text-sm" value={plan.hind ?? ''}
            onChange={e => patch({ hind: e.target.value === '' ? undefined : num(e.target.value) })} />
          <p className="text-[11px] text-ink-faint mt-1">{t('planPrice.pricePerUnitHelp')}</p>
        </div>
      </div>

      <div>
        <button type="button" onClick={() => setNames(v => !v)} className="text-xs font-semibold text-accent">
          {names ? t('planPrice.hideNames') : t('planPrice.showNames')}
        </button>
        {names && <NamesFields names={plan.nimed} onChange={nimed => patch({ nimed })} placeholder={teenus.nimi} />}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-ink-soft">{t('planPrice.materials')}</p>
        {plan.materjalid.length === 0 && <p className="text-[11px] text-ink-faint">{t('planPrice.noMaterials')}</p>}
        {plan.materjalid.map((m, i) => (
          <div key={m.key} className={`rounded-lg border border-ink-faint/20 p-2.5 space-y-2 ${m.arhiivis ? 'opacity-60' : ''}`} data-plan-material>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
              <input className="input text-sm" value={m.nimi} placeholder={t('planPrice.materialName')} aria-label={t('planPrice.materialName')}
                onChange={e => patchMaterial(i, { nimi: e.target.value })} />
              <input type="number" min={0} step="0.01" className="input text-sm" value={m.hind} aria-label={t('planPrice.materialPrice')} title={t('planPrice.materialPrice')}
                onChange={e => patchMaterial(i, { hind: num(e.target.value) })} />
              <select className="input text-sm" value={m.teeb} aria-label={t('planPrice.madeBy')}
                onChange={e => patchMaterial(i, { teeb: e.target.value as PlanMaterial['teeb'], ...(e.target.value === 'in_house' ? { partnerOrg: undefined } : {}) })}>
                <option value="in_house">{t('plan.inHouse')}</option>
                <option value="partner">{t('planPrice.partner')}</option>
              </select>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {m.teeb === 'partner' && (
                <div className="min-w-[10rem] flex-1">
                  <label className="label">{t('planPrice.partner')}</label>
                  <select className="input text-sm" value={m.partnerOrg ?? ''} onChange={e => patchMaterial(i, { partnerOrg: e.target.value || undefined })}>
                    <option value="">{t('planPrice.choosePartner')}</option>
                    {activePartners.map(p => <option key={p.org_id} value={p.org_id}>{p.name}</option>)}
                    {m.partnerOrg && !activePartners.some(p => p.org_id === m.partnerOrg) && <option value={m.partnerOrg}>{t('plan.partnerNotConnected')}</option>}
                  </select>
                </div>
              )}
              <div className="w-24">
                <label className="label">{t('planPrice.labDays')}</label>
                <input type="number" min={0} max={365} className="input text-sm" value={m.laboriPaevad}
                  onChange={e => patchMaterial(i, { laboriPaevad: Math.round(num(e.target.value)) })} />
              </div>
              <div className="w-24">
                <label className="label">{t('planPrice.extraDays')}</label>
                <input type="number" min={0} max={365} className="input text-sm" value={m.lisaPaevad}
                  onChange={e => patchMaterial(i, { lisaPaevad: Math.round(num(e.target.value)) })} />
              </div>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
                <input type="checkbox" checked={m.toon} onChange={e => patchMaterial(i, { toon: e.target.checked })} /> {t('planPrice.asksShade')}
              </label>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
                <input type="checkbox" checked={!!m.arhiivis} onChange={e => patchMaterial(i, { arhiivis: e.target.checked || undefined })} /> {t('planPrice.archived')}
              </label>
              <button type="button" onClick={() => patch({ materjalid: plan.materjalid.filter((_, n) => n !== i) })}
                className="p-1 pb-2 text-ink-faint hover:text-red-500" title={t('planPrice.removeMaterial')} aria-label={t('planPrice.removeMaterial')}>
                <Trash2 size={12} />
              </button>
            </div>
            <NamesFields names={m.nimed} onChange={nimed => patchMaterial(i, { nimed })} placeholder={m.nimi} compact />
          </div>
        ))}
        <button type="button" onClick={addMaterial} className="btn-ghost text-xs border border-ink-faint/25">
          <Plus size={12} /> {t('planPrice.addMaterial')}
        </button>
      </div>

      {outside.length > 0 && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
          <AlertTriangle size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
          {t('planPrice.outsideRange', { prices: outside.join(', '), from: teenus.hinnaAlates, to: teenus.hinnaKuni })}
        </p>
      )}
    </div>
  )
}

/** The patient's words in en, et, ru and lv; empty: the clinic's own name. */
function NamesFields({ names, onChange, placeholder, compact }: {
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
 */
export function PlanDefaults() {
  const { setPlanSetting, settings } = useSettings()
  const s = usePlanSettings()
  const [months, setMonths] = useState(s.planInstalments ? String(s.planInstalments) : '')
  const visitTypes = settings.visiidiTyybid ?? []
  const field = (key: Extract<PlanSettingKey, 'planDiscountPct' | 'planDiscountMaxPct' | 'planMaxVisitMin' | 'planDeposit' | 'planValidDays' | 'planPayAllDiscountPct'>, label: string, max: number) => (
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
      </div>
      <p className="mt-1 text-[11px] text-ink-faint">{t('planPrice.defaultsHelp')}</p>
      {/* Release 3: a booked plan visit's type in the calendar, by its main kind (sql/178). */}
      <div className="mt-3" data-plan-visit-types>
        <p className="text-xs font-semibold text-ink-soft">{t('planPrice.visitTypes')}</p>
        <div className="mt-1 flex flex-wrap gap-3">
          {PLAN_STEP_KINDS.map(k => (
            <label key={k} className="w-36 text-xs text-ink-soft">{STEP_KIND_LABEL(k)}
              <select className="input mt-0.5 text-sm" value={s.planVisitTypes[k] ?? ''}
                onChange={e => setPlanSetting('planVisitTypes', { ...s.planVisitTypes, [k]: e.target.value || undefined })}>
                <option value="">{t('planPrice.noVisitType')}</option>
                {visitTypes.map(v => <option key={v.nimi} value={v.nimi}>{v.nimi}</option>)}
              </select>
            </label>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-ink-faint">{t('planPrice.visitTypesHelp')}</p>
      </div>
    </details>
  )
}
