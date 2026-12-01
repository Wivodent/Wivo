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

/** An item's line on the Mouth map. Pure. */
export function jobMapRow(item: CaseItem): CaseMapRow {
  const shade = item.shade ? [item.shade.base, item.shade.incisal, item.shade.cervical].filter(Boolean).join(' / ') : ''
  return {
    type: item.too || null,
    details: [
      ponticsOf(item).length > 0 ? t('caseDetails.pontics', { teeth: teethLabel(ponticsOf(item)) }) : '',
      implantsOf(item).length > 0 ? t('caseDetails.implants', { teeth: teethLabel(implantsOf(item)) }) : '',
      shade ? t('caseDetails.shade', { shade }) : '',
      item.materjal ?? '',
    ],
    note: item.note ?? null,
  }
}

/**
 * A button that looks like one in every theme (Kevin, 2026-12-01): an accent
 * outline on a pale accent fill, as Add revision beside it, never bare text.
 */
export const MOUTH_MAP_BUTTON =
  'flex min-h-[28px] items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent/15 transition-colors'

export function JobMouthMapButton({ job }: { job: Pick<Job, 'work_items' | 'too' | 'hambad'> & { case_meta?: Job['case_meta'] } }) {
  const { types } = useWorkTypes()
  const toothChart = useToothChart()
  const [open, setOpen] = useState(false)
  const kase = useMemo(() => caseOfJob(job, types), [job, types])
  if (kase.items.length === 0 && kase.missing.length === 0) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={MOUTH_MAP_BUTTON}>
        <Smile size={12} aria-hidden="true" />
        {t('jobDetail.mouthMap')}
      </button>
      {open && (
        <MouthMapDialog onClose={() => setOpen(false)}>
          <CaseMapView kase={kase} toothChart={toothChart} title={t('jobDetail.mouthMap')} card={false} row={jobMapRow} noGroupLegend />
        </MouthMapDialog>
      )}
    </>
  )
}

function MouthMapDialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => { back?.focus?.() }
  }, [])
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/30 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t('jobDetail.mouthMap')}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}
        className="card relative w-full max-w-[960px] max-h-[90vh] overflow-y-auto p-4 shadow-panel">
        <button type="button" onClick={onClose} aria-label={t('flow.close')}
          className="absolute right-3 top-3 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  )
}
