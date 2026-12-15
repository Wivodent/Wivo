/**
 * Overview v2's parts (Kevin 2026-12-15, docs/design/2026-look/overview-v2):
 * the KPI tile with its small picture, the cards, the Production pipeline,
 * the bottom strip's parts, and the small charts. Every picture is drawn from
 * real numbers (lib/overviewSeries) or not at all; an illustration is shown
 * only when its image is in the app (assets/illustrations), never a broken image.
 */
import type { ComponentType, CSSProperties, ReactNode } from 'react'
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, CheckCircle2, Check } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Pipeline } from '../../lib/overviewSeries'
import { t } from '@/lib/i18n'

// ─── Illustrations ────────────────────────────────────────────────────────
// Globbed, not imported: an image that is not in the folder is simply absent
// (the build does not fail, the page shows nothing in its place). Only the
// Overview's own two: the folder's other illustrations (empty states, Settings
// tiles, status screens) are not used by any page yet.
const ART = import.meta.glob('../../assets/illustrations/{calendar,tooth}.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

/** The URL of the Overview's illustration (calendar, tooth), or undefined while it is not there. */
export const artUrl = (name: OverviewArt): string | undefined => ART[`../../assets/illustrations/${name}.webp`]

type OverviewArt = 'calendar' | 'tooth'

export function Illustration({ name, className = '' }: { name: OverviewArt; className?: string }) {
  const url = artUrl(name)
  if (!url) return null
  // Decoration: the text beside it says the same.
  return <img src={url} alt="" aria-hidden="true" draggable={false} className={`pointer-events-none select-none ${className}`} data-illustration={name} />
}

// ─── Small charts ─────────────────────────────────────────────────────────

/**
 * A smooth path through points, in the SVG's own units: monotone cubic
 * (Fritsch–Carlson), so between two points the curve never goes above the
 * higher or below the lower one. A count of 0 stays on the baseline, never
 * dips under it, and a peak is never drawn higher than its number.
 */
export function smoothPath(pts: [number, number][]): string {
  const n = pts.length
  if (n === 0) return ''
  const f = (v: number) => (Math.round(v * 10) / 10).toString()
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`
  if (n === 1) return d
  const h = pts.slice(1).map((p, i) => p[0] - pts[i][0])
  const s = pts.slice(1).map((p, i) => (h[i] ? (p[1] - pts[i][1]) / h[i] : 0))
  const m = pts.map((_, i) => {
    if (i === 0) return s[0]
    if (i === n - 1) return s[n - 2]
    const a = s[i - 1], b = s[i]
    if (a * b <= 0) return 0
    const t = (a * h[i] + b * h[i - 1]) / (h[i - 1] + h[i])
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.5 * Math.abs(t))
  })
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], k = h[i] / 3
    d += ` C${f(x0 + k)},${f(y0 + m[i] * k)} ${f(x1 - k)},${f(y1 - m[i + 1] * k)} ${f(x1)},${f(y1)}`
  }
  return d
}

/** Bars, one per value (the Jobs total tile: jobs per week). */
export function MiniBars({ values, label, color = 'rgb(var(--c-badge))' }: { values: number[]; label: string; color?: string }) {
  const max = Math.max(1, ...values)
  const w = 100 / values.length
  return (
    <svg viewBox="0 0 100 48" preserveAspectRatio="none" className="h-12 w-full" role="img" aria-label={label} data-mini-bars>
      <title>{label}</title>
      {values.map((v, i) => {
        const h = v === 0 ? 1.5 : Math.max(3, (v / max) * 46)
        return <rect key={i} x={i * w + w * 0.18} y={48 - h} width={w * 0.64} height={h} rx={1.2} fill={color} opacity={i === values.length - 1 ? 1 : 0.55} />
      })}
    </svg>
  )
}

/** A line with a soft area under it (the Outstanding tile). */
export function MiniLine({ values, label, color = 'rgb(var(--c-late-ink))' }: { values: number[]; label: string; color?: string }) {
  const max = Math.max(...values), min = Math.min(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * 100, 42 - ((v - min) / span) * 36] as [number, number])
  const line = smoothPath(pts)
  const id = `ml-${label.length}-${values.length}`
  return (
    <svg viewBox="0 0 100 48" preserveAspectRatio="none" className="h-12 w-full overflow-visible" role="img" aria-label={label} data-mini-line>
      <title>{label}</title>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L100,48 L0,48 Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  )
}

// ─── The KPI tile ─────────────────────────────────────────────────────────

/** A week-on-week change with a coloured arrow; the words when nothing changed. */
export function Trend({ delta, label }: { delta: number; label: string }) {
  if (delta === 0) return <p className="type-sub text-ink-muted">{t('overview.noChange')} {label}</p>
  const up = delta > 0
  // Inline, so a long period ("vs the previous 30 days") wraps under the number instead of being cut.
  return (
    <p className="type-sub min-w-0">
      {up ? <ArrowUp size={12} className="mr-1 inline-block align-[-1px] text-ok" aria-hidden="true" /> : <ArrowDown size={12} className="mr-1 inline-block align-[-1px] text-late" aria-hidden="true" />}
      <span className={`font-semibold tabular-nums ${up ? 'text-ok' : 'text-late'}`}>{Math.abs(delta)}</span>{' '}
      <span className="text-ink-muted">{label}</span>
    </p>
  )
}

/** "All clear" with a check, in the ok colour. */
export function AllClear() {
  return (
    <p className="type-sub flex items-center gap-1 font-semibold text-ok">
      <Check size={13} aria-hidden="true" />{t('overview.allClear')}
    </p>
  )
}

/**
 * Overview v2's KPI tile (10-kpi-tiles): the icon in a tinted circle, the
 * title with its scope chip, the big number in tabular figures, the lines
 * under it, and a small picture top right beside the title and the number
 * (only where the tile has room for it: .kpi-tile's container query, which
 * also keeps the title and the number clear of it).
 */
export function KpiTile({ icon: Icon, tint, label, scope, value, children, visual }: {
  icon: LucideIcon | ComponentType<{ size?: number; style?: CSSProperties }>
  /** The icon's colour (a CSS colour). */
  tint: string
  label: string
  scope?: string
  value: string
  children?: ReactNode
  visual?: ReactNode
}) {
  return (
    <div className="card kpi-tile relative h-full overflow-hidden p-5" data-kpi-tile>
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `color-mix(in srgb, ${tint} 14%, transparent)` }}>
          <Icon size={20} style={{ color: tint }} />
        </span>
        <div className="relative z-[1] min-w-0 flex-1">
          {/* The title wraps rather than being cut: at 1280 px four tiles leave a title about 100 px. */}
          <div className={`kpi-head flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 ${visual ? 'kpi-beside' : ''}`}>
            <span className="type-label text-ink leading-snug [overflow-wrap:anywhere]">{label}</span>
            {scope && <span className="type-meta flex-shrink-0 rounded-full bg-bg-sidebar px-2 py-0.5 text-ink-muted">{scope}</span>}
          </div>
          <p className={`type-kpi kpi-number mt-1.5 text-ink whitespace-nowrap ${visual ? 'kpi-beside' : ''}`} data-kpi-value>{value}</p>
          <div className="mt-1.5 space-y-0.5">{children}</div>
        </div>
      </div>
      {visual && <div className="kpi-visual pointer-events-none absolute right-5 top-[18px] h-14 w-[92px]">{visual}</div>}
    </div>
  )
}

// ─── A card ───────────────────────────────────────────────────────────────

export function Panel({ title, icon: Icon, children, onMore, moreLabel, className = '', data }: {
  title: string
  icon?: LucideIcon
  children: ReactNode
  onMore?: () => void
  moreLabel?: string
  className?: string
  data?: string
}) {
  return (
    // A card of Overview v2 (15-17): an icon and the title in sentence case, its link on the right.
    <section className={`card rounded-panel flex flex-col px-6 py-5 ${className}`} data-overview-panel={data}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="type-card flex items-center gap-2.5 text-ink">
          {Icon && <Icon size={19} className="text-ink-soft" aria-hidden="true" />}
          {title}
        </h3>
        {onMore && (
          <button onClick={onMore}
            className="flex items-center gap-1 text-[13px] font-semibold text-accent hover:gap-1.5 transition-all motion-reduce:transition-none">
            {moreLabel}
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

// ─── Production ───────────────────────────────────────────────────────────

/**
 * The Production card (Kevin 2026-12-15): the clinic's own steps in their
 * order as connected steps, each with its open jobs and a small bar; the
 * busiest step highlighted, a step with overdue jobs in red, the done jobs
 * as one number at the end. A step opens the Jobs board filtered to it.
 */
export function ProductionCard({ pipeline, onOpenStep, onOpenDone, onMore }: {
  pipeline: Pipeline
  /** Absent: the board is not this person's or clinic's, and the steps are not buttons. */
  onOpenStep?: (key: string) => void
  onOpenDone?: () => void
  onMore?: () => void
}) {
  const max = Math.max(1, ...pipeline.steps.map(s => s.count))
  const open = pipeline.steps.reduce((n, s) => n + s.count, 0)
  return (
    <section className="card rounded-panel px-6 py-5" data-production>
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="type-card text-ink">{t('overview.production')}</h2>
          <p className="type-sub text-ink-muted">{t('overview.productionSub', { n: open })}</p>
        </div>
        {onMore && (
          <button onClick={onMore} className="flex items-center gap-1 text-[13px] font-semibold text-accent hover:gap-1.5 transition-all motion-reduce:transition-none">
            {t('overview.seeAllJobs')}<ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <ol className="flex items-stretch gap-0 overflow-x-auto pb-1" data-production-steps>
        {pipeline.steps.map((s, i) => {
          const busiest = s.key === pipeline.busiest
          const late = s.overdue > 0
          const name = [t('overview.stepOpen', { label: s.label, n: s.count }), late ? t('overview.overdueCount', { n: s.overdue }) : null].filter(Boolean).join(', ')
          const body = (
            <>
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ backgroundColor: s.hex }} aria-hidden="true" />
                <span className={`type-label truncate ${busiest ? 'text-seg-ink' : 'text-ink'}`}>{s.label}</span>
              </span>
              <span className="mt-1 flex items-baseline gap-2">
                <span className={`text-[26px] font-extrabold leading-none tabular-nums ${busiest ? 'text-seg-ink' : late ? 'text-late' : 'text-ink'}`}>{s.count}</span>
                {late && (
                  <span className="type-meta inline-flex items-center gap-0.5 rounded-full bg-late px-1.5 py-0.5 text-white" data-step-late>
                    <AlertTriangle size={10} aria-hidden="true" />{t('overview.overdueCount', { n: s.overdue })}
                  </span>
                )}
              </span>
              <span className={`mt-2 block h-1.5 w-full overflow-hidden rounded-full ${busiest ? 'bg-white/20' : 'bg-ink/[0.08]'}`} aria-hidden="true">
                <span className="block h-full rounded-full" style={{ width: `${(s.count / max) * 100}%`, backgroundColor: busiest ? 'rgb(255 255 255 / 0.85)' : s.hex }} />
              </span>
            </>
          )
          const box = `flex min-w-[118px] flex-1 flex-col rounded-2xl border px-3.5 py-3 text-left transition-colors ${
            busiest ? 'bg-seg border-seg' : 'bg-bg-card'
          } ${late ? 'border-late ring-1 ring-late' : busiest ? '' : 'border-line'}`
          return (
            <li key={s.key} className="flex min-w-0 flex-1 items-center" data-step={s.key} data-step-busiest={busiest ? '' : undefined}>
              {onOpenStep
                ? <button type="button" onClick={() => onOpenStep(s.key)} aria-label={name} className={`${box} hover:shadow-card-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seg`}>{body}</button>
                : <div className={box} aria-label={name}>{body}</div>}
              {/* The connector to the next step (or to Done). */}
              <span className="mx-1 flex flex-shrink-0 items-center text-ink-muted" aria-hidden="true">
                <span className="h-0.5 w-2.5 rounded-full bg-ink/20" />
                <ArrowRight size={12} className={i === pipeline.steps.length - 1 ? 'text-ok' : ''} />
              </span>
            </li>
          )
        })}
        <li className="flex flex-shrink-0 items-center" data-step-done>
          {(() => {
            const body = (
              <>
                <CheckCircle2 size={20} className="text-ok" aria-hidden="true" />
                <span className="text-[15px] font-bold text-ink tabular-nums whitespace-nowrap">{t('overview.done', { value: pipeline.done })}</span>
              </>
            )
            const cls = 'flex h-full items-center gap-2 rounded-2xl border border-line bg-bg-card px-4 py-3'
            return onOpenDone
              ? <button type="button" onClick={onOpenDone} className={`${cls} hover:shadow-card-hover`}>{body}</button>
              : <div className={cls}>{body}</div>
          })()}
        </li>
      </ol>
    </section>
  )
}

// ─── The bottom strip ─────────────────────────────────────────────────────

export function StripPart({ icon: Icon, label, value, sub, children }: {
  icon: LucideIcon; label: string; value: string; sub: string; children?: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 first:pl-0">
      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-bg-sidebar">
        <Icon size={18} className="text-ink-soft" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="type-meta text-ink-muted">{label}</p>
        <p className="text-[14px] font-bold text-ink truncate" title={value}>{value}</p>
        {/* Under the value, not beside it: beside, a quarter of a 1280 px window cut the value to "11 j…". */}
        {children}
        <p className="type-meta font-normal text-ink-muted truncate">{sub}</p>
      </div>
    </div>
  )
}

/** Two parts of one bar: in progress against done (the strip's In production). */
export function SplitBar({ a, b, label }: { a: number; b: number; label: string }) {
  const total = a + b
  if (total === 0) return null
  return (
    <span className="my-1 flex h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-ink/[0.08]" role="img" aria-label={label} title={label} data-split-bar>
      <span className="h-full" style={{ width: `${(a / total) * 100}%`, backgroundColor: 'rgb(var(--c-progress))' }} />
      <span className="h-full" style={{ width: `${(b / total) * 100}%`, backgroundColor: 'rgb(var(--c-ok-ink) / 0.35)' }} />
    </span>
  )
}
