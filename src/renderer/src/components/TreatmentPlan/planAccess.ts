/**
 * Where treatment plans show (docs/PLAN-TREATMENT-PLAN.md 8.1): every entry
 * point needs the `treatment_plans` licence module and the clinical side
 * (features.clinical, sql/037), like the patient card; reading needs
 * treatment_plans.read, making and changing a plan treatment_plans.write.
 */
import type { PermissionKey } from '@shared/permissions'
import { usePermissions } from '../../hooks/usePermissions'
import { useSettings } from '../../stores/useSettings'

export interface PlanAccess {
  /** The plans panel and opening a plan. */
  on: boolean
  /** "Treatment plan" in the header, a new plan, Save draft. */
  write: boolean
}

export function planAccess(a: { moduleOn: (module: string) => boolean; clinical: boolean; can: (perm: PermissionKey) => boolean }): PlanAccess {
  const on = a.moduleOn('treatment_plans') && a.clinical && a.can('treatment_plans.read')
  return { on, write: on && a.can('treatment_plans.write') }
}

export function usePlanAccess(): PlanAccess {
  const perms = usePermissions()
  const { settings } = useSettings()
  return planAccess({ moduleOn: perms.moduleOn, clinical: settings.kliinilineRezhiim, can: perms.can })
}
