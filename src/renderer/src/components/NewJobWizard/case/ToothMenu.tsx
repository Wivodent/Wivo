/**
 * The tooth menu: right-click, a long press, or the context-menu key on a
 * tooth. It acts on the selection when the tooth is in it, otherwise on that
 * tooth alone.
 *
 * A real menu (role="menu"): arrows move, Enter chooses, Escape closes and
 * gives focus back to the tooth. "Same as tooth…" opens in place rather than
 * as a flyout, so it works the same with a finger and a keyboard.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  JOINED, ownerOf, ponticsOf, implantsOf, teethOf, teethLabel, restorationLabel,
  type CaseState, type Restoration,
} from '@shared/case'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { t } from '@/lib/i18n'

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
  /** A 28-tooth chart: show the wisdom teeth for this job. Absent: they show already. */
  showWisdom?: () => void
}

export function ToothMenu({ kase, tooth, teeth, x, y, onClose, actions }: {
  kase: CaseState
  tooth: number
  /** The teeth the menu acts on (the selection, or the tooth). */
  teeth: number[]
  x: number
  y: number
  onClose: () => void
  actions: ToothMenuActions
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [sameOpen, setSameOpen] = useState(false)
  const owner = ownerOf(kase, tooth)
  const r = owner?.restoration ?? null
  const single = teeth.length === 1

  /** One source tooth per other item ("16 — Crown, IPS e.max CAD"). */
  const sources = useMemo(() => kase.items
    .filter(i => !teeth.some(tt => teethOf(i).includes(tt)) && teethOf(i).length > 0)
    .map(i => ({ tooth: teethOf(i)[0], label: [restorationLabel(i.restoration ?? 'other'), i.materjal].filter(Boolean).join(', '), teeth: teethLabel(teethOf(i)) })),
  [kase, teeth])

  // Focus the first item; close on a click outside, Escape, a scroll or a resize.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const shut = () => onClose()
    window.addEventListener('mousedown', away)
    window.addEventListener('resize', shut)
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('resize', shut) }
  }, [onClose])

  function keyDown(e: React.KeyboardEvent) {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus() }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose() }
  }

  const run = (fn: () => void) => () => { fn(); onClose() }
  const W = 260
  // Kept on screen; read only in a browser (the menu is also rendered in tests).
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight
  const left = Math.max(8, Math.min(x, vw - W - 8))
  const top = Math.max(8, Math.min(y, vh - 420))
  const itemCls = 'w-full min-h-[38px] px-3 flex items-center gap-2.5 rounded-lg text-left text-[15px] text-ink hover:bg-bg-sidebar focus:bg-bg-sidebar outline-none'

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={t('caseChart.menuFor', { teeth: teethLabel(teeth) })}
      onKeyDown={keyDown}
      className="fixed z-[80] card p-1.5 shadow-panel max-h-[80vh] overflow-y-auto"
      style={{ left, top, width: W }}
    >
      <p className="px-3 pt-1 pb-1.5 text-sm font-semibold text-ink-muted">{t('caseChart.teethHeading', { teeth: teethLabel(teeth) })}</p>
      {MENU_RESTORATIONS.map(m => (
        <button key={m.r} type="button" role="menuitem" className={itemCls} onClick={run(() => actions.make(teeth, m.r))}>
          <WivoIcon name={m.icon} size={18} /> {restorationLabel(m.r)}
        </button>
      ))}
      <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.missing(teeth))}>
        <WivoIcon name="missing" size={18} /> {t('case.r.missing')}
      </button>

      {(single && owner && r && JOINED.has(r)) || (single && owner && (r === 'implant_bridge' || r === 'bar')) || sources.length > 0 || owner ? (
        <div className="my-1 border-t border-ink-faint/20" />
      ) : null}

      {single && owner && r && JOINED.has(r) && (
        <button type="button" role="menuitemcheckbox" aria-checked={ponticsOf(owner).includes(tooth)} className={itemCls}
          onClick={run(() => actions.togglePontic(tooth))}>
          <WivoIcon name="pontic" size={18} /> {t('icon.pontic')}
          {ponticsOf(owner).includes(tooth) && <span className="ml-auto text-accent">✓</span>}
        </button>
      )}
      {single && owner && (r === 'implant_bridge' || r === 'bar') && (
        <button type="button" role="menuitemcheckbox" aria-checked={implantsOf(owner).includes(tooth)} className={itemCls}
          onClick={run(() => actions.toggleImplant(tooth))}>
          <WivoIcon name="implant_crown" size={18} /> {t('caseChart.implantHere')}
          {implantsOf(owner).includes(tooth) && <span className="ml-auto text-accent">✓</span>}
        </button>
      )}

      {sources.length > 0 && (
        <>
          <button type="button" role="menuitem" aria-expanded={sameOpen} className={itemCls} onClick={() => setSameOpen(o => !o)}>
            {sameOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />} {t('caseChart.sameAsTooth')}
          </button>
          {sameOpen && sources.map(s => (
            <button key={s.tooth} type="button" role="menuitem" className={`${itemCls} pl-9`} onClick={run(() => actions.sameAs(s.tooth, teeth))}>
              <span className="tabular-nums font-semibold">{s.teeth}</span>
              <span className="truncate text-ink-muted">{s.label}</span>
            </button>
          ))}
        </>
      )}

      {owner && (
        <>
          <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.edit(owner.id))}>
            {t('caseChart.editItem')}
          </button>
          <button type="button" role="menuitem" className={`${itemCls} text-red-700`} onClick={run(() => actions.removeItem(owner.id))}>
            {t('caseChart.removeItem')}
          </button>
        </>
      )}
      <button type="button" role="menuitem" className={itemCls} onClick={run(() => actions.clear(teeth))}>
        {t('caseChart.clearTeeth')}
      </button>
      {actions.showWisdom && (
        <button type="button" role="menuitem" className={itemCls} onClick={run(actions.showWisdom)}>
          {t('caseChart.showWisdom')}
        </button>
      )}
    </div>
  )
}
