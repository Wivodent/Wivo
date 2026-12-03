/**
 * DEV ONLY: a due date per step (sql/190) for the job page preview
 * (dev/jobPreview.tsx): the dates relative to now, so one step is overdue
 * and one is due tomorrow whenever the screenshots are made; the phone's
 * flow (?page=phoneflow) and Add Job's flow with its proposed dates
 * (?page=addjobflow, ?page=addjobflow&only=1 for step 3's dates alone).
 */
import { useMemo, useState } from 'react'
import { caseOfJob } from '@shared/case'
import { buildFlow, type FlowSteps } from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { useWorkTypes } from '@/stores/useSettings'
import { JobSteps } from '@/components/JobDetail/JobSteps'
import { CaseFlow } from '@/components/NewJobWizard/case/CaseFlow'
import { useFlowDues } from '@/components/flow/useFlowDues'

export { PREVIEW_STEP_DUES, PREVIEW_PLAN_HOURS, relHour } from './previewStepDues'

/** The phone's job screen draws the flow as a list. */
export function PhoneFlowPreview({ job }: { job: Job }) {
  return <main className="theme-page min-h-screen bg-bg p-3"><div className="card p-3"><JobSteps job={job} phone /></div></main>
}

/** Add Job's flow for the flow job's two items, due in three days at 17:00: every step's date proposed backwards. */
export function AddJobFlowPreview({ job, only }: { job: Job; only: boolean }) {
  const { types } = useWorkTypes()
  const items = useMemo(() => caseOfJob(job, types).items, [job, types])
  const [steps, setSteps] = useState<FlowSteps>(() => ({
    'it-f1': { type: 'a', steps: [{ key: 'disain', people: ['p1'] }, { key: 'printimine', people: ['p3'] }, { key: 'valmis', people: [], group: '~v' }] },
    'it-f2': { type: 'b', steps: [{ key: 'disain', people: ['p2'] }, { key: 'printimine', people: ['p3'] }, { key: 'valmis', people: [], group: '~v' }] },
  }))
  const due = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 3); d.setHours(17, 0, 0, 0); return d }, [])
  const built = useMemo(() => buildFlow(steps, items.map(i => i.id), ['disain', 'printimine', 'valmis']), [steps, items])
  const { nodes, proposed } = useFlowDues(built, items, due)
  return (
    <main className="theme-page min-h-screen bg-bg p-6">
      <div className="card p-5 max-w-5xl">
        <CaseFlow items={items} nodes={nodes} steps={steps} onSteps={setSteps} proposed={proposed} dueOnly={only} readOnly={only} />
      </div>
    </main>
  )
}
