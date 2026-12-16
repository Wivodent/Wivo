/** Free steps: every open step I may take (sql/213), with my pay for each, and the requests waiting for my answer. */
import { FreeStepsList } from '../components/flow/FreeSteps'
import { useJobs } from '../hooks/useJobs'
import { useFreeSteps } from '../lib/freeSteps'
import { t } from '@/lib/i18n'

export function MobileFreeSteps({ onOpen }: { onOpen: (jobId: string) => void }) {
  const { data: jobs = [] } = useJobs()
  const steps = useFreeSteps()
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 pb-10 pt-3">
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-page-ink">{t('phone.menu.freeSteps')}</h1>
      {steps.length === 0 && <p className="py-10 text-center text-sm text-page-muted">{t('phone.free.empty')}</p>}
      <FreeStepsList jobs={jobs} onOpenJob={onOpen} />
    </main>
  )
}
