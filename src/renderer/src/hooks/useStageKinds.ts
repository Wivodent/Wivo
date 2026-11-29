/** What each of the clinic's steps is (design, model or work), for the double-pay notes. */
import { useCallback } from 'react'
import { usePipeline } from '../context/PipelineContext'
import { useWorkflowTemplates } from './useWorkflowTemplates'
import { stageKindOf, type StageKind } from '@shared/workflow/stepPay'

export function useStageKinds(): (stageKey: string) => StageKind {
  const { stages } = usePipeline()
  const { data: templates = [] } = useWorkflowTemplates()
  return useCallback((key: string) => stageKindOf(
    key,
    stages.find(s => s.key === key)?.label ?? key,
    templates.flatMap(tpl => tpl.stages.filter(s => s.stageKey === key).map(s => s.payRole)),
  ), [stages, templates])
}
