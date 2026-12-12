/**
 * A work item's options on the new-job form (docs/design production.html,
 * "Framework"): one row of big buttons per option group of the item's type,
 * with the option's picture when there is one (assets/worktypes/3d/options).
 * A pick-one group has "None" too; a pick-any group toggles each button.
 *
 * The groups are the type's own (Settings → Prices); the options and their
 * prices come from the clinic's library (shared/pricing/workOptions).
 */
import { Check } from 'lucide-react'
import type { NewJobState } from '@shared/wizard'
import { baseTypeName } from '@shared/wizard'
import { effectiveOption, type WorkOption, type WorkOptionGroup } from '@shared/pricing/workOptions'
import type { WorkType } from '@shared/pricing/workTypes'
import { useSettings, useWorkTypes } from '@/stores/useSettings'
import { workOptionImage } from '@/lib/workOptionImages'
import { FOCUS_RING } from '../wizardTheme'
import { offeredOptions, pressOption, type OfferedOptions } from './optionChoice'
import { t } from '@/lib/i18n'

export function OptionGroupButtons({ typeKey, state, patch }: {
  typeKey: string
  state: NewJobState
  patch: (p: Partial<NewJobState>) => void
}) {
  return (
    <OptionGroupsPicker
      typeName={baseTypeName(typeKey)}
      value={state.optionsByType?.[typeKey]}
      onChange={forType => patch({ optionsByType: { ...(state.optionsByType ?? {}), [typeKey]: forType } })}
    />
  )
}

/** offeredOptions for a case item, from the clinic's work types and options (the tooth menu's toggles). */
export function useItemOptions(): (item: { too: string; valikud?: Record<string, string[]> | null }) => OfferedOptions {
  const { settings } = useSettings()
  const { types } = useWorkTypes()
  const library = new Map((settings.tooValikud ?? []).map(o => [o.id, o]))
  return item => offeredOptions(types.find(w => w.nimi === item.too), library, item.valikud)
}

/** The same buttons, controlled: a case item's `valikud` (Add Job's item editor). */
export function OptionGroupsPicker({ typeName, value, onChange, barOptions }: {
  typeName: string
  value: Record<string, string[]> | null | undefined
  onChange: (next: Record<string, string[]>) => void
  /** Options a framework type stands for (docs/PLAN-FRAMEWORK.md §5.1): shown as "Metal bar (one bar for several items)". */
  barOptions?: ReadonlySet<string>
}) {
  const { settings } = useSettings()
  const { types } = useWorkTypes()
  const type = types.find(x => x.nimi === typeName)
  // Archived options are not offered, unless this job already has one.
  const groups = offeredOptions(type, new Map((settings.tooValikud ?? []).map(o => [o.id, o])), value)
  if (groups.length === 0) return null

  function clear(g: WorkOptionGroup) {
    const forType = { ...(value ?? {}) }
    delete forType[g.key]
    onChange(forType)
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map(({ group: g, chosen, options: offered }) => {
        return (
          <div key={g.key} className="flex flex-col gap-2">
            <span className="text-base font-semibold text-ink-soft">
              {g.nimi || t('wizard.options')}
              {g.mitu && <span className="ml-2 text-sm font-normal text-ink-muted">{t('wizard.optionPickMany')}</span>}
            </span>
            <div role={g.mitu ? 'group' : 'radiogroup'} aria-label={g.nimi} className="flex flex-wrap gap-2">
              {offered.map(o => {
                const on = chosen.includes(o.id)
                return <OptionButton key={o.id} option={o} type={type} on={on} multi={g.mitu} bar={!!barOptions?.has(o.id)} onClick={() => onChange(pressOption(value, g, o.id))} />
              })}
              {!g.mitu && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={chosen.length === 0}
                  onClick={() => clear(g)}
                  className={buttonClass(chosen.length === 0)}
                >
                  {t('wizard.optionNone')}
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const buttonClass = (on: boolean) => [
  'relative min-h-[56px] rounded-xl px-4 py-2 text-base transition-colors flex items-center gap-3', FOCUS_RING,
  on ? 'border-2 border-accent bg-accent/10 font-bold text-ink' : 'border border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink',
].join(' ')

function OptionButton({ option, type, on, multi, bar, onClick }: {
  option: WorkOption
  /** It makes a shared bar instead of being stored on the item. */
  bar?: boolean
  /** The item's type: its own price for the option counts over the default. */
  type: WorkType | undefined
  on: boolean
  multi: boolean
  onClick: () => void
}) {
  const img = workOptionImage(option.id, option.nimi)
  const { price, priceUnit } = effectiveOption(option, type)
  const extra = price
    ? priceUnit === 'hammas'
      ? t('wizard.optionExtraTooth', { amount: price.toFixed(2) })
      : t('wizard.optionExtraJob', { amount: price.toFixed(2) })
    : null
  return (
    <button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={on}
      onClick={onClick}
      className={buttonClass(on)}
    >
      {img && <img src={img} alt="" className="w-12 h-12 rounded-lg bg-white object-contain flex-shrink-0" />}
      <span className="flex flex-col items-start text-left">
        <span>{bar ? t('framework.optionMakesBar', { option: option.nimi }) : option.nimi}</span>
        {extra && <span className="text-sm font-normal text-ink-muted tabular-nums">{extra}</span>}
      </span>
      {on && <Check className="w-4 h-4 text-accent absolute top-1.5 right-1.5" aria-hidden="true" />}
    </button>
  )
}
