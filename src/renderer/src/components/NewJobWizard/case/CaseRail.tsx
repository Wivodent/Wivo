/**
 * The brush rail (item 14): select, then one brush per kind of work. A brush
 * stays on until another is chosen. Keyboard: a toolbar, arrows move, Enter
 * / Space picks; the number keys 1–7 pick from anywhere on the step.
 */
import type { ReactNode } from 'react'
import { MousePointer2 } from 'lucide-react'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { categoryLabel } from '@shared/case'
import { t } from '@/lib/i18n'
import type { Brush } from './useCaseEditor'

export const RAIL: { brush: Brush; icon: IconKey | null }[] = [
  { brush: 'select', icon: null },
  { brush: 'single', icon: 'crown' },
  { brush: 'bridge', icon: 'bridge' },
  { brush: 'implant', icon: 'implant_crown' },
  { brush: 'bar', icon: 'bar' },
  { brush: 'guard', icon: 'guard' },
  { brush: 'denture', icon: 'denture_full' },
]

export const brushLabel = (b: Brush): string => (b === 'select' ? t('caseEditor.select') : categoryLabel(b))

export function CaseRail({ brush, onBrush, vertical = true, footer }: {
  brush: Brush
  onBrush: (b: Brush) => void
  vertical?: boolean
  /** At the foot of the rail, after a divider: Quick jobs. Not one of the brushes the arrows move between. */
  footer?: ReactNode
}) {
  function keyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const keys = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
    if (!keys.includes(e.key) || !(e.target as HTMLElement).closest('[data-brush]')) return
    e.preventDefault()
    const i = RAIL.findIndex(r => r.brush === brush)
    const next = RAIL[(i + (e.key === keys[1] ? 1 : -1) + RAIL.length) % RAIL.length]
    onBrush(next.brush)
    ;(e.currentTarget.querySelector(`[data-brush="${next.brush}"]`) as HTMLElement | null)?.focus()
  }
  return (
    <div role="toolbar" aria-label={t('caseEditor.brushes')} aria-orientation={vertical ? 'vertical' : 'horizontal'} onKeyDown={keyDown}
      className={`flex ${vertical ? 'flex-col' : 'flex-row overflow-x-auto'} gap-1.5 rounded-2xl bg-bg-card border border-ink-faint/25 p-1.5`}>
      {RAIL.map((r, i) => {
        const on = r.brush === brush
        return (
          <button key={r.brush} type="button" data-brush={r.brush} aria-pressed={on} tabIndex={on ? 0 : -1}
            title={`${brushLabel(r.brush)} (${i + 1})`} onClick={() => onBrush(r.brush)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl ${vertical ? 'w-[72px] h-[64px]' : 'min-w-[72px] h-[60px]'} text-[11px] font-semibold leading-tight text-center outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              on ? 'bg-accent text-white' : 'text-ink-soft hover:bg-bg-sidebar hover:text-ink'}`}>
            {r.icon ? <WivoIcon name={r.icon} size={24} /> : <MousePointer2 size={22} aria-hidden="true" />}
            <span className="px-0.5">{brushLabel(r.brush)}</span>
          </button>
        )
      })}
      {footer && (
        <>
          <span aria-hidden="true" className={vertical ? 'h-px mx-1.5 my-0.5 bg-ink-faint/30' : 'w-px my-1.5 mx-0.5 bg-ink-faint/30'} />
          {footer}
        </>
      )}
    </div>
  )
}
