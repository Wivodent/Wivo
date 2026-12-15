/**
 * The job page's Mouth map (test copy, 2026-12-01): the job's case on the
 * mouth map, read only, in a dialog: its items in their colours, bridges and
 * pontics, implants, missing teeth, and each item's kind, teeth, work type,
 * shade, material and note. The same view as a Network order's
 * (CaseMapView). A job made before the case reads the same way
 * (shared/case/legacy). Nothing in it can be changed.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Smile, X } from 'lucide-react'
import { caseOfJob, implantsOf, ponticsOf, teethLabel, type CaseItem } from '@shared/case'
import type { Job } from '@/types/job'
import { useWorkTypes, useToothChart } from '@/stores/useSettings'
import { CaseMapView, type CaseMapRow } from '../Network/CaseMapView'
import { t } from '@/lib/i18n'
import { barRead, barReadText } from './frameworkRead'
import { Layer } from '../ui/Layer'

/** An item's line on the Mouth map. Pure. */
export const jobMapRow = (item: CaseItem): CaseMapRow => jobMapRowIn(item, [])

/** An item's line, with the case's items: what it says about a bar too (docs/PLAN-FRAMEWORK.md §5.5). Pure. */
export function jobMapRowIn(item: CaseItem, items: readonly CaseItem[]): CaseMapRow {
  const shade = item.shade ? [item.shade.base, item.shade.incisal, item.shade.cervical].filter(Boolean).join(' / ') : ''
  const bar = barRead(items, item)
  return {
    type: item.too || null,
    details: [
      bar ? barReadText(bar) : '',
      ponticsOf(item).length > 0 ? t('caseDetails.pontics', { teeth: teethLabel(ponticsOf(item)) }) : '',
      implantsOf(item).length > 0 ? t('caseDetails.implants', { teeth: teethLabel(implantsOf(item)) }) : '',
      shade ? t('caseDetails.shade', { shade }) : '',
      item.materjal ?? '',
    ],
    note: item.note ?? null,
  }
}

/**
 * A button that looks like one in every theme (Kevin, 2026-12-01): an outline
 * and a fill, never bare text. On the job page's own background since the 2026
 * look (03), so the page's button (.btn-on-page), as Print beside it.
 */
export const MOUTH_MAP_BUTTON = 'btn-on-page h-10 rounded-xl px-4'

export function JobMouthMapButton({ job }: { job: Pick<Job, 'work_items' | 'too' | 'hambad'> & { case_meta?: Job['case_meta'] } }) {
  const { types } = useWorkTypes()
  const toothChart = useToothChart()
  const [open, setOpen] = useState(false)
  const kase = useMemo(() => caseOfJob(job, types), [job, types])
  if (kase.items.length === 0 && kase.missing.length === 0) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={MOUTH_MAP_BUTTON}>
        <Smile size={15} aria-hidden="true" />
        {t('jobDetail.mouthMap')}
      </button>
      {open && (
        <MouthMapDialog onClose={() => setOpen(false)}>
          <CaseMapView kase={kase} toothChart={toothChart} title={t('jobDetail.mouthMap')} card={false} row={item => jobMapRowIn(item, kase.items)} noGroupLegend fill />
        </MouthMapDialog>
      )}
    </>
  )
}

/** The dialog: the window's height less the margin, a column on a phone, map and items side by side from lg. */
export const MOUTH_MAP_DIALOG =
  'card relative flex w-full flex-col overflow-y-auto p-4 shadow-panel h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-2rem)] lg:h-[calc(100dvh-4rem)]'
/** The map is 962 x 1296 (lib/mouthMap): at the dialog's height it is ~0.7 of it wide; 60% of the dialog. */
export const MOUTH_MAP_DIALOG_MAX_WIDTH = 'min(1280px, calc((100dvh - 4rem) * 1.2))'

function MouthMapDialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => { back?.focus?.() }
  }, [])
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/30 p-2 sm:p-4 lg:p-8" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
        {/* As tall as the window allows, always (Kevin, 2026-12-02): the map fits
            itself to the height of this box, so the box may not take the height of
            what is in it. Wide enough for the map at that height to be ~60% of it. */}
        <div ref={ref} role="dialog" aria-modal="true" aria-label={t('jobDetail.mouthMap')}
          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}
          style={{ maxWidth: MOUTH_MAP_DIALOG_MAX_WIDTH }}
          className={MOUTH_MAP_DIALOG}>
          <button type="button" onClick={onClose} aria-label={t('flow.close')}
            className="absolute right-3 top-3 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <X size={18} />
          </button>
          {children}
        </div>
      </div>
    </Layer>
  )
}
