/**
 * The Jobs page's header (the 2026 look, docs/design/2026-look/01-Jobs.png):
 * the title, its views Board | Table | Free steps | Done, and on the right the
 * view's own chips. Table was a menu item of its own until the 2026 look; its
 * route ('table') still opens it. A view this person may not see is not offered.
 */
import type { ReactNode } from 'react'
import { PageHeader } from '../ui/PageHeader'
import { Segmented, type SegmentedItem } from '../ui/Segmented'
import { useFreeSteps } from '@/lib/freeSteps'
import { t } from '@/lib/i18n'

export type JobsMode = 'board' | 'table' | 'free' | 'done'

export function JobsHeader({ mode, modes, onMode, actions }: {
  mode: JobsMode
  /** The views offered, in order (App: by what this person sees). */
  modes: readonly JobsMode[]
  onMode: (mode: JobsMode) => void
  actions?: ReactNode
}) {
  const free = useFreeSteps().length
  const label: Record<JobsMode, string> = {
    board: t('jobsView.board'), table: t('sidebar.table'), free: t('freeSteps.title'), done: t('jobsView.done'),
  }
  const items: SegmentedItem<JobsMode>[] = modes.map(key => ({
    key, label: label[key], ...(key === 'free' ? { count: free, data: 'free-steps' } : {}),
  }))
  return (
    <PageHeader title={t('sidebar.jobs')} className="px-7 pt-6 pb-4"
      views={modes.length > 1 ? <Segmented items={items} value={mode} onChange={onMode} label={t('jobsView.views')} countTone="hand" /> : undefined}
      actions={actions} />
  )
}
