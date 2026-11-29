/**
 * A step's icon wherever a step is named (the board, Pay rates, pay lines):
 * the one chosen in Settings → Job stages, else the closest by its name. Draws
 * nothing for a step with none, so a row never shifts for it.
 */
import { usePipeline } from '../../context/PipelineContext'
import { WivoIcon, stageIconOf } from './WivoIcon'

export function StepIcon({ stageKey, size = 16, className = '', colored = false }: {
  stageKey: string; size?: number; className?: string; colored?: boolean
}) {
  const { stageMap } = usePipeline()
  const stage = stageMap?.[stageKey]
  const icon = stageIconOf({ key: stageKey, label: stage?.label ?? stageKey, icon: stage?.icon })
  if (!icon) return null
  return <WivoIcon name={icon} size={size} className={`flex-shrink-0 ${className}`} style={colored && stage ? { color: stage.hex } : undefined} />
}
