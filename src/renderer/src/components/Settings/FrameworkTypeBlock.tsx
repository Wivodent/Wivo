/**
 * Settings → Prices, a work type's card: "Framework (one for several items)"
 * (docs/PLAN-FRAMEWORK.md §6.1). A framework type's items are bars under
 * other items, priced once as their own line; it may stand for an option of
 * the library ("Metal bar"), so an item that picks that option makes a bar
 * instead of carrying the option.
 *
 * The clinic chooses how a bar is priced (docs/OPEN-QUESTIONS.md Q34): per
 * bar, the default; per unit of its span; or per implant that carries it.
 *
 * A framework type must have a price: an older build pricing a bar without
 * one would fall back to its material or €/tooth (§9.2). It cannot be turned
 * on without one, and the card says so while it has none.
 */
import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { frameworkUnitOf, frameworkUnitPatch, type FrameworkUnit, type WorkType } from '@shared/pricing/workTypes'
import type { WorkOption } from '@shared/pricing/workOptions'
import { t } from '@/lib/i18n'

/** The patch that makes a type stand for an option: the option's price, unit and cost as its own when it has no price yet. */
export function standForOption(type: WorkType, option: WorkOption | null): Partial<WorkType> {
  if (!option) return { raamValik: undefined }
  const patch: Partial<WorkType> = { raamValik: option.id }
  if (type.hind == null && typeof option.lisahind === 'number' && option.lisahind > 0) {
    const unit = option.yhik === 'hammas' ? 'hammas' : 'too'
    patch.hind = option.lisahind
    patch.hinnaTyyp = unit
    if (!(type.kulud?.length) && typeof option.kulu === 'number' && option.kulu > 0) patch.kulud = [{ nimi: option.nimi, summa: option.kulu, tyyp: unit }]
  }
  return patch
}

/** Why a type cannot be a framework now, or null. */
export const frameworkRefusal = (type: Pick<WorkType, 'hind'>): string | null =>
  typeof type.hind === 'number' && type.hind > 0 ? null : t('framework.needsPrice')

export function FrameworkTypeBlock({ type, types, library, onPatch }: {
  type: WorkType
  /** Every work type of the clinic: an option is stood for by one type at most. */
  types: readonly WorkType[]
  library: readonly WorkOption[]
  onPatch: (patch: Partial<WorkType>) => void
}) {
  const [refused, setRefused] = useState(false)
  const on = type.raam === true
  const missing = on ? frameworkRefusal(type) : null
  const claimedBy = (id: string) => types.find(x => x.nimi !== type.nimi && x.raam && !x.arhiivis && x.raamValik === id)?.nimi ?? null
  const option = type.raamValik ? library.find(o => o.id === type.raamValik) ?? null : null
  // Q34 (Kevin, 2026-12-04): the clinic chooses the unit; per bar by default.
  const unit = frameworkUnitOf(type)

  const toggle = (next: boolean) => {
    if (next && frameworkRefusal(type)) { setRefused(true); return }
    setRefused(false)
    onPatch(next ? { raam: true } : { raam: undefined, raamValik: undefined, raamYhik: undefined })
  }

  return (
    <div className="flex flex-col gap-2.5 border-t border-ink-faint/15 pt-4" data-framework-type={on ? 'on' : 'off'}>
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="h-4 w-4 mt-0.5" checked={on} onChange={e => toggle(e.target.checked)} />
        <span>
          <span className="font-bold">{t('framework.typeToggle')}</span>
          <span className="block text-ink-muted">{t('framework.typeToggleSub')}</span>
        </span>
      </label>
      {(refused || missing) && (
        <p role="alert" className="text-sm font-semibold text-red-700 flex items-center gap-1.5">
          <AlertTriangle size={14} aria-hidden="true" /> {t('framework.needsPrice')}
        </p>
      )}
      {on && (
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-soft">
          {t('framework.unit')}
          <select className="input" value={unit} data-framework-unit={unit}
            onChange={e => onPatch(frameworkUnitPatch(e.target.value as FrameworkUnit))}>
            <option value="bar">{t('framework.unitBar')}</option>
            <option value="span">{t('framework.unitSpan')}</option>
            <option value="implant">{t('framework.unitImplant')}</option>
          </select>
          {unit === 'implant' && <span className="text-xs font-normal text-ink-muted">{t('framework.unitImplantNote')}</span>}
        </label>
      )}
      {on && (
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-soft">
          {t('framework.standsFor')}
          <select className="input" value={type.raamValik ?? ''}
            onChange={e => onPatch(standForOption(type, library.find(o => o.id === e.target.value) ?? null))}>
            <option value="">{t('framework.standsForNone')}</option>
            {library.filter(o => !o.arhiivis || o.id === type.raamValik).map(o => {
              const by = claimedBy(o.id)
              return (
                <option key={o.id} value={o.id} disabled={!!by}>
                  {by ? t('framework.optionUsedBy', { option: o.nimi, type: by }) : o.nimi}
                </option>
              )
            })}
          </select>
          <span className="text-xs font-normal text-ink-muted">
            {option ? t('framework.standsForNote', { option: option.nimi }) : t('framework.standsForHint')}
          </span>
        </label>
      )}
    </div>
  )
}
