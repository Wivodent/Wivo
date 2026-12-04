/**
 * The smile illustration's presentation settings of one plan: the face the
 * doctor chose (sex, age band, skin tone, beard) and whether the patient and
 * the PDF see the picture.
 *
 * GDPR (docs/PLAN-SMILE-PREVIEW.md 11): never stored on the patient. Kept on
 * this computer under the plan's id (no name), and recorded with the
 * presented snapshot (`illustration`), so the record says which face the
 * patient was shown. Another computer starts from the default face.
 */
import { useCallback, useEffect, useState } from 'react'
import { parseFace, type SmileFace } from '@shared/smile'

export interface PlanSmile {
  face: Partial<SmileFace>
  /** The patient's view and the PDF show the picture. */
  show: boolean
}

const KEY = (planId: string) => `wivo.planSmile.${planId}`
const DEFAULT: PlanSmile = { face: {}, show: true }

export function readPlanSmile(planId: string): PlanSmile {
  try {
    const raw = localStorage.getItem(KEY(planId))
    if (!raw) return DEFAULT
    const v = JSON.parse(raw) as { face?: unknown; show?: unknown }
    return { face: parseFace(v.face), show: v.show !== false }
  } catch {
    return DEFAULT
  }
}

export function usePlanSmile(planId: string): [PlanSmile, (fn: (s: PlanSmile) => PlanSmile) => void] {
  const [value, setValue] = useState<PlanSmile>(() => readPlanSmile(planId))
  useEffect(() => { setValue(readPlanSmile(planId)) }, [planId])
  const set = useCallback((fn: (s: PlanSmile) => PlanSmile) => {
    setValue(old => {
      const next = fn(old)
      try { localStorage.setItem(KEY(planId), JSON.stringify(next)) } catch { /* the choice still holds on this screen */ }
      return next
    })
  }, [planId])
  return [value, set]
}
