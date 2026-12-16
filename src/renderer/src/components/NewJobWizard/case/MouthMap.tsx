/**
 * The mouth map: the case's tooth chart drawn as both arches, the gum and every
 * tooth from the designer's artwork (lib/mouthMap, scripts/mouth-map.py).
 *
 * Three layers, on purpose few:
 *   1. ONE canvas: the gum, every tooth's enamel, an item's colour as a tint
 *      over the enamel (the detail stays: multiply, then cut back to the
 *      tooth's own shape), a pontic's lighter tint, a missing tooth's ghost.
 *      Drawn in software from the loaded pictures. (2.3.2 first drew each
 *      tooth as its own masked, blended layer: on a graphics card those layers
 *      could drop or blank out, taking the gum with them.)
 *   2. ONE svg over it: outlines (selected, editing now, pontic, missing,
 *      hover, focus), bridge connectors, implant screws, screw access, FDI
 *      numbers by tooth group, appliance bars, and the selected ticks on top,
 *      toward the inside of the arch, never over a number.
 *   3. The buttons: one per tooth, transparent, clipped to the tooth's outline,
 *      for every input (useChartInput).
 * Dentist view mirrors all three.
 *
 * Each arch's smooth gum is fitted under its teeth; a missing tooth shows the
 * gum, with the tooth's own faded ghost and dashed outline where it was. Each
 * number is on the arch's outward normal at its tooth (all from layout.json:
 * scripts/mouth-map.py). `debug` (the chart preview only) draws each gum's
 * ridge line, the tooth centres and the number anchors.
 *
 * No card of its own (2026-11-30): the map sits on whatever is behind it. The
 * numbers, the legend and Right / Left take their colours from the map tokens
 * (styles/index.css, --c-map-*): dark on a light page or card, light on
 * Contrast's navy page, each at least 4.5:1.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react'
import type { ChartTeeth } from '@shared/case'
import { MAP_LAYOUTS, mapImage, toothGroup, type MapTooth, type ToothGroup } from '@/lib/mouthMap'
import { t } from '@/lib/i18n'
import type { CaseChartProps } from './CaseChart'
import { useChartInput } from './useChartInput'
import { EXTRACTION_RED, barLines, chartModel, connectorColor, historyLabel, toothLabel, type ToothState } from './chartModel'
import { teethLabel, teethOf } from '@shared/case'

const SELECTED = '#2563eb'
const ACCENT = 'rgb(var(--c-accent))'
/** A tooth group's number colour, the number's halo and the words beside the map: theme tokens (styles/index.css). */
const groupColor = (g: ToothGroup) => `rgb(var(--c-map-${g}))`
const HALO = 'rgb(var(--c-map-halo))'
const MAP_TEXT = 'rgb(var(--c-map-text))'

/** The picture's url at full size (the canvas scales it). */
const fullSize = (name: string): string => {
  const img = mapImage(name)
  const two = img.srcSet.split(',').map(s => s.trim()).find(s => s.endsWith(' 2x'))
  return two ? two.slice(0, -3) : img.src
}

/** A tooth's colour over its enamel, cut back to the tooth's shape. */
function tinted(img: HTMLImageElement, color: string, strength: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const x = c.getContext('2d')!
  x.drawImage(img, 0, 0)
  x.globalCompositeOperation = 'multiply'
  x.globalAlpha = strength
  x.fillStyle = color
  x.fillRect(0, 0, c.width, c.height)
  x.globalAlpha = 1
  x.globalCompositeOperation = 'destination-in'
  x.drawImage(img, 0, 0)
  return c
}

/** The map's widest. */
const MAX_WIDTH = 760
/** Room kept under the map for its legend. */
const BELOW = 44
/** The map is never capped below this height (px). */
const MIN_HEIGHT = 380

/** The nearest ancestor that scrolls, or null for the window. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY
    if (o === 'auto' || o === 'scroll' || o === 'overlay') return p
  }
  return null
}

/**
 * How tall the map may be so all of it shows without scrolling: the height of
 * the area that scrolls it, less where the map starts in that area (what is
 * above it: the step's header, the tools, the legend) and the legend under it.
 * Measured after every render (what is above it changes) and on resizes.
 */
function useAvailableHeight(ref: RefObject<HTMLDivElement | null>): number | null {
  const [h, setH] = useState<number | null>(null)
  const measure = useCallback(() => {
    const el = ref.current
    if (!el || typeof window === 'undefined') return
    const sc = scroller(el)
    const viewTop = sc ? sc.getBoundingClientRect().top : 0
    const scrolled = sc ? sc.scrollTop : window.scrollY
    const viewHeight = sc ? sc.clientHeight : window.innerHeight
    const top = el.getBoundingClientRect().top - viewTop + scrolled
    const next = Math.max(MIN_HEIGHT, Math.floor(viewHeight - top - BELOW))
    setH(prev => (prev !== null && Math.abs(prev - next) < 2 ? prev : next))
  }, [ref])
  useLayoutEffect(measure)
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])
  return h
}

export function MouthMap({ kase: today, colors: todayColors, selection, anchor, activeId, mirror, disabled, onTooth, onSweep, onMenu, chart, readOnly, debug, holdToSelect, noGroupLegend, plan, sides: sidesIn, words, history, onBar, arch }: CaseChartProps & { chart: ChartTeeth }) {
  const sides = words ?? sidesIn
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pictures = useRef(new Map<string, HTMLImageElement>())
  const layout = MAP_LAYOUTS[String(chart.layout) as '28' | '32']
  const W = layout.width
  const H = layout.height
  const upperDrawn = mirror ? [...chart.upper].reverse() : chart.upper
  const lowerDrawn = mirror ? [...chart.lower].reverse() : chart.lower
  // The plan layer (docs/PLAN-TREATMENT-PLAN.md 7): "Only plan" draws the
  // planned work as the case, on today's missing teeth; "Plan on top" draws
  // today's case with the planned teeth dashed over it.
  const layer = plan && plan.view !== 'today' ? plan : null
  const onlyPlan = layer?.view === 'only'
  const kase = useMemo(() => (onlyPlan && layer ? { items: layer.kase.items, missing: today.missing } : today), [onlyPlan, layer, today])
  const colors = onlyPlan && layer ? layer.colors : todayColors
  const model = useMemo(() => chartModel(kase, colors), [kase, colors])
  // The patient's earlier work (caseHistory): drawn faded on each tooth the case leaves free.
  const past = useMemo(() => (history ? chartModel(history.kase, history.colors) : null), [history])
  /** The tooth's earlier state, when the case has nothing on it (else null: the case is drawn). */
  const earlier = (fdi: number): ToothState | null => {
    const s = model.get(fdi)
    const h = past?.get(fdi)
    return h && s && !s.owner && !s.missing && (h.owner || h.missing) ? h : null
  }
  const { preview, toothProps, touchAction } = useChartInput({ rootRef, upper: upperDrawn, lower: lowerDrawn, disabled: disabled || readOnly, holdToSelect, onTooth, onSweep, onMenu })
  const [hover, setHover] = useState<number | null>(null)
  const [focusRing, setFocusRing] = useState<number | null>(null)

  const mx = (x: number) => (mirror ? W - x : x)
  const pctX = (v: number) => `${(v / W) * 100}%`
  const pctY = (v: number) => `${(v / H) * 100}%`
  const names = useMemo(() => [`gum-${chart.layout}-upper`, `gum-${chart.layout}-lower`, ...chart.all.map(String)], [chart])
  const maxHeight = useAvailableHeight(rootRef)

  // ── The canvas ────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    const px = Math.max(1, Math.round(root.clientWidth * dpr))
    const py = Math.max(1, Math.round((px * H) / W))
    if (canvas.width !== px || canvas.height !== py) { canvas.width = px; canvas.height = py }
    const k = px / W
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, px, py)
    ctx.setTransform(mirror ? -k : k, 0, 0, k, mirror ? px : 0, 0)
    ctx.imageSmoothingQuality = 'high'
    const pic = (name: string) => {
      const img = pictures.current.get(name)
      return img && img.complete && img.naturalWidth > 0 ? img : null
    }
    for (const arch of ['upper', 'lower'] as const) {
      const gum = pic(`gum-${chart.layout}-${arch}`)
      if (gum) ctx.drawImage(gum, ...layout.gums[arch])
    }
    for (const fdi of chart.all) {
      const box = layout.teeth[String(fdi)]
      const img = pic(String(fdi))
      if (!box || !img) continue
      const s = model.get(fdi)!
      const h = earlier(fdi)
      if (h?.owner && h.color) {
        // Earlier work, faded: a light tint of its kind's colour.
        ctx.drawImage(tinted(img, h.color, h.pontic ? 0.12 : 0.24), box.x, box.y, box.w, box.h)
      } else if (h?.missing) {
        ctx.save()
        ctx.globalAlpha = 0.45
        ctx.filter = 'grayscale(1)'
        ctx.drawImage(img, box.x, box.y, box.w, box.h)
        ctx.restore()
      } else if (s.missing && !s.owner) {
        // The tooth's own faded ghost where it was, the smooth gum showing through.
        ctx.save()
        ctx.globalAlpha = 0.3
        ctx.filter = 'grayscale(1)'
        ctx.drawImage(img, box.x, box.y, box.w, box.h)
        ctx.restore()
      } else if (s.owner && s.color) {
        ctx.drawImage(tinted(img, s.color, s.pontic ? 0.3 : 0.55), box.x, box.y, box.w, box.h)
      } else {
        ctx.drawImage(img, box.x, box.y, box.w, box.h)
      }
    }
  }, [chart, layout, model, mirror, W, H, past])
  const drawRef = useRef(draw)
  drawRef.current = draw
  useLayoutEffect(() => { draw() }, [draw])
  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => drawRef.current())
    ro.observe(root)
    return () => ro.disconnect()
  }, [])

  // ── The overlay ───────────────────────────────────────────────────────────
  /** A tooth's outline in map coordinates (mirrored as drawn). */
  const outlinePoints = (box: MapTooth) =>
    box.poly.map(([u, v]) => `${mx(box.x + u * box.w).toFixed(1)},${(box.y + v * box.h).toFixed(1)}`).join(' ')
  /** Toward the inside of the arch: away from the tooth's number. */
  const inward = (box: MapTooth): [number, number] => [-box.nx, -box.ny]
  const pairs: [number, number][] = []
  for (const row of [chart.upper, chart.lower]) for (let i = 0; i < row.length - 1; i++) pairs.push([row[i], row[i + 1]])

  function outlines(fdi: number, s: ToothState) {
    const box = layout.teeth[String(fdi)]
    if (!box) return null
    const pts = outlinePoints(box)
    const selected = selection.includes(fdi) || preview.includes(fdi)
    const editing = !!s.owner && s.owner.id === activeId
    const line = (stroke: string, width: number, dash?: string, cls?: string) => (
      <polygon points={pts} fill="none" style={{ stroke }} strokeWidth={width} strokeDasharray={dash} strokeLinejoin="round" className={cls} />
    )
    return (
      <g key={`o${fdi}`}>
        {s.pontic && s.color && line(s.color, 4, '12 8')}
        {s.missing && !s.owner && line('#64748b', 3, '8 8')}
        {earlierLine(fdi, line)}
        {layer && plannedLine(fdi, line)}
        {hover === fdi && !readOnly && line(ACCENT, 3, undefined, 'opacity-60')}
        {editing && line(ACCENT, 6)}
        {selected && line(SELECTED, 6)}
        {anchor === fdi && line('#d97706', 6, '10 6', 'animate-pulse')}
        {focusRing === fdi && line(ACCENT, 9, undefined, 'opacity-50')}
      </g>
    )
  }

  /** Earlier work's outline: thin and dashed in its kind's colour; a tooth recorded missing, grey. */
  function earlierLine(fdi: number, line: (stroke: string, width: number, dash?: string, cls?: string) => ReactElement) {
    const h = earlier(fdi)
    if (!h) return null
    return <g data-history-tooth={fdi}>{h.owner && h.color ? line(h.color, 3, '5 7', 'opacity-70') : line('#94a3b8', 2.5, '6 8')}</g>
  }

  /** Earlier work's implant: a hollow, muted mark (the case's own implant is solid). */
  function earlierMark(fdi: number) {
    const h = earlier(fdi)
    const box = layout.teeth[String(fdi)]
    if (!h?.implant || !box) return null
    return <circle key={`h${fdi}`} data-history-implant={fdi} cx={mx(box.cx)} cy={box.cy} r="12" fill="#ffffff" fillOpacity="0.75" stroke="#475569" strokeWidth="3" strokeDasharray="5 4" />
  }

  function marks(fdi: number, s: ToothState) {
    const box = layout.teeth[String(fdi)]
    if (!box || (!s.implant && !s.screw)) return null
    const x = mx(box.cx)
    return (
      <g key={`m${fdi}`}>
        {s.screw && <circle cx={x} cy={box.cy} r="22" fill="none" stroke="#0f172a" strokeWidth="5" />}
        {s.implant && (
          <g>
            <circle cx={x} cy={box.cy} r="14" fill="#0f172a" stroke="#ffffff" strokeWidth="3" />
            <path d={`M${x - 7} ${box.cy} H${x + 7} M${x} ${box.cy - 7} V${box.cy + 7}`} stroke="#ffffff" strokeWidth="3" />
          </g>
        )}
      </g>
    )
  }

  /** A planned tooth: dashed in its colour (an extraction is a cross instead, drawn in plannedMark). */
  function plannedLine(fdi: number, line: (stroke: string, width: number, dash?: string) => ReactElement) {
    const p = layer?.marks.get(fdi)
    return p && p.mark !== 'extraction' && p.mark !== 'none' ? line(p.color, 6, '16 10') : null
  }

  /** The plan's marks on a tooth: the extraction cross, a planned implant, a surface dot. */
  function plannedMark(fdi: number) {
    const p = layer?.marks.get(fdi)
    const box = layout.teeth[String(fdi)]
    if (!p || !box) return null
    const x = mx(box.cx)
    const r = Math.min(box.w, box.h) * 0.32
    if (p.mark === 'extraction') {
      return (
        <g key={`p${fdi}`} data-plan-mark="extraction">
          <path d={`M${x - r} ${box.cy - r} L${x + r} ${box.cy + r} M${x + r} ${box.cy - r} L${x - r} ${box.cy + r}`}
            stroke="#ffffff" strokeWidth="14" strokeLinecap="round" />
          <path d={`M${x - r} ${box.cy - r} L${x + r} ${box.cy + r} M${x + r} ${box.cy - r} L${x - r} ${box.cy + r}`}
            stroke={EXTRACTION_RED} strokeWidth="8" strokeLinecap="round" />
        </g>
      )
    }
    if (p.mark === 'implant') {
      return <circle key={`p${fdi}`} data-plan-mark="implant" cx={x} cy={box.cy} r="16" fill="#ffffff" stroke={p.color} strokeWidth="5" strokeDasharray="6 4" />
    }
    if (p.mark === 'surface') {
      return <circle key={`p${fdi}`} data-plan-mark="surface" cx={x} cy={box.cy} r="11" fill={p.color} stroke="#ffffff" strokeWidth="3" />
    }
    return null
  }

  function badge(fdi: number) {
    const box = layout.teeth[String(fdi)]
    if (!box || !selection.includes(fdi)) return null
    const [ix, iy] = inward(box)
    const reach = Math.min(box.w, box.h) * 0.3
    const x = mx(box.cx + ix * reach)
    const y = box.cy + iy * reach
    return (
      <g key={`b${fdi}`}>
        <circle cx={x} cy={y} r="17" fill={SELECTED} stroke="#ffffff" strokeWidth="4" />
        <path d={`M${x - 8} ${y} l5.5 6 l10 -11`} fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    )
  }

  /**
   * A bar under its teeth (docs/PLAN-FRAMEWORK.md §5.2): a thick line in the
   * bar's colour on the inside of the arch, through every tooth from its first
   * to its last, over a white halo. Pressed: Edit bar (when the map is editable).
   */
  const bars = useMemo(() => [...barLines(kase, chart.upper), ...barLines(kase, chart.lower)], [kase, chart])
  const barPoints = (teeth: number[]) => teeth.map(fdi => {
    const box = layout.teeth[String(fdi)]
    if (!box) return null
    const [ix, iy] = inward(box)
    const reach = Math.min(box.w, box.h) * 0.62
    return `${mx(box.cx + ix * reach).toFixed(1)},${(box.cy + iy * reach).toFixed(1)}`
  }).filter(Boolean).join(' ')

  // One jaw: the picture is cut between the arches and only that part shown.
  const crop = (() => {
    if (!arch) return null
    const boxes = (teeth: readonly number[]) => teeth.flatMap(fdi => layout.teeth[String(fdi)] ?? [])
    const upperEnd = Math.max(...boxes(chart.upper).map(b => b.y + b.h))
    const lowerStart = Math.min(...boxes(chart.lower).map(b => b.y))
    const cut = (upperEnd + lowerStart) / 2
    return arch === 'upper' ? { top: 0, height: cut } : { top: cut, height: H - cut }
  })()
  const inCrop = (map: React.ReactNode) => (crop
    ? <div className="relative w-full overflow-hidden" data-arch={arch} style={{ aspectRatio: `${W} / ${crop.height}` }}>
        <div className="absolute inset-x-0" style={{ top: `${(-crop.top / crop.height) * 100}%` }}>{map}</div>
      </div>
    : map)

  const groups: ToothGroup[] = ['incisor', 'canine', 'premolar', 'molar']
  const GROUP_KEY = { incisor: 'mouthMap.incisors', canine: 'mouthMap.canines', premolar: 'mouthMap.premolars', molar: 'mouthMap.molars' } as const

  return (
    <div className="mouth-map space-y-2">
      {inCrop(<div ref={rootRef} className="relative mx-auto w-full select-none" style={{ aspectRatio: `${W} / ${H}`, maxWidth: crop ? undefined : maxHeight ? Math.min(MAX_WIDTH, (maxHeight * W) / H) : MAX_WIDTH }}>
        {/* The pictures the canvas draws; loading them holds the page's load event. */}
        <div hidden>
          {names.map(name => (
            <img key={name} src={fullSize(name)} alt=""
              ref={el => { if (el) pictures.current.set(name, el); else pictures.current.delete(name) }}
              onLoad={() => drawRef.current()} />
          ))}
        </div>
        <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />

        <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full">
          {chart.all.map(fdi => outlines(fdi, model.get(fdi)!))}
          {pairs.map(([a, b]) => {
            const c = connectorColor(model, a, b)
            const at = layout.contacts[a < b ? `${a}-${b}` : `${b}-${a}`]
            return c && at ? <circle key={`c${a}-${b}`} cx={mx(at[0])} cy={at[1]} r="11" fill={c} stroke="#ffffff" strokeWidth="3" /> : null
          })}
          {past && pairs.map(([a, b]) => {
            // Earlier bridges' connectors, faded, between two teeth the case leaves free.
            if (!earlier(a) || !earlier(b)) return null
            const c = connectorColor(past, a, b)
            const at = layout.contacts[a < b ? `${a}-${b}` : `${b}-${a}`]
            return c && at ? <circle key={`hc${a}-${b}`} cx={mx(at[0])} cy={at[1]} r="8" fill={c} fillOpacity="0.45" /> : null
          })}
          {chart.all.map(fdi => marks(fdi, model.get(fdi)!))}
          {past && chart.all.map(earlierMark)}
          {layer && chart.all.map(plannedMark)}
          {chart.all.map(fdi => {
            const box = layout.teeth[String(fdi)]
            if (!box) return null
            const s = model.get(fdi)!
            const x = mx(box.lx)
            // Appliance bars on the number's far side from the tooth: above it on the upper arch, below on the lower.
            const up = box.ny < 0
            return (
              <g key={`n${fdi}`}>
                <text x={x} y={box.ly} textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="700"
                  strokeWidth="6" paintOrder="stroke" style={{ fill: groupColor(toothGroup(fdi)), stroke: HALO, fontVariantNumeric: 'tabular-nums' }}>
                  {fdi}
                </text>
                {s.overlays.slice(0, 2).map((o, i) => (
                  <rect key={o.id} x={x - 18} y={up ? box.ly - 26 - i * 9 : box.ly + 20 + i * 9} width="36" height="6" rx="3" fill={colors.get(o.id) ?? '#64748b'} />
                ))}
              </g>
            )
          })}
          {bars.map(({ bar, teeth }) => (
            <g key={`bar${bar.id}`} data-bar-line={bar.id}>
              <polyline points={barPoints(teeth)} fill="none" stroke="#ffffff" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={barPoints(teeth)} fill="none" stroke={colors.get(bar.id) ?? '#64748b'} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
          {/* The ticks last: on top of everything, inside the arch. */}
          {chart.all.map(badge)}
          {debug && (['upper', 'lower'] as const).map(arch => (
            <polyline key={`r${arch}`} data-debug={`ridge-${arch}`} points={layout.ridge[arch].map(([x, y]) => `${mx(x)},${y}`).join(' ')}
              fill="none" stroke="#dc2626" strokeWidth="3" strokeDasharray="10 6" />
          ))}
          {debug && chart.all.map(fdi => {
            const box = layout.teeth[String(fdi)]
            if (!box) return null
            return (
              <g key={`d${fdi}`} data-debug={fdi}>
                <line x1={mx(box.cx)} y1={box.cy} x2={mx(box.lx)} y2={box.ly} stroke="#16a34a" strokeWidth="2" />
                <circle cx={mx(box.cx)} cy={box.cy} r="7" fill="#2563eb" stroke="#ffffff" strokeWidth="2" />
                <circle cx={mx(box.lx)} cy={box.ly} r="6" fill="#16a34a" stroke="#ffffff" strokeWidth="2" />
                <rect x={mx(box.lx) - 22} y={box.ly - 16} width="44" height="32" fill="none" stroke="#16a34a" strokeWidth="1.5" />
              </g>
            )
          })}
        </svg>

        <div role="group" aria-label={words?.upperJaw ?? t('wizard.upperJaw')}>{chart.upper.map(renderButton)}</div>
        <div role="group" aria-label={words?.lowerJaw ?? t('wizard.lowerJaw')}>{chart.lower.map(renderButton)}</div>

        {/* Over the buttons, only the bar's line itself takes a press: Edit bar. */}
        {onBar && !readOnly && !disabled && bars.length > 0 && (
          <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full">
            {bars.map(({ bar, teeth }) => (
              <polyline key={bar.id} points={barPoints(teeth)} fill="none" stroke="transparent" strokeWidth="24" strokeLinecap="round"
                style={{ pointerEvents: 'stroke', cursor: 'pointer' }} data-bar-edit={bar.id} onClick={() => onBar(bar.id)}>
                <title>{t('framework.mapLine', { teeth: teethLabel(teethOf(bar)) })}</title>
              </polyline>
            ))}
          </svg>
        )}

        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold" style={{ color: MAP_TEXT }} aria-hidden="true">
          {mirror ? sides?.left ?? t('caseChart.left') : sides?.right ?? t('caseChart.right')}
        </span>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold" style={{ color: MAP_TEXT }} aria-hidden="true">
          {mirror ? sides?.right ?? t('caseChart.right') : sides?.left ?? t('caseChart.left')}
        </span>
      </div>)}
      {!noGroupLegend && <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm" aria-label={t('mouthMap.legend')}>
        {groups.map(g => (
          <li key={g} className="flex items-center gap-1.5" style={{ color: MAP_TEXT }}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: groupColor(g) }} aria-hidden="true" />
            {t(GROUP_KEY[g])}
          </li>
        ))}
      </ul>}
    </div>
  )

  // A function per tooth, not a component: a component declared in here would
  // be a new type each render, remounting the buttons and losing focus.
  function renderButton(fdi: number) {
    const box = layout.teeth[String(fdi)]
    if (!box) return null
    const s = model.get(fdi)!
    const left = mirror ? W - box.x - box.w : box.x
    const clip = `polygon(${box.poly.map(([u, v]) => `${((mirror ? 1 - u : u) * 100).toFixed(1)}% ${(v * 100).toFixed(1)}%`).join(', ')})`
    const planned = layer?.marks.get(fdi)
    const before = historyLabel(earlier(fdi) ?? undefined)
    const label = words ? [words.tooth(fdi), planned ? (planned.mark === 'extraction' ? words.extraction : words.planned) : null].filter(Boolean).join(', ') : [
      toothLabel(fdi, s, selection.includes(fdi)),
      planned ? (planned.mark === 'extraction' ? t('plan.mapExtraction') : t('plan.mapPlanned')) : null,
      before,
    ].filter(Boolean).join(', ')
    const props = toothProps(fdi)
    return (
      <button
        key={fdi}
        type="button"
        {...props}
        {...(readOnly ? { tabIndex: -1, disabled: true } : {})}
        aria-pressed={readOnly ? undefined : selection.includes(fdi)}
        aria-label={label}
        title={label}
        onPointerEnter={() => setHover(fdi)}
        onPointerLeave={() => setHover(h => (h === fdi ? null : h))}
        onFocus={e => { props.onFocus(); setFocusRing(e.currentTarget.matches(':focus-visible') ? fdi : null) }}
        onBlur={() => setFocusRing(f => (f === fdi ? null : f))}
        className="absolute cursor-pointer outline-none disabled:cursor-default"
        style={{
          left: pctX(left), top: pctY(box.y), width: pctX(box.w), height: pctY(box.h),
          clipPath: clip, WebkitClipPath: clip, touchAction, background: 'transparent',
        }}
      />
    )
  }
}
