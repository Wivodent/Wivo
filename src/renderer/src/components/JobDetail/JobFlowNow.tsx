/**
 * Edit job's status for a job with a flow (Kevin, 2026-12-02): no Status
 * buttons, because the flow decides it. The database refuses a direct change
 * of a flow job's status (sql/159 guard_stage_change: its steps are marked
 * done one by one), so the buttons only offered a save that would fail. What
 * the job is at now, and next, read only, and the way to the job page's Edit
 * flow (JobSteps), which is where the steps change.
 *
 * A job without a flow (no steps, or a job from before the flow, drawn as a
 * line: sql/159 job_is_flow false) keeps its Status buttons.
 */
import { useMemo } from 'react'
import { Workflow } from 'lucide-react'
import { caseOfJob } from '@shared/case'
import { flowProgress, isFlowJob, type FlowNode } from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { useWorkTypes } from '@/stores/useSettings'
import { useJobStages } from '@/lib/jobStages'
import { flowRowsOf, jobNodes } from '@/lib/jobFlow'
import { useFlowLabels } from '../flow/useFlowLabels'
import { doerLine } from '../flow/FlowGraph'
import { stepNames, useMayEditJobStages } from './JobSteps'
import { t } from '@/lib/i18n'

/** Is this job's status its flow's (true), its own (false), or not known yet (null: the steps are being read)? */
export function useJobHasFlow(jobId: string | null | undefined): boolean | null {
  const { data, isLoading } = useJobStages(jobId)
  if (!jobId) return false
  if (isLoading || !data) return null
  return isFlowJob(flowRowsOf(data))
}

export function JobFlowNow({ job, onEditFlow, editFlowBlocked, addedItems = 0, barChanged = false }: {
  job: Job
  /** Leaves Edit job and opens Edit flow on the job page. */
  onEditFlow: () => void
  /** The edit has unsaved changes: say so instead of leaving them. */
  editFlowBlocked: boolean
  /** Items added in this edit: they have no steps until Edit flow gives them some. */
  addedItems?: number
  /** A bar's items changed in this edit (docs/PLAN-FRAMEWORK.md §7.3): its steps follow after saving, on the job page. */
  barChanged?: boolean
}) {
  const { types } = useWorkTypes()
  const { data: stages = [] } = useJobStages(job.id)
  const { data: mayEdit = false } = useMayEditJobStages(job.id, stages.length > 0)
  const { labels } = useFlowLabels()
  const order = useMemo(() => caseOfJob(job, types).items.map(i => i.id), [job, types])
  const progress = useMemo(() => flowProgress(jobNodes(stages, order, job.status, true)), [stages, order, job.status])
  const named = (list: FlowNode[]) => stepNames(list, n => `${labels.stage(n.stageKey).label} · ${doerLine(n, labels).text}`)

  return (
    <div className="flex flex-col gap-2" data-job-flow-status="">
      <span className="label">{t('jobDetail.status')}</span>
      <div className="rounded-xl border border-ink-faint/30 bg-bg-sidebar/40 p-3 flex flex-col gap-1.5">
        <p className="text-sm text-ink">
          <b>{t('flow.now')}:</b> {progress.now.length > 0 ? named(progress.now) : t('jobEdit.flowAllDone')}
        </p>
        {progress.next.length > 0 && <p className="text-sm text-ink-soft">{t('flow.next')}: {named(progress.next)}</p>}
        <p className="text-xs text-ink-muted">{t('jobEdit.flowStatusHelp', { done: progress.done, total: progress.total })}</p>
        {mayEdit && (
          <button type="button" onClick={onEditFlow}
            className="self-start mt-1 min-h-[36px] px-3 rounded-lg border border-ink-faint/40 bg-bg-card text-sm font-semibold text-ink hover:border-accent flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <Workflow size={14} aria-hidden="true" /> {t('jobEdit.editFlowOnPage')}
          </button>
        )}
        {editFlowBlocked && <p role="alert" className="text-sm font-medium text-amber-700">{t('jobEdit.saveBeforeFlow')}</p>}
        {addedItems > 0 && <p className="text-sm text-amber-700">{t('jobEdit.newItemsNotInFlow', { n: addedItems })}</p>}
        {barChanged && <p className="text-sm text-amber-700" data-bar-not-in-flow="">{t('jobEdit.barNotInFlow')}</p>}
      </div>
    </div>
  )
}
