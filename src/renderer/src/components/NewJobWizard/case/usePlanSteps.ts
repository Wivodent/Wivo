/**
 * The steps a new job will go through: its workflow template (chosen in the
 * wizard, else the clinic's default) worked out against what the case says,
 * as the job will get them. Each with its label, colour and icon, and, for a
 * milling or printing step, the machine that does it (item 15: the machine
 * chosen on an item is that step's doer).
 */
import { useMemo } from 'react'
import { materialiseTemplate } from '@shared/workflow/workflow'
import type { NewJobState } from '@shared/wizard'
import type { WorkItem } from '@/types/job'
import { useWorkflowTemplates, useStageDefaults } from '@/hooks/useWorkflowTemplates'
import { usePipeline } from '@/context/PipelineContext'
import { useAuth } from '@/context/AuthContext'
import { stageIconOf, type IconKey } from '@/components/icons/WivoIcon'
import { jobFactsOf, switchesToSend } from '../state/workflowFields'

export interface PlanStep { key: string; label: string; hex: string; icon: IconKey | null; machine: string | null }

export function usePlanSteps(state: NewJobState, items: readonly WorkItem[]): PlanStep[] {
  const { data: templates = [] } = useWorkflowTemplates()
  const { data: clinicDefaults = {} } = useStageDefaults()
  const { stageMap } = usePipeline()
  const { user } = useAuth()
  const active = templates.find(x => x.id === state.templateId) ?? templates.find(x => x.isDefault) ?? templates[0] ?? null

  return useMemo(() => {
    if (!active) return []
    const plan = materialiseTemplate({
      stages: active.stages,
      facts: jobFactsOf(state, items),
      orderedBy: user?.id ?? null,
      switches: switchesToSend(active.stages, state.switches),
      clinicDefaults,
    })
    const machines = [...new Set(items.map(i => i.masina?.trim()).filter((m): m is string => !!m))]
    return plan
      .filter(p => !state.stageSkipped.includes(p.stageKey))
      .map(p => {
        const stage = stageMap[p.stageKey]
        const label = stage?.label ?? p.stageKey
        const icon = stageIconOf({ key: p.stageKey, label, icon: stage?.icon })
        const makes = icon === 'milling' || icon === 'printing'
        return { key: p.stageKey, label, hex: stage?.hex ?? '#94A3B8', icon, machine: makes && machines.length ? machines.join(', ') : null }
      })
  }, [active, state, items, user, clinicDefaults, stageMap])
}
