/**
 * The job page's Case details (docs/ADD-JOB-PLAN.md §2), read only: every
 * item as the case reads it (kind, teeth, material, method, machine, shade,
 * pontics, implants, design mode) and the teeth marked missing. A job made
 * before 2.3.2 reads the same way (shared/case/legacy: the kind is worked out
 * from the work type), so nothing about an old job changes by looking at it.
 * Folded shut by default: the work items above are what the job page edits.
 */
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { caseOfJob, chartTeeth, ITEM_COLORS } from '@shared/case'
import type { Job } from '@/types/job'
import { useWorkTypes, useEditorCatalog, useToothChart } from '@/stores/useSettings'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import { CaseDetails } from '../NewJobWizard/case/CaseDetails'
import { t } from '@/lib/i18n'

export function JobCaseDetails({ job }: { job: Pick<Job, 'work_items' | 'too' | 'hambad' | 'case_meta'> }) {
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const [open, setOpen] = useState(false)
  const kase = useMemo(() => caseOfJob(job, types), [job, types])
  const toothChart = useToothChart()
  if (kase.items.length === 0 && kase.missing.length === 0) return null
  const colors = new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string]))
  return (
    <section className="rounded-xl border border-ink-faint/25 bg-bg-card">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="w-full min-h-[44px] px-3 flex items-center justify-between gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl">
        <span className="text-sm font-bold text-ink">{t('caseDetails.title')}</span>
        <span className="flex items-center gap-1 text-xs text-ink-muted">
          {t('jobCase.items', { n: kase.items.length })}
          {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        </span>
      </button>
      {open && (
        <div className="space-y-3 px-3 pb-3">
          {/* The case on the mouth map, shown only: a wisdom tooth on the job always shows. */}
          <CaseChart kase={kase} colors={colors} selection={[]} anchor={null} activeId={null} mirror={false} readOnly
            chart={chartTeeth(toothChart, kase)} onTooth={() => {}} onSweep={() => {}} onMenu={() => {}} />
          <CaseDetails items={kase.items} missing={kase.missing} colorOf={id => colors.get(id) ?? '#64748b'} catalog={catalog} readOnly />
        </div>
      )}
    </section>
  )
}
