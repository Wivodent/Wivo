/**
 * Open steps (sql/213) where people work: the board, the phone's Home, the job
 * page. Each row names the step, its teeth and MY pay for it before I take it
 * ("Printing · 4 teeth · your pay €40.00"), with "Take this step". When the
 * clinic wants the owner's OK, a take is a request: the one who asked sees
 * "Waiting for the owner's OK" (and may withdraw), the owner answers yes or
 * no. Someone faster gets "This step is already taken".
 */
import { useState } from 'react'
import { Hand } from 'lucide-react'
import { usePipeline } from '@/context/PipelineContext'
import { useAuth } from '@/context/AuthContext'
import { useClinicProfiles } from '@/hooks/useClinicProfiles'
import { describeError } from '@/components/Patients/errors'
import { freeStepLine, useFreeSteps, useStepClaim, type FreeStep } from '@/lib/freeSteps'
import { t } from '@/lib/i18n'

const BTN = 'min-h-[34px] shrink-0 rounded-lg px-3 text-sm font-semibold disabled:opacity-50'

export function FreeStepRow({ step, showJob = false, onOpenJob, compact = false }: {
  step: FreeStep
  /** Name the job (its code) too: the lists of every job. */
  showJob?: boolean
  onOpenJob?: (jobId: string) => void
  /** On a board card: one small line. */
  compact?: boolean
}) {
  const { stageMap } = usePipeline()
  const { user } = useAuth()
  const { data: profiles = [] } = useClinicProfiles()
  const claim = useStepClaim()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const label = stageMap[step.stageKey]?.label ?? step.stageKey
  const mine = step.requestedBy !== null && step.requestedBy === user?.id
  const asker = step.requestedBy ? profiles.find(p => p.id === step.requestedBy) : undefined
  const askerName = asker?.full_name?.trim() || asker?.username?.trim() || t('wizard.unnamed')

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try { await fn() } catch (e) { setError(describeError(e)) } finally { setBusy(false) }
  }
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const ids = { stageId: step.stageId, jobId: step.jobId }

  return (
    <li className={`flex flex-wrap items-center gap-2 ${compact ? 'text-xs' : 'rounded-xl border border-ink-faint/25 bg-bg-card px-3 py-2 text-sm'}`}
      data-free-step={step.stageId} onClick={stop} onPointerDown={stop}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium text-ink">
          {showJob && step.jobCode && (
            onOpenJob
              ? <button type="button" className="mr-1.5 font-bold text-accent hover:underline" onClick={() => onOpenJob(step.jobId)}>{step.jobCode}</button>
              : <b className="mr-1.5">{step.jobCode}</b>
          )}
          {freeStepLine(step, label)}
        </span>
        {!compact && !step.ready && <span className="text-xs text-ink-muted">{t('freeSteps.later')}</span>}
        {step.toAnswer && <span className="text-xs text-ink-soft">{t('freeSteps.asks', { name: askerName })}</span>}
        {mine && <span className="text-xs text-ink-soft">{t('freeSteps.waitingOk')}</span>}
      </span>
      {step.toAnswer ? (
        <span className="flex gap-1.5">
          <button type="button" disabled={busy} className={`${BTN} bg-accent text-white`}
            onClick={() => run(() => claim.answer.mutateAsync({ ...ids, ok: true }))}>{t('freeSteps.approve')}</button>
          <button type="button" disabled={busy} className={`${BTN} border border-ink-faint/40 text-ink`}
            onClick={() => run(() => claim.answer.mutateAsync({ ...ids, ok: false }))}>{t('freeSteps.decline')}</button>
        </span>
      ) : mine ? (
        <button type="button" disabled={busy} className={`${BTN} border border-ink-faint/40 text-ink`}
          onClick={() => run(() => claim.giveBack.mutateAsync(ids))}>{t('freeSteps.withdraw')}</button>
      ) : (
        <button type="button" disabled={busy} className={`${BTN} flex items-center gap-1.5 bg-accent text-white`} data-take-step
          onClick={() => run(() => claim.take.mutateAsync(ids))}>
          <Hand size={14} aria-hidden="true" />{t('freeSteps.take')}
        </button>
      )}
      {error && <span role="alert" className="basis-full text-xs font-medium text-rose-600">{error}</span>}
    </li>
  )
}

/**
 * The free steps: of one job (the job page, a board card) or of every job
 * (the board's list, the phone's Home). Nothing when there is none.
 */
export function FreeStepsList({ jobId, onOpenJob, compact = false, heading = true }: {
  jobId?: string
  onOpenJob?: (jobId: string) => void
  compact?: boolean
  heading?: boolean
}) {
  const all = useFreeSteps()
  const steps = jobId ? all.filter(s => s.jobId === jobId) : all
  if (steps.length === 0) return null
  return (
    <section aria-label={t('freeSteps.title')} data-free-steps={jobId ?? 'all'} className={compact ? '' : 'flex flex-col gap-1.5'}>
      {heading && (
        <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
          {t('freeSteps.title')} <span className="font-normal">{steps.length}</span>
        </h3>
      )}
      <ul className={compact ? 'flex flex-col gap-1' : 'flex flex-col gap-1.5'}>
        {steps.map(s => <FreeStepRow key={s.stageId} step={s} showJob={!jobId} onOpenJob={onOpenJob} compact={compact} />)}
      </ul>
    </section>
  )
}

/** The board's "Free steps · 3" button and its list. */
export function FreeStepsButton({ onOpenJob }: { onOpenJob?: (jobId: string) => void }) {
  const steps = useFreeSteps()
  const [open, setOpen] = useState(false)
  if (steps.length === 0) return null
  return (
    <div className="relative" data-free-steps-button>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className={open ? 'btn-page-primary py-1.5' : 'btn-on-page py-1.5'}>
        {t('freeSteps.title')} · {steps.length}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-[26rem] max-w-[90vw] max-h-[70vh] overflow-y-auto rounded-xl border border-ink-faint/20 bg-bg p-2 shadow-xl">
          <FreeStepsList heading={false} onOpenJob={id => { setOpen(false); onOpenJob?.(id) }} />
        </div>
      )}
    </div>
  )
}
