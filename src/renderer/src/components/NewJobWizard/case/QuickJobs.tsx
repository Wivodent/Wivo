/**
 * Quick jobs (must-have 7): one click fills a common case, for one jaw or
 * both, and every item it makes stays editable. All-on-4 and All-on-6 are a
 * multi-unit bar on four / six implants.
 *
 * A grid of tiles (docs/WORK-STEPS-PLAN.md §13, A1): each says what it makes
 * in a line. A job made for a jaw has Upper / Lower / Both inside its tile;
 * a job that goes on marked teeth (a partial denture, a surgical guide, a
 * wax-up) is one button, for the teeth selected on the chart.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { X, Zap } from 'lucide-react'
import {
  QUICK_JOBS, quickJobSteps, quickJobNeedsTeeth, quickJobAsks, quickJobArches, type Arch, type QuickJob,
} from '@shared/case'
import type { MessageKey } from '@shared/i18n'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import type { CaseEditor } from './useCaseEditor'
import { Layer } from '../../ui/Layer'

const QUICK: Record<QuickJob, { icon: IconKey; key: MessageKey; hint: MessageKey }> = {
  all_on_4: { icon: 'bar', key: 'quickJob.allOn4', hint: 'quickJob.hint.all_on_4' },
  all_on_6: { icon: 'bar', key: 'quickJob.allOn6', hint: 'quickJob.hint.all_on_6' },
  full_denture: { icon: 'denture_full', key: 'case.r.denture_full', hint: 'quickJob.hint.full_denture' },
  partial_denture: { icon: 'denture_partial', key: 'case.r.denture_partial', hint: 'quickJob.hint.partial_denture' },
  night_guard: { icon: 'guard', key: 'case.r.night_guard', hint: 'quickJob.hint.night_guard' },
  splint: { icon: 'guard', key: 'case.r.splint', hint: 'quickJob.hint.splint' },
  surgical_guide: { icon: 'surgical_guide', key: 'case.r.surgical_guide', hint: 'quickJob.hint.surgical_guide' },
  wax_up: { icon: 'wax_up', key: 'case.r.wax_up', hint: 'quickJob.hint.wax_up' },
  tray: { icon: 'tray', key: 'case.r.tray', hint: 'quickJob.hint.tray' },
  smile_design: { icon: 'veneer', key: 'case.r.smile_design', hint: 'quickJob.hint.smile_design' },
}

const JAWS: { arches: Arch[]; key: MessageKey; title: MessageKey }[] = [
  { arches: ['upper'], key: 'quickJob.upper', title: 'wizard.upperJaw' },
  { arches: ['lower'], key: 'quickJob.lower', title: 'wizard.lowerJaw' },
  { arches: ['upper', 'lower'], key: 'quickJob.both', title: 'wizard.bothJaws' },
]

const TILE = 'rounded-xl border border-ink-faint/40 bg-bg-card p-3'

/**
 * The icon, the name and the hint: the top of every tile. Inside a button it
 * is plain text; on a jaw tile the name is the tile's heading.
 */
function TileHead({ job, headingId }: { job: QuickJob; headingId?: string }) {
  const Wrap = headingId ? 'div' : 'span'
  const Name = headingId ? 'h4' : 'span'
  return (
    <Wrap className="flex items-start gap-2.5 min-w-0 text-left">
      <span className="w-9 h-9 rounded-lg bg-accent/10 text-accent flex items-center justify-center flex-shrink-0" aria-hidden="true">
        <WivoIcon name={QUICK[job].icon} size={20} />
      </span>
      <span className="min-w-0 flex flex-col">
        <Name id={headingId} className="text-[15px] font-semibold text-ink leading-tight">{t(QUICK[job].key)}</Name>
        <span className="text-sm text-ink-muted leading-snug">{t(QUICK[job].hint)}</span>
      </span>
    </Wrap>
  )
}

/**
 * @param showTitle The section's heading. Off where the screen already titles
 * the section (the desktop's SectionCard); the phone and the Network form keep it.
 */
export function QuickJobs({ editor, showTitle = true, onApplied }: {
  editor: CaseEditor
  showTitle?: boolean
  /** After a quick job is made (the popover closes). */
  onApplied?: () => void
}) {
  const baseId = useId()
  const run = (job: QuickJob, arches: Arch[]) => {
    editor.applyMany(quickJobSteps(job, arches, editor.selection, editor.kase.missing, editor.chart.row))
    onApplied?.()
  }

  return (
    <div className="flex flex-col gap-2">
      {showTitle && <h3 className="text-base font-bold text-ink">{t('quickJob.title')}</h3>}
      <ul className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))]" aria-label={t('quickJob.title')}>
        {QUICK_JOBS.map(job => {
          if (quickJobAsks(job) === 'teeth') {
            const arches = quickJobArches(job, editor.selection, editor.kase.missing)
            const blocked = arches.length === 0
            return (
              <li key={job} className="flex" data-quick-job={job}>
                <button type="button" disabled={blocked}
                  title={blocked ? t(quickJobNeedsTeeth(job) ? 'quickJob.needsTeeth' : 'quickJob.selectTeeth') : undefined}
                  onClick={() => run(job, arches)}
                  className={`${TILE} w-full min-h-[64px] flex items-center hover:border-accent disabled:opacity-50 disabled:hover:border-ink-faint/40 ${FOCUS_RING}`}>
                  <TileHead job={job} />
                </button>
              </li>
            )
          }
          const headingId = `${baseId}-${job}`
          return (
            <li key={job} className={`${TILE} flex flex-col gap-2`} data-quick-job={job}>
              <TileHead job={job} headingId={headingId} />
              <div role="group" aria-labelledby={headingId} className="flex gap-1.5">
                {JAWS.map(j => (
                  <button key={j.key} type="button" title={t(j.title)} onClick={() => run(job, j.arches)}
                    className={`flex-1 min-h-[44px] px-2 rounded-lg border border-ink-faint/40 text-sm font-semibold text-ink-soft hover:text-ink hover:border-accent hover:bg-accent/5 whitespace-nowrap ${FOCUS_RING}`}>
                    {t(j.key)}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * "Quick jobs" at the foot of the brush rail (bolt icon): the tiles open in a
 * popover beside the rail on the desktop, in a sheet from the bottom on the
 * phone (`sheet`). Escape, a press outside or a quick job made closes it, and
 * focus goes back to the button.
 */
export function QuickJobsButton({ editor, vertical = true, sheet = false }: { editor: CaseEditor; vertical?: boolean; sheet?: boolean }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const close = () => { setOpen(false); requestAnimationFrame(() => btn.current?.focus()) }

  useEffect(() => {
    if (!open) return
    panel.current?.querySelector<HTMLElement>('[data-quick-job] button:not([disabled])')?.focus()
    const away = (e: PointerEvent) => {
      const el = e.target as Node
      if (!panel.current?.contains(el) && !btn.current?.contains(el)) setOpen(false)
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [open])

  const at = btn.current?.getBoundingClientRect()
  const W = 600
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight
  const place = sheet || !at ? undefined : {
    left: Math.max(8, Math.min(vertical ? at.right + 8 : at.left, vw - W - 8)),
    top: Math.max(8, Math.min(vertical ? at.top - 200 : at.bottom + 8, vh - 520)),
    width: Math.min(W, vw - 16),
  }

  return (
    <>
      <button ref={btn} type="button" aria-haspopup="dialog" aria-expanded={open} title={t('quickJob.title')}
        onClick={() => setOpen(o => !o)}
        className={`flex flex-col items-center justify-center gap-0.5 rounded-xl ${vertical ? 'w-[72px] h-[64px]' : 'min-w-[72px] h-[60px]'} text-[11px] font-semibold leading-tight text-center outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          open ? 'bg-accent text-white' : 'text-ink-soft hover:bg-bg-sidebar hover:text-ink'}`}>
        <Zap size={22} aria-hidden="true" />
        <span className="px-0.5">{t('quickJob.title')}</span>
      </button>
      {open && (
        <Layer>
          <div ref={panel} role="dialog" aria-modal="false" aria-labelledby={titleId}
            onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }}
            className={sheet
              ? 'fixed inset-x-0 bottom-0 z-modal card rounded-b-none p-4 shadow-panel max-h-[80vh] overflow-y-auto flex flex-col gap-3'
              : 'fixed z-modal card p-4 shadow-panel max-h-[70vh] overflow-y-auto flex flex-col gap-3'}
            style={place}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id={titleId} className="type-card text-ink">{t('quickJob.title')}</h3>
                <p className="text-sm text-ink-muted">{t('quickJob.sub')}</p>
              </div>
              <button type="button" onClick={close} aria-label={t('network.close')}
                className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink ${FOCUS_RING}`}>
                <X size={18} />
              </button>
            </div>
            <QuickJobs editor={editor} showTitle={false} onApplied={close} />
          </div>
        </Layer>
      )}
    </>
  )
}
