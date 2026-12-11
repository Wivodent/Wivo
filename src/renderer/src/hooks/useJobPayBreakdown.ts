/**
 * What one job pays, person by person (lib/jobPayBreakdown), from what the
 * viewer may read: worker rules and step lines are a payroll manager's for
 * everyone and anyone else's own (sql/022, 027, 155). Someone who is not a
 * payroll manager gets only their own pay: the step rates they read are the
 * clinic's and their own, so a colleague's expected amount would be a guess.
 */
import { useMemo } from 'react'
import type { Job } from '../types/job'
import { useWorkerRates } from './useWorkerPay'
import { useClinicProfiles } from './useClinicProfiles'
import { useStepPayLines, useStepRates } from './useStepPay'
import { useStageKinds } from './useStageKinds'
import { useWorkTypes } from '../stores/useSettings'
import { usePipeline } from '../context/PipelineContext'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from './usePermissions'
import { useJobStages } from '../lib/jobStages'
import { jobPayBreakdown, type JobPayBreakdown } from '../lib/jobPayBreakdown'
import { lang } from '@shared/i18n'

export function useJobPayBreakdown(job: Job): JobPayBreakdown {
  const { data: rates = [] } = useWorkerRates()
  const { data: workers = [] } = useClinicProfiles()
  const { data: stepRates = [] } = useStepRates()
  const { data: stepLines = [] } = useStepPayLines()
  const { data: stages = [] } = useJobStages(job.id)
  const stageKind = useStageKinds()
  const { types } = useWorkTypes()
  const { doneStageKey, stages: pipeline } = usePipeline()
  const { user } = useAuth()
  const { can } = usePermissions()
  const manager = can('payroll.manage')
  const me = user?.id ?? null
  const today = new Date().toISOString().slice(0, 10)

  return useMemo(() => {
    const all = jobPayBreakdown({
      job, rates, types, doneStageKey, today, workers, stages, stepRates, stepLines, stageKind,
      stageLabel: k => pipeline.find(s => s.key === k)?.label ?? k,
      lang,
    })
    if (manager) return all
    const people = all.people.filter(p => p.profileId !== null && p.profileId === me)
    return {
      people,
      total: Math.round(people.reduce((t, p) => t + p.total, 0) * 100) / 100,
      bothPay: people.some(p => p.lines.some(l => l.bothPay)),
    }
  }, [job, rates, types, doneStageKey, today, workers, stages, stepRates, stepLines, stageKind, pipeline, manager, me])
}
