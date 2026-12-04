/**
 * The small-screen tooth chart: both jaws as two rows of square buttons. The
 * mouth map (MouthMap.tsx) is the chart; this is what a narrow container gets
 * (CaseChart picks). Same input (useChartInput) and the same states
 * (chartModel), drawn as squares.
 */
import { Check } from 'lucide-react'
import type { ChartTeeth } from '@shared/case'
import { t } from '@/lib/i18n'
import type { CaseChartProps } from './CaseChart'
import { useChartInput } from './useChartInput'
import { EXTRACTION_RED, barLines, chartModel, connectorColor, historyLabel, toothLabel } from './chartModel'
import { teethLabel, teethOf } from '@shared/case'
import { useMemo, useRef } from 'react'

/** How far the arch bends: px at the last molar. */
const CURVE = 34

export function SquareChart({ kase: today, colors: todayColors, selection, anchor, activeId, mirror, disabled, onTooth, onSweep, onMenu, minWidth, chart, readOnly, holdToSelect, plan, sides: sidesIn, words, history, onBar }: CaseChartProps & { chart: ChartTeeth }) {
  const sides = words ?? sidesIn
  const upperJaw = words?.upperJaw ?? t('wizard.upperJaw')
  const lowerJaw = words?.lowerJaw ?? t('wizard.lowerJaw')
  const rootRef = useRef<HTMLDivElement>(null)
  const upper: number[] = mirror ? [...chart.upper].reverse() : [...chart.upper]
  const lower: number[] = mirror ? [...chart.lower].reverse() : [...chart.lower]
  // The plan layer, as on the mouth map (MouthMap.tsx).
  const layer = plan && plan.view !== 'today' ? plan : null
  const onlyPlan = layer?.view === 'only'
  const kase = useMemo(() => (onlyPlan && layer ? { items: layer.kase.items, missing: today.missing } : today), [onlyPlan, layer, today])
  const colors = onlyPlan && layer ? layer.colors : todayColors
  const model = useMemo(() => chartModel(kase, colors), [kase, colors])
  // The patient's earlier work, faded on the teeth the case leaves free (as on the mouth map).
  const past = useMemo(() => (history ? chartModel(history.kase, history.colors) : null), [history])
  const { preview, toothProps, touchAction } = useChartInput({ rootRef, upper, lower, disabled: disabled || readOnly, holdToSelect, onTooth, onSweep, onMenu })
  const cols = upper.length
  // Each tooth's bars (docs/PLAN-FRAMEWORK.md §5.2): a line on the root side, joined to the next tooth of the same bar.
  const barsAt = useMemo(() => {
    const m = new Map<number, { id: string; color: string; teeth: string; last: boolean }[]>()
    for (const row of [upper, lower]) {
      for (const { bar, teeth } of barLines(kase, row)) {
        teeth.forEach((tooth, i) => m.set(tooth, [...(m.get(tooth) ?? []), {
          id: bar.id, color: colors.get(bar.id) ?? '#64748b', teeth: teethLabel(teethOf(bar)), last: i === teeth.length - 1,
        }]))
      }
    }
    return m
  }, [kase, colors, upper, lower])

  function curveOf(index: number): number {
    const mid = (cols - 1) / 2
    const n = (index - mid) / mid
    return Math.round(CURVE * n * n)
  }

  // A function called per tooth, not a component: a component declared in
  // here would be a new type each render, remounting the buttons and losing
  // keyboard focus after every change.
  function renderTooth(tooth: number, idx: number, row: number[], isUpper: boolean) {
    const s = model.get(tooth)!
    const { owner, color, pontic, missing, implant, screw } = s
    const selected = selection.includes(tooth)
    const previewed = preview.includes(tooth)
    const editing = !!owner && owner.id === activeId
    const isAnchor = anchor === tooth
    const curve = curveOf(idx)
    const conn = row[idx + 1] != null ? connectorColor(model, tooth, row[idx + 1]) : null
    const planned = layer?.marks.get(tooth)
    const h = past?.get(tooth)
    const earlier = h && !owner && !missing && (h.owner || h.missing) ? h : null
    const label = words ? [words.tooth(tooth), planned ? (planned.mark === 'extraction' ? words.extraction : words.planned) : null].filter(Boolean).join(', ') : [
      toothLabel(tooth, s, selected),
      planned ? (planned.mark === 'extraction' ? t('plan.mapExtraction') : t('plan.mapPlanned')) : null,
      historyLabel(earlier ?? undefined),
    ].filter(Boolean).join(', ')

    const fill: React.CSSProperties = owner
      ? pontic
        ? { background: `repeating-linear-gradient(135deg, ${color}33 0 5px, ${color}88 5px 7px)`, borderColor: color!, color: '#0f172a' }
        : { background: color!, borderColor: color!, color: '#ffffff' }
      // Earlier work: a light tint and a dashed edge in its colour; recorded missing: a dashed grey edge.
      : earlier?.owner && earlier.color
        ? { background: `${earlier.color}26`, borderColor: `${earlier.color}99`, borderStyle: 'dashed', color: '#334155' }
        : earlier?.missing ? { borderStyle: 'dashed', borderColor: '#94a3b8', color: '#94a3b8' } : {}

    return (
      <div key={tooth} className="relative flex flex-col items-center" style={{ transform: `translateY(${isUpper ? curve : -curve}px)` }}>
        {/* Appliances lying over the tooth: a bar on the biting side. */}
        {s.overlays.length > 0 && (
          <div className={`absolute left-1 right-1 flex flex-col gap-0.5 ${isUpper ? '-bottom-3' : '-top-3'}`} aria-hidden="true">
            {s.overlays.slice(0, 2).map(o => (
              <span key={o.id} className="h-1.5 rounded-full" style={{ background: colors.get(o.id) ?? '#64748b' }} />
            ))}
          </div>
        )}
        <button
          type="button"
          {...toothProps(tooth)}
          aria-pressed={selected}
          aria-label={label}
          title={label}
          style={{ touchAction, ...fill }}
          className={[
            'relative w-full aspect-[4/5] max-w-[46px] rounded-lg border-2 select-none transition-[box-shadow,transform] duration-100',
            'flex items-center justify-center text-[13px] font-bold tabular-nums',
            'outline-none focus-visible:ring-4 focus-visible:ring-accent/60',
            owner ? '' : missing ? 'border-dashed border-slate-400 bg-transparent text-slate-400' : 'bg-white border-slate-300 text-slate-600 hover:border-accent',
            selected || previewed ? 'ring-[3px] ring-offset-2 ring-accent' : '',
            isAnchor ? 'animate-pulse ring-[3px] ring-offset-2 ring-amber-500' : '',
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
          ].join(' ')}
        >
          {tooth}
          {earlier && <span hidden data-history-tooth={tooth} />}
          {/* "Editing now": the item open in the editor, outlined in its colour. */}
          {editing && (
            <span aria-hidden="true" className="pointer-events-none absolute -inset-[5px] rounded-[11px] border-2 border-dashed" style={{ borderColor: color! }} />
          )}
          {selected && (
            <span aria-hidden="true" className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-accent text-white flex items-center justify-center">
              <Check size={11} strokeWidth={3} />
            </span>
          )}
          {/* Planned: dashed in its colour; an extraction a red cross. */}
          {planned && planned.mark !== 'extraction' && planned.mark !== 'none' && (
            <span aria-hidden="true" data-plan-mark={planned.mark} className="pointer-events-none absolute -inset-[4px] rounded-[10px] border-[3px] border-dashed" style={{ borderColor: planned.color }} />
          )}
          {planned?.mark === 'extraction' && (
            <span aria-hidden="true" data-plan-mark="extraction" className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl font-black leading-none" style={{ color: EXTRACTION_RED }}>×</span>
          )}
          {/* Screw access: a channel through the crown. */}
          {screw && (
            <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 bottom-1 w-2.5 h-2.5 rounded-full border-2 border-white bg-slate-900" />
          )}
        </button>
        {/* A bar under the tooth: a line on the root side, reaching the next tooth of the bar. */}
        {(barsAt.get(tooth) ?? []).map(b => (
          <span key={b.id} data-bar-line={b.id} title={onBar ? t('framework.mapLine', { teeth: b.teeth }) : undefined}
            onClick={onBar && !readOnly ? () => onBar(b.id) : undefined}
            className={`absolute h-2 rounded-full ${isUpper ? '-top-5' : '-bottom-5'} ${onBar && !readOnly ? 'cursor-pointer' : 'pointer-events-none'}`}
            style={{ left: 0, right: b.last ? 0 : -6, background: b.color, boxShadow: '0 0 0 2px #ffffff' }} />
        ))}
        {/* The implant under the tooth: a post on the root side. */}
        {implant && (
          <span aria-hidden="true" className={`absolute left-1/2 -translate-x-1/2 w-2 h-3 rounded-sm bg-slate-800 ${isUpper ? '-top-3.5' : '-bottom-3.5'}`}
            style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent 0 2px, #94a3b8 2px 3px)' }} />
        )}
        {/* Bridge connector to the neighbour. */}
        {conn && (
          <span aria-hidden="true" className="absolute top-1/2 -right-[7px] w-[10px] h-1.5 -translate-y-1/2 rounded-full z-10" style={{ background: conn }} />
        )}
      </div>
    )
  }

  const rowGrid = 'grid gap-x-1.5 items-center justify-items-center'

  return (
    <div className={minWidth ? 'overflow-x-auto rounded-2xl' : ''}>
    <div ref={rootRef} className="rounded-2xl border border-pink-100 bg-gradient-to-b from-rose-50/70 to-pink-50/40 px-3 sm:px-6 py-6 select-none"
      style={minWidth ? { minWidth } : undefined}>
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1" aria-hidden="true">
        <span>{mirror ? sides?.left ?? t('caseChart.left') : sides?.right ?? t('caseChart.right')}</span>
        <span>{upperJaw}</span>
        <span>{mirror ? sides?.right ?? t('caseChart.right') : sides?.left ?? t('caseChart.left')}</span>
      </div>
      <div role="group" aria-label={upperJaw} className={rowGrid} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, paddingBottom: CURVE + 8 }}>
        {upper.map((tooth, i) => renderTooth(tooth, i, upper, true))}
      </div>
      <div className="border-t border-dashed border-pink-200 my-2" aria-hidden="true" />
      <div role="group" aria-label={lowerJaw} className={rowGrid} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, paddingTop: CURVE + 8 }}>
        {lower.map((tooth, i) => renderTooth(tooth, i, lower, false))}
      </div>
      <div className="flex items-center justify-center text-xs font-semibold text-slate-500 mt-1" aria-hidden="true">
        <span>{lowerJaw}</span>
      </div>
    </div>
    </div>
  )
}
