/**
 * The case's tooth chart (2D): both arches, every tooth a real button.
 *
 * Built for the case rather than wrapping the job page's picker, because the
 * case needs things that picker does not do: a selection apart from the
 * items, shift-click and sweep ranges, a right-click / long-press menu,
 * pontics and missing teeth, implants with a screw-access mark, an
 * appliance lying over the teeth, and the "editing now" outline. The 3D view
 * is still the existing one (StepCase switches to it).
 *
 * Input:
 *   - pointer: a press and release on one tooth is a click (shift: range,
 *     ctrl / cmd: add or take away); pressing and moving across teeth of one
 *     jaw sweeps a range, applied on release as ONE change (one Undo);
 *   - right-click, or a long press with a finger or pen, opens the menu;
 *   - keyboard: Tab reaches the chart, arrows move along a jaw and Up / Down
 *     to the other, Enter / Space is a click (with Shift: range), the
 *     context-menu key or Shift+F10 opens the menu.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Check } from 'lucide-react'
import {
  UPPER, LOWER, OVERLAY, JOINED, archOf, span, teethOf, ponticsOf, implantsOf, hasScrewAccess,
  restorationLabel, type CaseItem, type CaseState,
} from '@shared/case'
import { t } from '@/lib/i18n'
import type { Mods } from './useCaseEditor'

export interface CaseChartProps {
  kase: CaseState
  colors: Map<string, string>
  selection: readonly number[]
  /** The bridge brush's first tooth, waiting for the second. */
  anchor: number | null
  activeId: string | null
  mirror: boolean
  disabled?: boolean
  onTooth: (tooth: number, mods: Mods) => void
  onSweep: (teeth: number[], start: number) => void
  onMenu: (tooth: number, x: number, y: number) => void
  /** The phone: the chart keeps finger-sized teeth and scrolls sideways (px). */
  minWidth?: number
}

const LONG_PRESS_MS = 500
/** How far the arch bends: px at the last molar. */
const CURVE = 34

export function CaseChart({ kase, colors, selection, anchor, activeId, mirror, disabled, onTooth, onSweep, onMenu, minWidth }: CaseChartProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [focusTooth, setFocusTooth] = useState<number>(11)
  const [preview, setPreview] = useState<number[]>([])
  const press = useRef<{ tooth: number; mods: Mods; sweeping: boolean; long: boolean; timer: number | null; pointerId: number } | null>(null)

  const upper: number[] = mirror ? [...UPPER].reverse() : [...UPPER]
  const lower: number[] = mirror ? [...LOWER].reverse() : [...LOWER]

  /** Per tooth: the restoration it belongs to, the appliances over it. */
  const toothInfo = useMemo(() => {
    const m = new Map<number, { owner: CaseItem | null; overlays: CaseItem[] }>()
    for (const tooth of [...UPPER, ...LOWER]) m.set(tooth, { owner: null, overlays: [] })
    for (const item of kase.items) {
      const over = OVERLAY.has(item.restoration ?? 'other')
      for (const tooth of teethOf(item)) {
        const e = m.get(tooth)
        if (!e) continue
        if (over) e.overlays.push(item)
        else e.owner = item
      }
    }
    return m
  }, [kase])

  // ── Pointer: click, sweep, long press ─────────────────────────────────────
  useEffect(() => {
    const toothAt = (x: number, y: number): number | null => {
      const el = document.elementFromPoint(x, y)?.closest('[data-case-fdi]')
      if (!el || !rootRef.current?.contains(el)) return null
      const n = Number(el.getAttribute('data-case-fdi'))
      return Number.isInteger(n) ? n : null
    }
    const move = (e: PointerEvent) => {
      const p = press.current
      if (!p || e.pointerId !== p.pointerId || p.long) return
      const over = toothAt(e.clientX, e.clientY)
      if (over == null || archOf(over) !== archOf(p.tooth)) return
      if (over !== p.tooth || p.sweeping) {
        if (!p.sweeping && p.timer) { clearTimeout(p.timer); p.timer = null }
        p.sweeping = true
        setPreview(span(p.tooth, over))
      }
    }
    const up = (e: PointerEvent) => {
      const p = press.current
      if (!p || e.pointerId !== p.pointerId) return
      if (p.timer) clearTimeout(p.timer)
      press.current = null
      if (p.long) return
      if (p.sweeping) {
        const over = toothAt(e.clientX, e.clientY)
        const end = over != null && archOf(over) === archOf(p.tooth) ? over : null
        setPreview(prev => {
          const teeth = end != null ? span(p.tooth, end) : prev
          if (teeth.length > 0) onSweep(teeth, p.tooth)
          return []
        })
        return
      }
      onTooth(p.tooth, p.mods)
    }
    const cancel = (e: PointerEvent) => {
      const p = press.current
      if (!p || e.pointerId !== p.pointerId) return
      if (p.timer) clearTimeout(p.timer)
      press.current = null
      setPreview([])
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [onTooth, onSweep])

  function pointerDown(e: React.PointerEvent<HTMLButtonElement>, tooth: number) {
    if (disabled || e.button === 2) return
    if (e.pointerType === 'mouse') e.preventDefault()
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* not captured */ }
    const target = e.currentTarget
    const p = { tooth, mods: { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }, sweeping: false, long: false, timer: null as number | null, pointerId: e.pointerId }
    if (e.pointerType !== 'mouse') {
      p.timer = window.setTimeout(() => {
        p.long = true
        const r = target.getBoundingClientRect()
        onMenu(tooth, r.left + r.width / 2, r.bottom)
      }, LONG_PRESS_MS)
    }
    press.current = p
    setFocusTooth(tooth)
  }

  // ── Keyboard ──────────────────────────────────────────────────────────────
  function focusOn(tooth: number) {
    setFocusTooth(tooth)
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-case-fdi="${tooth}"]`)?.focus()
  }

  function keyDown(e: ReactKeyboardEvent<HTMLButtonElement>, tooth: number) {
    const row = archOf(tooth) === 'upper' ? upper : lower
    const other = archOf(tooth) === 'upper' ? lower : upper
    const i = row.indexOf(tooth)
    if (e.key === 'ArrowRight' && i < row.length - 1) { e.preventDefault(); focusOn(row[i + 1]) }
    else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); focusOn(row[i - 1]) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const toLower = e.key === 'ArrowDown'
      if ((toLower && archOf(tooth) === 'upper') || (!toLower && archOf(tooth) === 'lower')) { e.preventDefault(); focusOn(other[i]) }
    } else if (e.key === 'Home') { e.preventDefault(); focusOn(row[0]) }
    else if (e.key === 'End') { e.preventDefault(); focusOn(row[row.length - 1]) }
    else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      onMenu(tooth, r.left + r.width / 2, r.bottom)
    }
  }

  // ── Drawing ───────────────────────────────────────────────────────────────
  function curveOf(index: number): number {
    const n = (index - 7.5) / 7.5
    return Math.round(CURVE * n * n)
  }

  /** The connector to the right-hand neighbour on screen, when both are in one joined item. */
  function connectorRight(row: number[], idx: number): string | null {
    const a = row[idx]; const b = row[idx + 1]
    if (b == null) return null
    const owner = toothInfo.get(a)?.owner
    if (!owner || !JOINED.has(owner.restoration ?? 'other')) return null
    return toothInfo.get(b)?.owner?.id === owner.id ? colors.get(owner.id) ?? '#64748b' : null
  }

  // A function called per tooth, not a component: a component declared in
  // here would be a new type each render, remounting the buttons and losing
  // keyboard focus after every change.
  function renderTooth(tooth: number, idx: number, row: number[], isUpper: boolean) {
    const info = toothInfo.get(tooth)!
    const owner = info.owner
    const color = owner ? colors.get(owner.id) ?? '#64748b' : null
    const pontic = !!owner && ponticsOf(owner).includes(tooth)
    const missing = kase.missing.includes(tooth)
    const implant = !!owner && implantsOf(owner).includes(tooth)
    const screw = !!owner && hasScrewAccess(owner, tooth)
    const selected = selection.includes(tooth)
    const previewed = preview.includes(tooth)
    const editing = !!owner && owner.id === activeId
    const isAnchor = anchor === tooth
    const curve = curveOf(idx)
    const conn = connectorRight(row, idx)

    const label = [
      t('caseChart.tooth', { tooth }),
      owner ? restorationLabel(owner.restoration ?? 'other') : null,
      owner?.materjal ?? null,
      pontic ? t('icon.pontic') : null,
      missing ? t('case.r.missing') : null,
      implant ? t('caseChart.onImplant') : null,
      ...info.overlays.map(o => restorationLabel(o.restoration ?? 'other')),
      selected ? t('caseChart.selected') : null,
    ].filter(Boolean).join(', ')

    const fill: React.CSSProperties = owner
      ? pontic
        ? { background: `repeating-linear-gradient(135deg, ${color}33 0 5px, ${color}88 5px 7px)`, borderColor: color!, color: '#0f172a' }
        : { background: color!, borderColor: color!, color: '#ffffff' }
      : {}

    return (
      <div key={tooth} className="relative flex flex-col items-center" style={{ transform: `translateY(${isUpper ? curve : -curve}px)` }}>
        {/* Appliances lying over the tooth: a bar on the biting side. */}
        {info.overlays.length > 0 && (
          <div className={`absolute left-1 right-1 flex flex-col gap-0.5 ${isUpper ? '-bottom-3' : '-top-3'}`} aria-hidden="true">
            {info.overlays.slice(0, 2).map(o => (
              <span key={o.id} className="h-1.5 rounded-full" style={{ background: colors.get(o.id) ?? '#64748b' }} />
            ))}
          </div>
        )}
        <button
          type="button"
          data-case-fdi={tooth}
          tabIndex={tooth === focusTooth ? 0 : -1}
          disabled={disabled}
          aria-pressed={selected}
          aria-label={label}
          title={label}
          onPointerDown={e => pointerDown(e, tooth)}
          onClick={e => { if (e.detail === 0) onTooth(tooth, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }) }}
          onContextMenu={e => { e.preventDefault(); if (!disabled) onMenu(tooth, e.clientX, e.clientY) }}
          onKeyDown={e => keyDown(e, tooth)}
          onFocus={() => setFocusTooth(tooth)}
          style={{ touchAction: 'none', ...fill }}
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
          {/* "Editing now": the item open in the editor, outlined in its colour. */}
          {editing && (
            <span aria-hidden="true" className="pointer-events-none absolute -inset-[5px] rounded-[11px] border-2 border-dashed" style={{ borderColor: color! }} />
          )}
          {selected && (
            <span aria-hidden="true" className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-accent text-white flex items-center justify-center">
              <Check size={11} strokeWidth={3} />
            </span>
          )}
          {/* Screw access: a channel through the crown. */}
          {screw && (
            <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 bottom-1 w-2.5 h-2.5 rounded-full border-2 border-white bg-slate-900" />
          )}
        </button>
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
        <span>{mirror ? t('caseChart.left') : t('caseChart.right')}</span>
        <span>{t('wizard.upperJaw')}</span>
        <span>{mirror ? t('caseChart.right') : t('caseChart.left')}</span>
      </div>
      <div role="group" aria-label={t('wizard.upperJaw')} className={rowGrid} style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))', paddingBottom: CURVE + 8 }}>
        {upper.map((tooth, i) => renderTooth(tooth, i, upper, true))}
      </div>
      <div className="border-t border-dashed border-pink-200 my-2" aria-hidden="true" />
      <div role="group" aria-label={t('wizard.lowerJaw')} className={rowGrid} style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))', paddingTop: CURVE + 8 }}>
        {lower.map((tooth, i) => renderTooth(tooth, i, lower, false))}
      </div>
      <div className="flex items-center justify-center text-xs font-semibold text-slate-500 mt-1" aria-hidden="true">
        <span>{t('wizard.lowerJaw')}</span>
      </div>
    </div>
    </div>
  )
}
