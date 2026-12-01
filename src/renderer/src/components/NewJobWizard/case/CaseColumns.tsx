/**
 * Add Job step 2's columns (StepCase; the chart preview draws the same).
 *
 * A wide screen (useWideScreen, 1280 px and up), the way CEREC does it
 * (Kevin, 2026-12-01):
 *
 *   brushes │ WHAT is made, Case details │ the chart │ HOW it is made
 *
 * The How column is never under 340 px (its fields stack there, nothing
 * cut); the mouth map gives the width.
 *
 * Anything narrower (and the phone, which has its own screen): one column,
 * top to bottom, as always: the brushes in a row, the chart, the whole
 * panel, Case details.
 */
import type { ReactNode } from 'react'

export function CaseColumns({ wide, rail, chart, what, how, panel, details }: {
  wide: boolean
  /** The brushes: called with true for the vertical rail beside the columns, false for the row above. */
  rail: (vertical: boolean) => ReactNode
  /** The toolbar, legend, chart and what it says. */
  chart: ReactNode
  /** The panel's What half (wide). */
  what: ReactNode
  /** The panel's How half (wide). */
  how: ReactNode
  /** The whole panel (narrow). */
  panel: ReactNode
  /** Case details. */
  details: ReactNode
}) {
  if (wide) {
    return (
      <div data-case-layout="wide" className="grid gap-4 grid-cols-[auto_320px_minmax(0,1fr)_340px] 2xl:grid-cols-[auto_360px_minmax(0,1fr)_400px] items-start">
        <div className="sticky top-0">{rail(true)}</div>
        <div data-case-column="what" className="flex min-w-0 flex-col gap-4">{what}{details}</div>
        <div data-case-column="chart" className="flex flex-col gap-3 min-w-0">{chart}</div>
        <div data-case-column="how" className="flex min-w-0 flex-col gap-4">{how}</div>
      </div>
    )
  }
  return (
    <div data-case-layout="stacked" className="grid gap-4 items-start">
      <div>{rail(false)}</div>
      <div data-case-column="chart" className="flex flex-col gap-3 min-w-0">{chart}</div>
      <div className="flex min-w-0 flex-col gap-4">{panel}{details}</div>
    </div>
  )
}
