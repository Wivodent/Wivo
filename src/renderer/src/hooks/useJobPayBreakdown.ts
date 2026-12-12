/**
 * What one job pays, person by person (lib/jobPayBreakdown), from what the
 * viewer may read: worker rules and step lines are a payroll manager's for
 * everyone and anyone else's own (sql/022, 027, 155). Someone who is not a
 * payroll manager gets only their own pay: the step rates they read are the
 * clinic's and their own, so a colleague's expected amount would be a guess.
 *
 * The step lines are read again whenever a done step's line is not in them
 * yet (stepLinesBehind): Mark done here, on the phone or on another computer
 * makes the line in the database, and the card must show it at once.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Job } from '../types/job'
import { useWorkerPayouts, useWorkerRates } from './useWorkerPay'
import { useClinicProfiles } from './useClinicProfiles'
import { useStepPayLines, useStepRates } from './useStepPay'
import { useStageKinds } from './useStageKinds'
import { useWorkTypes } from '../stores/useSettings'
import { usePipeline } from '../context/PipelineContext'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from './usePermissions'
import { useJobStages } from '../lib/jobStages'
import { jobPayBreakdown, stepLinesBehind, withTotals, type JobPayBreakdown } from '../lib/jobPayBreakdown'
import { lang } from '@shared/i18n'

export function useJobPayBreakdown(job: Job): JobPayBreakdown {
  const { data: rates = [] } = useWorkerRates()
  const { data: workers = [] } = useClinicProfiles()
  const { data: stepRates = [] } = useStepRates()
  const { data: stepLines = [], isFetching: linesFetching } = useStepPayLines()
  const { data: payouts = [] } = useWorkerPayouts()
  const { data: stages = [] } = useJobStages(job.id)
  const stageKind = useStageKinds()
  const { types } = useWorkTypes()
  const { doneStageKey, stages: pipeline } = usePipeline()
  const { user } = useAuth()
  const { can } = usePermissions()
  const manager = can('payroll.manage')
  const me = user?.id ?? null
  const today = new Date().toISOString().slice(0, 10)

  // A done step whose line the list lacks: read the lines again, once per change.
  const qc = useQueryClient()
  const behind = stepLinesBehind(stages, stepLines, doneStageKey, manager ? null : me)
  const asked = useRef('')
  useEffect(() => {
    if (!behind || linesFetching || asked.current === behind) return
    asked.current = behind
    void qc.invalidateQueries({ queryKey: ['step_pay_lines'] })
  }, [behind, linesFetching, qc])

  return useMemo(() => {
    const all = jobPayBreakdown({
      job, rates, types, doneStageKey, today, workers, stages, stepRates, stepLines, stageKind,
      stageLabel: k => pipeline.find(s => s.key === k)?.label ?? k,
      lang, payouts,
    })
    if (manager) return all
    return withTotals(all.people.filter(p => p.profileId !== null && p.profileId === me))
  }, [job, rates, types, doneStageKey, today, workers, stages, stepRates, stepLines, stageKind, pipeline, manager, me, payouts])
}
