/**
 * The mouth map as one static SVG string (docs/PLAN-TREATMENT-PLAN.md 7): for
 * the treatment plan's PDF, whose window runs with JavaScript off, so the
 * live map (a canvas drawn by script) cannot draw there.
 *
 * Vector only: each tooth's outline from the map's layout (lib/mouthMap,
 * layout.json), filled in its item's colour, a pontic lighter, a missing tooth
 * dashed grey; the plan's layer as on the live map (planned teeth dashed in
 * their colour, an extraction a red cross, a planned implant a dashed ring);
 * a shared framework (a bar, docs/PLAN-FRAMEWORK.md §5.2) as the live map
 * draws it: a line in its colour on the inside of the arch under its teeth,
 * over a white halo, never a tooth's fill; the FDI numbers. No pictures, no
 * script, no link: the same input gives the same string.
 */
import { chartTeeth, type CaseState, type ChartTeeth } from '@shared/case'
import { MAP_LAYOUTS, toothGroup, GROUP_COLOR } from './mouthMap'
import { EXTRACTION_RED, barLines, chartModel, connectorColor, type PlanLayer } from '../components/NewJobWizard/case/chartModel'

export interface MouthMapSvgOptions {
  /** Which teeth show; default all of the case's (28, or 32 with a wisdom tooth). */
  chart?: ChartTeeth
  /** The plan's layer and view; absent or "today": the case alone. */
  plan?: PlanLayer | null
  /** Dentist view: the patient's right on the right. */
  mirror?: boolean
  /** The picture's accessible name (escaped). */
  title?: string
  /** Width in CSS pixels; the height follows. */
  width?: number
  /** The patient's right and left, written beside the arches (the second screen: in the plan's language). Absent: not written. */
  sides?: { right: string; left: string }
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** Only a #rrggbb colour reaches the markup; anything else is the neutral grey. */
const color = (c: string | null | undefined): string => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#64748b')

export function mouthMapSvg(today: CaseState, todayColors: Map<string, string>, opts: MouthMapSvgOptions = {}): string {
  const chart = opts.chart ?? chartTeeth(32, today)
  const layout = MAP_LAYOUTS[String(chart.layout) as '28' | '32']
  const W = layout.width
  const H = layout.height
  const layer = opts.plan && opts.plan.view !== 'today' ? opts.plan : null
  const kase = layer?.view === 'only' ? { items: layer.kase.items, missing: today.missing } : today
  const colors = layer?.view === 'only' ? layer.colors : todayColors
  const model = chartModel(kase, colors)
  const mx = (x: number): number => (opts.mirror ? W - x : x)
  const n1 = (v: number): string => v.toFixed(1)
  const out: string[] = []
  const width = opts.width ?? 420

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${width}" height="${Math.round((width * H) / W)}" role="img"${opts.title ? ` aria-label="${esc(opts.title)}"` : ''}>`)
  if (opts.title) out.push(`<title>${esc(opts.title)}</title>`)

  for (const fdi of chart.all) {
    const box = layout.teeth[String(fdi)]
    if (!box) continue
    const s = model.get(fdi)!
    const pts = box.poly.map(([u, v]) => `${n1(mx(box.x + u * box.w))},${n1(box.y + v * box.h)}`).join(' ')
    if (s.missing && !s.owner) {
      out.push(`<polygon points="${pts}" fill="none" stroke="#94a3b8" stroke-width="3" stroke-dasharray="8 8"/>`)
    } else if (s.owner) {
      out.push(`<polygon points="${pts}" fill="${color(s.color)}" fill-opacity="${s.pontic ? '0.3' : '0.6'}" stroke="${color(s.color)}" stroke-width="3"/>`)
    } else {
      out.push(`<polygon points="${pts}" fill="#ffffff" stroke="#94a3b8" stroke-width="3"/>`)
    }
    const planned = layer?.marks.get(fdi)
    if (planned && planned.mark !== 'extraction' && planned.mark !== 'none') {
      out.push(`<polygon points="${pts}" fill="none" stroke="${color(planned.color)}" stroke-width="6" stroke-dasharray="16 10" stroke-linejoin="round"/>`)
    }
  }

  for (const row of [chart.upper, chart.lower]) {
    for (let i = 0; i < row.length - 1; i++) {
      const [a, b] = [row[i], row[i + 1]]
      const c = connectorColor(model, a, b)
      const at = layout.contacts[a < b ? `${a}-${b}` : `${b}-${a}`]
      if (c && at) out.push(`<circle cx="${n1(mx(at[0]))}" cy="${n1(at[1])}" r="11" fill="${color(c)}" stroke="#ffffff" stroke-width="3"/>`)
    }
  }

  // A bar under its teeth: from its first tooth to its last on the inside of the arch (MouthMap's barPoints).
  for (const row of [chart.upper, chart.lower]) {
    for (const { bar, teeth } of barLines(kase, row)) {
      const pts = teeth.map(fdi => {
        const box = layout.teeth[String(fdi)]
        if (!box) return null
        const reach = Math.min(box.w, box.h) * 0.62
        return `${n1(mx(box.cx - box.nx * reach))},${n1(box.cy - box.ny * reach)}`
      }).filter(Boolean).join(' ')
      if (!pts) continue
      out.push(`<polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>`)
      out.push(`<polyline points="${pts}" fill="none" stroke="${color(colors.get(bar.id))}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" data-bar-line="${esc(bar.id)}"/>`)
    }
  }

  for (const fdi of chart.all) {
    const box = layout.teeth[String(fdi)]
    if (!box) continue
    const s = model.get(fdi)!
    const x = mx(box.cx)
    if (s.implant) out.push(`<circle cx="${n1(x)}" cy="${n1(box.cy)}" r="14" fill="#0f172a" stroke="#ffffff" stroke-width="3"/>`)
    const planned = layer?.marks.get(fdi)
    const r = Math.min(box.w, box.h) * 0.32
    if (planned?.mark === 'extraction') {
      const d = `M${n1(x - r)} ${n1(box.cy - r)} L${n1(x + r)} ${n1(box.cy + r)} M${n1(x + r)} ${n1(box.cy - r)} L${n1(x - r)} ${n1(box.cy + r)}`
      out.push(`<path d="${d}" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>`)
      out.push(`<path d="${d}" stroke="${EXTRACTION_RED}" stroke-width="8" stroke-linecap="round" data-plan-mark="extraction"/>`)
    } else if (planned?.mark === 'implant') {
      out.push(`<circle cx="${n1(x)}" cy="${n1(box.cy)}" r="16" fill="#ffffff" stroke="${color(planned.color)}" stroke-width="5" stroke-dasharray="6 4" data-plan-mark="implant"/>`)
    } else if (planned?.mark === 'surface') {
      out.push(`<circle cx="${n1(x)}" cy="${n1(box.cy)}" r="11" fill="${color(planned.color)}" stroke="#ffffff" stroke-width="3" data-plan-mark="surface"/>`)
    }
    out.push(`<text x="${n1(mx(box.lx))}" y="${n1(box.ly)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="30" font-weight="700" fill="${GROUP_COLOR[toothGroup(fdi)]}">${fdi}</text>`)
  }

  if (opts.sides) {
    // As the live map: the patient's right on the left of the picture (on the right when mirrored), at mid-height.
    const [l, r] = opts.mirror ? [opts.sides.left, opts.sides.right] : [opts.sides.right, opts.sides.left]
    const side = (x: number, anchor: string, s: string) =>
      `<text x="${x}" y="${n1(H / 2)}" text-anchor="${anchor}" dominant-baseline="central" font-family="sans-serif" font-size="26" font-weight="600" fill="#64748b" data-map-side>${esc(s)}</text>`
    out.push(side(12, 'start', l), side(W - 12, 'end', r))
  }

  out.push('</svg>')
  return out.join('')
}
