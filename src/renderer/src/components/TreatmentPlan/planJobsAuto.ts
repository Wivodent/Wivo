/**
 * Test finding T5 (Kevin, 2026-12-04): the jobs of an accepted plan are made
 * when it is accepted, so none gets lost. Each lab group of each visit where
 * lab work starts (the groups "Make jobs" offers: one per item, joined for
 * connected teeth with the same maker) becomes one job, made exactly as Add
 * Job would make it from the same pre-fill (newJobStateFrom, toJobInput,
 * create_job): the patient, the case from the plan's items (material, teeth,
 * framework, implants), the shade (none when "decide later"), the maker (a
 * partner's share, partial as always), the doctor's notes for the lab, and
 * the due date: the first visit that waits for the lab less the clinic's
 * buffer of working days (planLabBufferDays). Then the job is linked to its
 * steps (link_plan_job), which tells the owners and admins (sql/200).
 *
 * Nobody is assigned here: a job without a person, a due date or a shade
 * "needs setup" (Accept screen, Jobs board, sidebar) until someone sets it up.
 * A group that cannot be made is left for "Make jobs" on the visits board.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { defaultJobGroups, jobItemsAt, planJobSeed, type PlanJobItem, type VisitBoard } from '@shared/plan'
import { newJobStateFrom } from '@shared/wizard'
import { quoteJob } from '@shared/pricing/quote'
import type { StageKey } from '../../types/job'
import type { Patient } from '../../types/patient'
import { useCreateWorkflowJob } from '../../hooks/useJobs'
import { usePartnerOrgs, shareJob } from '../../hooks/usePartners'
import { useLinkPlanJob } from '../../hooks/useTreatmentPlans'
import { useWorkflowTemplates } from '../../hooks/useWorkflowTemplates'
import { usePipeline } from '../../context/PipelineContext'
import { useSettings, useWorkTypes, priceBookOf } from '@/stores/useSettings'
import { toJobInput } from '../NewJobWizard/state/toJobInput'
import { wizardQuoteInput } from '../NewJobWizard/state/workItems'
import { switchesToSend } from '../NewJobWizard/state/workflowFields'
import { describeError } from '../Patients/errors'
import type { PlanStepRow } from './planBoardRows'
import { linkedJobs, visitsToMakeJobs } from './planJobRows'
import { shareFor } from './PlanJobs'

export interface MadePlanJobs {
  made: string[]
  /** One line per group that could not be made (it stays for "Make jobs"). */
  failed: string[]
}

export function useMakePlanJobs() {
  const qc = useQueryClient()
  const { settings } = useSettings()
  const { types } = useWorkTypes()
  const { stages } = usePipeline()
  const { data: templates = [] } = useWorkflowTemplates()
  const { data: partners = [] } = usePartnerOrgs()
  const createJob = useCreateWorkflowJob()
  const link = useLinkPlanJob()
  return useMutation({
    mutationFn: async (a: {
      patient: Patient
      planId: string
      doctorId: string | null
      board: VisitBoard
      jobItems: readonly PlanJobItem[]
      stepRows: readonly PlanStepRow[]
      closed: readonly string[]
      bufferDays: number
    }): Promise<MadePlanJobs> => {
      const out: MadePlanJobs = { made: [], failed: [] }
      const template = templates.find(x => x.isDefault) ?? null
      for (const visitId of visitsToMakeJobs(a.board, a.stepRows, a.jobItems)) {
        const here = jobItemsAt(a.board, a.jobItems, visitId)
        const linked = linkedJobs(a.board, a.stepRows, here, visitId)
        for (const group of defaultJobGroups(here.filter(i => !linked.has(i.id)))) {
          const seed = planJobSeed({
            planId: a.planId, visitId, board: a.board, items: here, group, closed: a.closed,
            workTypes: types.map(x => x.nimi), newId: () => crypto.randomUUID(), bufferDays: a.bufferDays,
          })
          if (seed.case.items.length === 0 || seed.stepIds.length === 0) continue
          try {
            const state = {
              ...newJobStateFrom({
                patient: { name: a.patient.nimi, patientId: a.patient.id },
                case: seed.case, description: seed.description, requireShade: seed.requireShade, seedKey: seed.key,
                ...(seed.deadline ? { deadline: seed.deadline, time: seed.time ?? '17:00' } : {}),
              }),
              orderSource: 'own' as const,
              orderDoctor: a.doctorId,
            }
            const quote = quoteJob(wizardQuoteInput(state, types), priceBookOf(settings))
            const job = await createJob.mutateAsync({
              input: toJobInput(state, { defaultStatus: (stages[0]?.key ?? 'disain') as StageKey, quote, types }),
              switches: template ? switchesToSend(template.stages, state.switches) : {},
            })
            const share = shareFor(seed.partnerOrg, partners)
            if (share) await shareJob(job.id, share).catch(() => undefined)
            await link.mutateAsync({ stepIds: seed.stepIds, jobId: job.id, planId: a.planId })
            out.made.push(job.id)
          } catch (e) {
            out.failed.push(describeError(e))
          }
        }
      }
      return out
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['jobs'] })
      void qc.invalidateQueries({ queryKey: ['plan_jobs'] })
    },
  })
}
