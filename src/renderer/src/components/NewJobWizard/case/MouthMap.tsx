/**
 * The mouth map: the case's tooth chart drawn as both arches, the gum and every
 * tooth from the designer's artwork (lib/mouthMap, scripts/mouth-map.py),
 * each tooth a real button shaped like the tooth.
 *
 * On a tooth:
 *   - the colour of its item as a tint over the enamel (the detail stays);
 *   - a pontic: a lighter tint and a dashed outline;
 *   - missing: a faded ghost of the tooth;
 *   - an implant: a screw mark; screw access (screw-retained): a ring;
 *   - selected: a blue outline and a tick; "editing now": the accent outline;
 *   - an appliance lying over it (a guard, a guide): a bar by its number.
 * FDI numbers around the arches, coloured by group (incisors, canines,
 * premolars, molars), with a small legend. Dentist view mirrors the map.
 * Input as on every case chart (useChartInput).
 */
import { useMemo, useRef } from 'react'
import { Check } from 'lucide-react'
import type { ChartTeeth } from '@shared/case'
import { MAP_LAYOUTS, mapImage, toothGroup, GROUP_COLOR, type ToothGroup } from '@/lib/mouthMap'
import { t } from '@/lib/i18n'
import type { CaseChartProps } from './CaseChart'
import { useChartInput } from './useChartInput'
import { chartModel, connectorColor, toothLabel } from './chartModel'

const SELECTED = '#2563eb'

export function MouthMap({ kase, colors, selection, anchor, activeId, mirror, disabled, onTooth, onSweep, onMenu, chart, readOnly }: CaseChartProps & { chart: ChartTeeth }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const layout = MAP_LAYOUTS[String(chart.layout) as '28' | '32']
  const S = layout.size
  const upperDrawn = mirror ? [...chart.upper].reverse() : chart.upper
  const lowerDrawn = mirror ? [...chart.lower].reverse() : chart.lower
  const model = useMemo(() => chartModel(kase, colors), [kase, colors])
  const { preview, toothProps } = useChartInput({ rootRef, upper: upperDrawn, lower: lowerDrawn, disabled: disabled || readOnly, onTooth, onSweep, onMenu })
  const gum = mapImage(chart.layout, 'gum')
  const mx = (x: number, w = 0) => (mirror ? S - x - w : x)
  const pct = (v: number) => `${(v / S) * 100}%`

  /** Neighbours drawn side by side in an arch, for bridge connectors. */
  const pairs: [number, number][] = []
  for (const row of [chart.upper, chart.lower]) for (let i = 0; i < row.length - 1; i++) pairs.push([row[i], row[i + 1]])

  function renderTooth(fdi: number) {
    const box = layout.teeth[String(fdi)]
    if (!box) return null
    const s = model.get(fdi)!
    const img = mapImage(chart.layout, String(fdi))
    const selected = selection.includes(fdi)
    const previewed = preview.includes(fdi)
    const editing = !!s.owner && s.owner.id === activeId
    const isAnchor = anchor === fdi
    const poly = box.poly.map(([x, y]) => `${(mirror ? 1 - x : x) * 100},${y * 100}`).join(' ')
    const clip = `polygon(${box.poly.map(([x, y]) => `${(mirror ? 1 - x : x) * 100}% ${y * 100}%`).join(', ')})`
    const flip = mirror ? { transform: 'scaleX(-1)' } : undefined
    const label = toothLabel(fdi, s, selected)
    const tint = s.owner && s.color
    const mask = { WebkitMaskImage: `url(${img.src})`, maskImage: `url(${img.src})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' } as React.CSSProperties
    const outline = (stroke: string, width: number, dash?: string, extra = '') => (
      <polygon points={poly} fill="none" style={{ stroke }} strokeWidth={width} strokeDasharray={dash} vectorEffect="non-scaling-stroke"
        strokeLinejoin="round" className={extra} />
    )

    return (
      <div key={fdi} className="group absolute" style={{ left: pct(mx(box.x, box.w)), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}>
        <img src={img.src} srcSet={img.srcSet || undefined} alt="" draggable={false}
          className={`pointer-events-none absolute inset-0 h-full w-full select-none transition-[filter,opacity] duration-100 ${
            s.missing && !s.owner ? 'opacity-25 grayscale' : 'group-hover:brightness-105'}`}
          style={flip} />
        {/* The item's colour over the enamel; the detail shows through (multiply). */}
        {tint && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0"
            style={{ ...mask, ...flip, background: s.color!, mixBlendMode: 'multiply', opacity: s.pontic ? 0.32 : 0.58 }} />
        )}
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          {s.pontic && s.color && outline(s.color, 2.5, '6 4')}
          {s.missing && !s.owner && outline('#64748b', 1.5, '4 4')}
          {!readOnly && outline('rgb(var(--c-accent))', 1.5, undefined, 'opacity-0 group-hover:opacity-60')}
          {(selected || previewed) && outline(SELECTED, 3)}
          {isAnchor && outline('#d97706', 3, '5 3', 'animate-pulse')}
          {editing && outline('rgb(var(--c-accent))', 3.5)}
          {/* Implant: a screw (circle with a slot). Screw access: a ring through the crown. */}
          {s.implant && (
            <g>
              <circle cx="50" cy="50" r="11" fill="#0f172a" stroke="#ffffff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              <path d="M44 50 H56 M50 44 V56" stroke="#ffffff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </g>
          )}
          {s.screw && <circle cx="50" cy="50" r="17" fill="none" stroke="#0f172a" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
        </svg>
        {selected && (
          <span aria-hidden="true" className="pointer-events-none absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full text-white" style={{ background: SELECTED }}>
            <Check size={11} strokeWidth={3} />
          </span>
        )}
        <button
          type="button"
          {...toothProps(fdi)}
          {...(readOnly ? { tabIndex: -1, disabled: true } : {})}
          aria-pressed={readOnly ? undefined : selected}
          aria-label={label}
          title={label}
          className="peer absolute inset-0 cursor-pointer outline-none disabled:cursor-default"
          style={{ clipPath: clip, WebkitClipPath: clip, touchAction: 'none', background: 'transparent' }}
        />
        {/* The focus ring, outside the tooth (the button itself is clipped to it). */}
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"
          className="pointer-events-none absolute -inset-[6%] h-[112%] w-[112%] overflow-visible opacity-0 peer-focus-visible:opacity-100">
          <polygon points={box.poly.map(([x, y]) => `${(((mirror ? 1 - x : x) * 100) + 6) / 1.12},${((y * 100) + 6) / 1.12}`).join(' ')}
            fill="none" style={{ stroke: 'rgb(var(--c-accent))' }} strokeWidth="4" strokeOpacity="0.7" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    )
  }

  const groups: ToothGroup[] = ['incisor', 'canine', 'premolar', 'molar']
  const GROUP_KEY = { incisor: 'mouthMap.incisors', canine: 'mouthMap.canines', premolar: 'mouthMap.premolars', molar: 'mouthMap.molars' } as const

  return (
    <div className="space-y-2">
      <div ref={rootRef} className="relative mx-auto w-full select-none rounded-2xl bg-white" style={{ aspectRatio: '1 / 1', maxWidth: 760 }}>
        <img src={gum.src} srcSet={gum.srcSet || undefined} alt="" draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full select-none" style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
        <div role="group" aria-label={t('wizard.upperJaw')}>{chart.upper.map(renderTooth)}</div>
        <div role="group" aria-label={t('wizard.lowerJaw')}>{chart.lower.map(renderTooth)}</div>
        {/* Numbers, bridge connectors and appliances, over the art. */}
        <svg aria-hidden="true" viewBox={`0 0 ${S} ${S}`} className="pointer-events-none absolute inset-0 h-full w-full">
          {pairs.map(([a, b]) => {
            const c = connectorColor(model, a, b)
            const at = layout.contacts[a < b ? `${a}-${b}` : `${b}-${a}`]
            return c && at ? <circle key={`${a}-${b}`} cx={mx(at[0])} cy={at[1]} r="11" fill={c} stroke="#ffffff" strokeWidth="3" /> : null
          })}
          {chart.all.map(fdi => {
            const box = layout.teeth[String(fdi)]
            if (!box) return null
            const s = model.get(fdi)!
            const x = mx(box.lx)
            return (
              <g key={fdi}>
                <text x={x} y={box.ly} textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="700"
                  fill={GROUP_COLOR[toothGroup(fdi)]} stroke="#ffffff" strokeWidth="6" paintOrder="stroke" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {fdi}
                </text>
                {s.overlays.slice(0, 2).map((o, i) => (
                  <rect key={o.id} x={x - 18} y={box.ly + 20 + i * 9} width="36" height="6" rx="3" fill={colors.get(o.id) ?? '#64748b'} />
                ))}
              </g>
            )
          })}
        </svg>
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500" aria-hidden="true">
          {mirror ? t('caseChart.left') : t('caseChart.right')}
        </span>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500" aria-hidden="true">
          {mirror ? t('caseChart.right') : t('caseChart.left')}
        </span>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm" aria-label={t('mouthMap.legend')}>
        {groups.map(g => (
          <li key={g} className="flex items-center gap-1.5 text-ink-soft">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: GROUP_COLOR[g] }} aria-hidden="true" />
            {t(GROUP_KEY[g])}
          </li>
        ))}
      </ul>
    </div>
  )
}
