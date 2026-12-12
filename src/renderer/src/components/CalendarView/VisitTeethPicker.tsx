import { useState } from 'react'
import { EMPTY_CASE, chartOrder, chartTeeth, teethLabel } from '@shared/case'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import { useToothChart } from '../../stores/useSettings'
import { t } from '@/lib/i18n'

const NO_COLORS = new Map<string, string>()

/** A click adds a tooth, a second click takes it away; a sweep adds every tooth it crossed. */
export function toggleTooth(teeth: readonly number[], tooth: number): number[] {
  return chartOrder(teeth.includes(tooth) ? teeth.filter(x => x !== tooth) : [...teeth, tooth])
}
export const addTeeth = (teeth: readonly number[], more: readonly number[]): number[] => chartOrder([...teeth, ...more])

/**
 * The teeth of a visit (sql/182), optional: the mouth map of Add Job and the
 * patient card, empty, with the picked teeth selected. Closed until asked
 * for (a booking in a hurry needs no map), open when the visit has teeth.
 */
export function VisitTeethPicker({ teeth, onChange, initialOpen }: {
  teeth: readonly number[]
  onChange: (teeth: number[]) => void
  /** The map shown from the start (the preview; a visit that has teeth). */
  initialOpen?: boolean
}) {
  const mode = useToothChart()
  const [open, setOpen] = useState(initialOpen ?? teeth.length > 0)
  const chart = chartTeeth(mode, EMPTY_CASE, teeth.some(x => x % 10 === 8))
  return (
    <div className="space-y-1.5" data-visit-teeth>
      <div className="flex flex-wrap items-center gap-2">
        <label className="label mb-0">{t('calendarView.teeth')}</label>
        {teeth.length > 0 && (
          <span className="text-xs font-semibold text-accent" data-visit-teeth-picked>{t('calendarView.teethPicked', { teeth: teethLabel(teeth) })}</span>
        )}
        <span className="ml-auto flex items-center gap-2">
          {teeth.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="text-[11px] font-medium text-ink-muted hover:text-ink hover:underline">
              {t('calendarView.teethClear')}
            </button>
          )}
          <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open}
            className="text-[11px] font-medium text-accent hover:underline">
            {open ? t('calendarView.teethHide') : t('calendarView.teethShow')}
          </button>
        </span>
      </div>
      {open && (
        <>
          <div className="mx-auto w-full max-w-[400px]">
            <CaseChart kase={EMPTY_CASE} colors={NO_COLORS} selection={teeth} anchor={null} activeId={null} mirror={false}
              chart={chart} minWidth={320} noGroupLegend
              onTooth={n => onChange(toggleTooth(teeth, n))}
              onSweep={swept => onChange(addTeeth(teeth, swept))}
              onMenu={n => onChange(toggleTooth(teeth, n))} />
          </div>
          <p className="text-[11px] text-ink-muted">{t('calendarView.teethHint')}</p>
        </>
      )}
    </div>
  )
}
