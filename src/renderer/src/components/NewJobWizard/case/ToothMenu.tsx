/**
 * The tooth menu: right-click, a long press, or the context-menu key on a
 * tooth. It acts on the selection when the tooth is in it, otherwise on that
 * tooth alone.
 *
 * A tooth that already belongs to an item (Kevin, 2026-11-30) shows that
 * item's own actions FIRST: "Implant on this tooth" and Pontic (an implant
 * bridge or a bar: the implant first), Missing, the work type's options as
 * toggles (e.g. "Titanium mesh"), Remove from item, Copy from…; then a
 * divider and "Change to…" with the restoration types; then Edit and Remove
 * this item.
 * A tooth without an item: Missing first (2.4.2), then what to make of it.
 *
 * Selecting (2.4.1, Kevin 2026-12-02): "Add to selection" (a tooth not
 * selected yet), "Select from here to…" (the next click ends the range, along
 * the jaw) and "Select whole arch". First on a tooth without an item; after
 * the item's own actions on a tooth in one.
 *
 * The patient's history (caseHistory, Kevin 2026-12-03): with a linked
 * patient, the tooth's history comes first, newest first: "Crown · e.max ·
 * 14 Oct 2026 · TF-26-0003" (a click opens that job), the history entries
 * (sql/184) and the hand mark. What was recorded, never advice.
 *
 * A real menu (role="menu"): arrows move, Enter chooses, Escape closes and
 * gives focus back to the tooth. "Copy from…" opens in place rather than
 * as a flyout, so it works the same with a finger and a keyboard.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, History, MoveHorizontal, Rows3, SquarePlus } from 'lucide-react'
import {
  JOINED, ownerOf, ponticsOf, implantsOf, teethOf, teethLabel, restorationLabel, shrinkItem,
  type CaseItem, type CaseState, type Restoration,
} from '@shared/case'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { pressOption, type OfferedOptions } from '../production/optionChoice'
import { t } from '@/lib/i18n'
import { Layer } from '../../ui/Layer'
/** How many history lines the menu shows before "+ N more". */
const HISTORY_SHOWN = 4

/** What the menu offers to make, in order, with each one's icon. */
export const MENU_RESTORATIONS: { r: Restoration; icon: IconKey }[] = [
  { r: 'crown', icon: 'crown' }, { r: 'partial_crown', icon: 'partial_crown' }, { r: 'inlay', icon: 'inlay' },
  { r: 'onlay', icon: 'onlay' }, { r: 'veneer', icon: 'veneer' }, { r: 'temporary', icon: 'temporary' },
  { r: 'bridge', icon: 'bridge' }, { r: 'implant_crown', icon: 'implant_crown' }, { r: 'implant_bridge', icon: 'bridge' },
]

export interface ToothMenuActions {
  make: (teeth: number[], r: Restoration) => void
  missing: (teeth: number[]) => void
  togglePontic: (tooth: number) => void
  toggleImplant: (tooth: number) => void
  sameAs: (source: number, teeth: number[]) => void
  edit: (itemId: string) => void
  removeItem: (itemId: string) => void
  clear: (teeth: number[]) => void
  /** The item's work type options (`valikud`) as toggles: what its type offers, and setting them. Absent: none offered. */
  options?: {
    of: (item: CaseItem) => OfferedOptions
    set: (itemId: string, valikud: Record<string, string[]> | undefined) => void
  }
  /** Take these teeth out of the item, the rest of it kept. Absent: "Clear these teeth" does it. */
  removeFromItem?: (itemId: string, teeth: number[]) => void
  /** A 28-tooth chart: show the wisdom teeth for this job. Absent: they show already. */
  showWisdom?: () => void
  /** Selecting from the menu (toothSelection.ts). Absent: no selection entries (a chart that does not select). */
  select?: {
    add: (tooth: number) => void
    from: (tooth: number) => void
    arch: (tooth: number) => void
  }
}

/**
 * Where the menu goes (2.4.2): it always fits the window. Below and right of
 * the point when it fits; else above it (flipped up) or left of it; else
 * against the window's edge. Never taller than the window: past that it
 * scrolls. In the menu's own CSS pixels (the app is zoomed by the text size,
 * see styles/index.css): every length is divided by `zoom` first.
 */
export function placeMenu({ x, y, width, height, vw, vh, zoom = 1, margin = 8 }: {
  x: number; y: number; width: number; height: number; vw: number; vh: number; zoom?: number; margin?: number
}): { left: number; top: number; maxHeight: number } {
  const z = zoom > 0 ? zoom : 1
  const [px, py, w, h] = [x / z, y / z, vw / z, vh / z]
  const maxHeight = Math.max(120, h - 2 * margin)
  const ht = Math.min(height, maxHeight)
  const top = py + ht + margin <= h ? py
    : py - ht >= margin ? Math.min(py - ht, h - ht - margin)
    : Math.max(margin, h - ht - margin)
  const left = px + width + margin <= w ? px
    : px - width >= margin ? Math.min(px - width, w - width - margin)
    : Math.max(margin, w - width - margin)
  return { left, top, maxHeight }
}

/** Pontic and "Implant on this tooth" for one tooth of an item, in the order the menu and the panel show them. */
export function toothToggles(item: CaseItem, tooth: number): { key: 'implant' | 'pontic'; on: boolean }[] {
  const r = item.restoration ?? 'other'
  const out: { key: 'implant' | 'pontic'; on: boolean }[] = []
  if (r === 'implant_bridge' || r === 'bar') out.push({ key: 'implant', on: implantsOf(item).includes(tooth) })
  if (JOINED.has(r)) out.push({ key: 'pontic', on: ponticsOf(item).includes(tooth) })
  return out
}

/** Would taking these teeth out change the item? (A bridge loses teeth only from its ends.) */
export function canTakeOut(kase: CaseState, item: CaseItem, teeth: readonly number[]): boolean {
  const after = shrinkItem(kase, item.id, teeth).items.find(i => i.id === item.id)
  return !after || teethOf(after).length !== teethOf(item).length
}

export function ToothMenu({ kase, tooth, teeth, selected = false, x, y, onClose, actions, history }: {
  kase: CaseState
  tooth: number
  /** The teeth the menu acts on (the selection, or the tooth). */
  teeth: number[]
  /** The tooth is in the selection already: no "Add to selection". */
  selected?: boolean
  x: number
  y: number
  onClose: () => void
  actions: ToothMenuActions
  /** The tooth's history (caseHistory, historyLines), newest first; `onOpenJob` opens a line's job. Absent: no history (no linked patient, no patients.read). */
  history?: { lines: { text: string; jobId: string | null }[]; onOpenJob?: (jobId: string) => void }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [sameOpen, setSameOpen] = useState(false)
  const owner = ownerOf(kase, tooth)
  const single = teeth.length === 1
  // The item's teeth among those the menu acts on: what Missing and Remove from item take.
  const own = owner ? teeth.filter(tt => teethOf(owner).includes(tt)) : []

  /** One source tooth per other item ("16 — Crown, IPS e.max CAD"). */
  const sources = useMemo(() => kase.items
    .filter(i => !teeth.some(tt => teethOf(i).includes(tt)) && teethOf(i).length > 0)
    .map(i => ({ tooth: teethOf(i)[0], label: [restorationLabel(i.restoration ?? 'other'), i.materjal].filter(Boolean).join(', '), teeth: teethLabel(teethOf(i)) })),
  [kase, teeth])

  // Focus the first item; close on a click outside, Escape, a scroll or a resize.
  useEffect(() => {
    // The first action, not a history line (Enter must not open another job by accident).
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([data-history-job]),[role="menuitemcheckbox"]')?.focus()
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const shut = () => onClose()
    window.addEventListener('mousedown', away)
    window.addEventListener('resize', shut)
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('resize', shut) }
  }, [onClose])

  function keyDown(e: React.KeyboardEvent) {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled]),[role="menuitemcheckbox"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus() }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose() }
  }

  const run = (fn: () => void) => () => { fn(); onClose() }
  const W = 260
  // Placed once it is drawn and its height known (placeMenu): flipped up or
  // moved in so it always fits, scrolling past the window's height. Until then
  // it is laid out where it would go but not shown. It used to be kept above
  // `window height - 420` while it is up to twice that tall (and the text
  // size zoom made it taller still), so its lower half, Missing included, was
  // off the screen near the bottom (2.4.2).
  const [place, setPlace] = useState<{ left: number; top: number; maxHeight: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof window === 'undefined') return
    const zoom = el.offsetHeight > 0 ? el.getBoundingClientRect().height / el.offsetHeight : 1
    setPlace(placeMenu({ x, y, width: W, height: el.scrollHeight, vw: window.innerWidth, vh: window.innerHeight, zoom }))
  }, [x, y, sameOpen, teeth])
  const box: React.CSSProperties = place
    ? { left: place.left, top: place.top, width: W, maxHeight: place.maxHeight }
    // Transparent, not hidden: the first item takes focus as it opens.
    : { left: x, top: y, width: W, opacity: 0 }
  const itemCls = 'w-full min-h-[38px] px-3 flex items-center gap-2.5 rounded-lg text-left text-[15px] text-ink hover:bg-bg-sidebar focus:bg-bg-sidebar outline-none disabled:opacity-40 disabled:hover:bg-transparent'
  const divider = <div className="my-1 border-t border-ink-faint/20" role="separator" />
  const tick = (on: boolean) => on && <span className="ml-auto text-accent" aria-hidden="true">✓</span>

  const makeList = MENU_RESTORATIONS.map(m => (
    <button key={m.r} type="button" role="menuitem" className={itemCls} onClick={run(() => actions.make(teeth, m.r))}>
      <WivoIcon name={m.icon} size={18} /> {restorationLabel(m.r)}
      {owner?.restoration === m.r && <span className="ml-auto text-xs text-ink-muted">{t('caseChart.now')}</span>}
    </button>
  ))
  const missingItem = (
    <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.missing(teeth))}>
      <WivoIcon name="missing" size={18} /> {t('case.r.missing')}
    </button>
  )
  const copyFrom = sources.length > 0 && (
    <>
      <button type="button" role="menuitem" aria-expanded={sameOpen} className={itemCls} onClick={() => setSameOpen(o => !o)}>
        {sameOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />} {t('caseChart.copyFrom')}
      </button>
      {sameOpen && sources.map(s => (
        <button key={s.tooth} type="button" role="menuitem" className={`${itemCls} pl-9`} onClick={run(() => actions.sameAs(s.tooth, teeth))}>
          <span className="tabular-nums font-semibold">{s.teeth}</span>
          <span className="min-w-0 break-words text-ink-muted">{s.label}</span>
        </button>
      ))}
    </>
  )
  const selecting = actions.select && (
    <div role="group" aria-label={t('caseChart.selecting')}>
      {!selected && (
        <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.select!.add(tooth))}>
          <SquarePlus size={18} aria-hidden="true" /> {t('caseChart.addToSelection')}
        </button>
      )}
      <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.select!.from(tooth))}>
        <MoveHorizontal size={18} aria-hidden="true" /> {t('caseChart.selectFrom')}
      </button>
      <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.select!.arch(tooth))}>
        <Rows3 size={18} aria-hidden="true" /> {t('caseChart.selectArch')}
      </button>
    </div>
  )
  const lines = history?.lines ?? []
  const earlier = lines.length > 0 && (
    <div role="group" aria-label={t('caseHistory.onTooth', { tooth })} data-tooth-history="">
      <p className="px-3 pt-1 pb-0.5 text-xs font-bold uppercase tracking-wide text-ink-muted flex items-center gap-1.5">
        <History size={13} aria-hidden="true" /> {t('caseHistory.onTooth', { tooth })}
      </p>
      {lines.slice(0, HISTORY_SHOWN).map(({ text, jobId }, i) => {
        const open = history?.onOpenJob
        return open && jobId ? (
          <button key={i} type="button" role="menuitem" className={`${itemCls} min-h-[34px] text-sm`} data-history-job={jobId}
            title={t('caseHistory.openJob')} onClick={run(() => open(jobId))}>
            <span className="min-w-0 flex-1 break-words text-ink-soft">{text}</span>
            <ExternalLink size={14} className="flex-shrink-0 text-ink-muted" aria-hidden="true" />
          </button>
        ) : (
          <p key={i} className="px-3 py-1 text-sm text-ink-soft break-words" data-history-line="">{text}</p>
        )
      })}
      {lines.length > HISTORY_SHOWN && (
        <p className="px-3 pb-1 text-xs text-ink-muted">{t('caseHistory.more', { n: lines.length - HISTORY_SHOWN })}</p>
      )}
      {divider}
    </div>
  )
  const wisdom = actions.showWisdom && (
    <button type="button" role="menuitem" className={itemCls} onClick={run(actions.showWisdom)}>
      {t('caseChart.showWisdom')}
    </button>
  )

  // ── A tooth without an item: what to make of it first (as before). ──
  if (!owner) {
    return (
      <Layer>
        <div ref={ref} role="menu" aria-label={t('caseChart.menuFor', { teeth: teethLabel(teeth) })} onKeyDown={keyDown}
          className="fixed z-modal card p-1.5 shadow-panel overflow-y-auto overscroll-contain" style={box}>
          <p className="px-3 pt-1 pb-1.5 text-sm font-semibold text-ink-muted">{t('caseChart.teethHeading', { teeth: teethLabel(teeth) })}</p>
          {earlier}
          {/* Missing first (2.4.2): the thing most often meant on a tooth with nothing on it yet. */}
          {missingItem}
          {divider}
          {selecting}
          {selecting && divider}
          {makeList}
          {sources.length > 0 && divider}
          {copyFrom}
          <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.clear(teeth))}>
            {t('caseChart.clearTeeth')}
          </button>
          {wisdom}
        </div>
      </Layer>
    )
  }

  // ── A tooth in an item: that item's own actions first. ──
  const options = actions.options?.of(owner) ?? []
  const takeOut = canTakeOut(kase, owner, own)
  return (
    <Layer>
      <div ref={ref} role="menu" aria-label={t('caseChart.menuFor', { teeth: teethLabel(teeth) })} onKeyDown={keyDown}
        className="fixed z-modal card p-1.5 shadow-panel overflow-y-auto overscroll-contain" style={box}>
        <p className="px-3 pt-1 text-sm font-semibold text-ink-muted">{t('caseChart.teethHeading', { teeth: teethLabel(teeth) })}</p>
        <p className="px-3 pb-1.5 text-sm text-ink-soft break-words">{restorationLabel(owner.restoration ?? 'other')} · {teethLabel(teethOf(owner))}</p>
        {earlier}

        {single && toothToggles(owner, tooth).map(x => (
          <button key={x.key} type="button" role="menuitemcheckbox" aria-checked={x.on} className={itemCls}
            onClick={run(() => (x.key === 'implant' ? actions.toggleImplant(tooth) : actions.togglePontic(tooth)))}>
            <WivoIcon name={x.key === 'implant' ? 'implant_crown' : 'pontic'} size={18} />
            {x.key === 'implant' ? t('caseChart.implantHere') : t('icon.pontic')}
            {tick(x.on)}
          </button>
        ))}
        {missingItem}
        {options.flatMap(({ group, chosen, options: list }) => list.map(o => (
          <button key={`${group.key}:${o.id}`} type="button" role="menuitemcheckbox" aria-checked={chosen.includes(o.id)} className={itemCls}
            onClick={run(() => {
              const next = pressOption(owner.valikud, group, o.id)
              actions.options!.set(owner.id, Object.keys(next).length ? next : undefined)
            })}>
            <span className="min-w-0 break-words">{o.nimi}</span>
            {tick(chosen.includes(o.id))}
          </button>
        )))}
        <button type="button" role="menuitem" className={itemCls} disabled={!takeOut}
          title={takeOut ? undefined : t('caseChart.bridgeEndsOnly')}
          onClick={run(() => (actions.removeFromItem ? actions.removeFromItem(owner.id, own) : actions.clear(own)))}>
          {t('caseChart.removeFromItem')}
        </button>
        {copyFrom}
        {selecting && divider}
        {selecting}

        {divider}
        <p className="px-3 pt-1 pb-1 text-xs font-bold uppercase tracking-wide text-ink-muted">{t('caseChart.changeTo')}</p>
        {makeList}

        {divider}
        <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.edit(owner.id))}>
          {t('caseChart.editItem')}
        </button>
        <button type="button" role="menuitem" className={`${itemCls} text-red-700`} onClick={run(() => actions.removeItem(owner.id))}>
          {t('caseChart.removeItem')}
        </button>
        {wisdom}
      </div>
    </Layer>
  )
}
