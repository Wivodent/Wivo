/**
 * The patient's history for the case editor (caseHistory): the same reads
 * the patient card's Mouth & history tab draws from (the jobs list, the
 * hand marks, the tooth history of sql/184), for one patient linked by id.
 *
 *   - No linked patient (a name typed, not picked; a new patient not saved
 *     yet): null, nothing read. Never matched by name.
 *   - Without patients.read: null, nothing read (the database refuses the
 *     marks and the history anyway; the jobs are on the board, but their
 *     patient's history is not shown through here).
 *   - Edit job: the job being edited is left out (`excludeJobId`).
 *
 * The result is computed in the same render from the patient id, so a change
 * of patient shows the new patient's history (or none) at once: nothing of
 * the previous one is drawn while anything loads.
 */
import { useMemo } from 'react'
import { useJobs } from '@/hooks/useJobs'
import { usePatientTeeth } from '@/hooks/usePatientTeeth'
import { useToothHistory } from '@/hooks/useToothHistory'
import { usePermissions } from '@/hooks/usePermissions'
import { useWorkTypes } from '@/stores/useSettings'
import { usePipeline } from '@/context/PipelineContext'
import { toothChains } from '@/lib/toothHistory'
import { buildCaseHistory, type CaseHistory } from './caseHistory'

export function useCaseHistory(patientId: string | null | undefined, { excludeJobId = null }: { excludeJobId?: string | null } = {}): CaseHistory | null {
  const { can } = usePermissions()
  const id = patientId && can('patients.read') ? patientId : null
  const jobsQ = useJobs()
  const teethQ = usePatientTeeth(!!id)
  const historyQ = useToothHistory(id)
  const { types } = useWorkTypes()
  const { doneStageKey } = usePipeline()

  const jobs = jobsQ.data
  const teeth = teethQ.data
  const rows = historyQ.data?.rows
  const historyDone = !historyQ.isLoading
  return useMemo(() => {
    if (!id) return null
    const own = (jobs ?? []).filter(j => j.patient_id === id && j.id !== excludeJobId)
    const marks = new Map((teeth ?? []).filter(r => r.patient_id === id).map(r => [r.fdi, { staatus: r.staatus, markus: r.markus }] as const))
    const chains = toothChains((rows ?? []).filter(r => r.patient_id === id))
    return buildCaseHistory({
      patientId: id, jobs: own, types, marks, doneStageKey, chains,
      ready: !!jobs && !!teeth && historyDone,
    })
  }, [id, jobs, teeth, rows, historyDone, excludeJobId, types, doneStageKey])
}
