/**
 * The case's 2D tooth chart: the mouth map (MouthMap.tsx), or on a very
 * narrow container the square chart (SquareChart.tsx), with the same input
 * and the same states. Which teeth show (28 or 32, wisdom teeth on a case
 * that has them) is `chart` (shared/case/teeth chartTeeth); without it, all 32.
 * The 3D view is the existing one (StepCase switches to it).
 */
import type { MapWords } from '@shared/plan'
import { useEffect, useRef, useState } from 'react'
import { chartTeeth, type CaseState, type ChartTeeth } from '@shared/case'
import type { Mods } from './useCaseEditor'
import type { HistoryLayer, PlanLayer } from './chartModel'
import { MouthMap } from './MouthMap'
import { SquareChart } from './SquareChart'

export interface CaseChartProps {
  kase: CaseState
  colors: Map<string, string>
  selection: readonly number[]
  /** The bridge brush's first tooth waiting for the second, or "Select from here to…" waiting for its last (drawn pulsing). */
  anchor: number | null
  activeId: string | null
  mirror: boolean
  disabled?: boolean
  onTooth: (tooth: number, mods: Mods) => void
  onSweep: (teeth: number[], start: number) => void
  onMenu: (tooth: number, x: number, y: number) => void
  /** The square chart on the phone: finger-sized teeth, scrolling sideways (px). */
  minWidth?: number
  /** Which teeth show; default all 32. */
  chart?: ChartTeeth
  /** Shown, not edited (the job page): no buttons to press. */
  readOnly?: boolean
  /** No incisor / canine / premolar / molar legend (the patient card shows a legend of the work instead). */
  noGroupLegend?: boolean
  /**
   * A finger sweeps only after holding a tooth (the Network order form on a
   * phone, the board NetworkPhone): a swipe over the chart scrolls the page,
   * a tap takes a tooth, hold-and-slide takes several, hold-and-let-go opens
   * the menu. A mouse is as always.
   */
  holdToSelect?: boolean
  /**
   * Only this jaw, larger (the Network order form on a phone): the mouth map
   * cropped to it. The square chart shows both.
   */
  arch?: 'upper' | 'lower'
  /** DEV ONLY (the chart preview): the mouth map draws each gum's ridge line, tooth centre and number's place. */
  debug?: boolean
  /** A treatment plan drawn over the case (the plan builder). Absent: the map as always. */
  plan?: PlanLayer | null
  /** The patient's earlier work, faded under the case on the teeth it leaves free (case/caseHistory). Absent: none. */
  history?: HistoryLayer | null
  /** The words for the patient's right and left (the plan's options view speaks the plan's language). Absent: the app's. */
  sides?: { right: string; left: string }
  /**
   * Every word the map says, in the plan's language (Present mode; Kevin
   * 2026-12-04, (b)): the sides, the jaws, and each tooth as its number and
   * whether it is planned or to be removed, with none of the clinical detail
   * the app's own labels carry. Absent: the app's words.
   */
  words?: MapWords
  /** A bar's line under its teeth pressed: "Edit bar" (docs/PLAN-FRAMEWORK.md §5.2). Absent: the line is only drawn. */
  onBar?: (barId: string) => void
}

/** Below this width the mouth map's front teeth are too small to hit: the square chart instead. */
export const MOUTH_MAP_MIN_WIDTH = 300

export function CaseChart(props: CaseChartProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState<number | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const chart = props.chart ?? chartTeeth(32, props.kase)
  const square = width !== null && width < MOUTH_MAP_MIN_WIDTH
  return (
    <div ref={ref} data-chart={square ? 'square' : 'mouth-map'}>
      {square ? <SquareChart {...props} chart={chart} /> : <MouthMap {...props} chart={chart} />}
    </div>
  )
}
