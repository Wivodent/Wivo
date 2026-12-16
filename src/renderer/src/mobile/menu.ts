/**
 * What the phone app's menu offers a person. Pure (menu.test.ts); the same
 * rules as the desktop's sidebar: jobs for every member of the clinic, Orders
 * only with the licence's Network and `network.orders`, New job with Edit jobs.
 *
 * Messages and My pay are not here yet: they join when they exist.
 */
import type { MenuPlace, PermissionKey } from '@shared/permissions'

export interface PhoneMay {
  /** Today, My jobs, Free steps and Jobs: the person has jobs to look at. */
  jobs: boolean
  orders: boolean
  newJob: boolean
}

export function phoneMay(p: {
  sees: (place: MenuPlace) => boolean
  can: (perm: PermissionKey) => boolean
  moduleOn: (module: string) => boolean
}): PhoneMay {
  const jobs = p.sees('board')
  return {
    jobs,
    orders: p.moduleOn('portal') && p.can('network.orders'),
    newJob: jobs && p.can('jobs.write'),
  }
}

export type PhoneMenuKey = 'home' | 'my' | 'free' | 'jobs' | 'orders'

/** The big items, top to bottom. */
export function phoneMenuItems(may: PhoneMay): PhoneMenuKey[] {
  return [
    ...(may.jobs ? ['home', 'my', 'free', 'jobs'] as const : []),
    ...(may.orders ? ['orders'] as const : []),
  ]
}
