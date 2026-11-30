/**
 * What the flow drawing needs to name things: each step's label and icon
 * (the clinic's step library), each person's name (the team), the team as a
 * list for the doer picker, and the clinic's steps in order.
 */
import { useMemo } from 'react'
import { usePipeline } from '@/context/PipelineContext'
import { useClinicProfiles } from '@/hooks/useClinicProfiles'
import { stageIconOf } from '@/components/icons/WivoIcon'
import { stagePeopleOf } from '@/lib/stageAssign'
import { ITEM_COLORS, restorationLabel, teethLabel, teethOf, type CaseItem } from '@shared/case'
import { t } from '@/lib/i18n'
import type { FlowItemInfo, FlowLabels } from './FlowGraph'

export function useFlowLabels(): { labels: FlowLabels; people: { id: string; name: string }[]; stageKeys: string[] } {
  const { stages, stageMap } = usePipeline()
  const { data: profiles = [] } = useClinicProfiles()
  return useMemo(() => {
    const team = stagePeopleOf(profiles, t('wizard.unnamed'))
    const labels: FlowLabels = {
      stage: key => {
        const s = stageMap[key]
        const label = s?.label ?? key
        return { label, icon: stageIconOf({ key, label, icon: s?.icon }), hex: s?.hex }
      },
      person: id => {
        const p = team.find(x => x.id === id)
        return p ? { name: p.name, named: p.named !== false } : null
      },
    }
    return { labels, people: team.map(p => ({ id: p.id, name: p.name })), stageKeys: stages.map(s => s.key) }
  }, [stages, stageMap, profiles])
}

/** The case's items as the flow names them: "Veneer 13–11", in the item's colour (the chart's). */
export function flowItemsOf(items: readonly CaseItem[]): FlowItemInfo[] {
  return items.map((i, n) => ({
    id: i.id,
    color: ITEM_COLORS[n % ITEM_COLORS.length],
    label: [restorationLabel(i.restoration ?? 'other'), teethLabel(teethOf(i))].filter(Boolean).join(' '),
  }))
}
