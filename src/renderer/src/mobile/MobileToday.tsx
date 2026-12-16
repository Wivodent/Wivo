/**
 * Today, the phone app's home: my steps, what is due and overdue (my jobs; the
 * whole clinic for an owner or admin), and the free steps I can take.
 */
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, CalendarDays, Hand, Loader2, Play } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { usePipeline } from '../context/PipelineContext'
import { useJobs } from '../hooks/useJobs'
import { usePermissions } from '../hooks/usePermissions'
import {
  freeStepView, isAlreadyTaken, takeLabel, useFreeSteps, useStepClaim, useStepTakeNeedsOk, type FreeStep,
} from '../lib/freeSteps'
import { describeError } from '../components/Patients/errors'
import { countsWholeClinic, dueCounts, myOpenSteps, scopedJobs, stepWork, type MyStep, type MyStepState } from './mySteps'
import { useMySteps } from './useMySteps'
import { createUndoWindow, type UndoOffer } from './undoWindow'
import { UndoBar } from './ui'
import type { Route } from './route'
import type { Job } from '../types/job'
import { t } from '@/lib/i18n'

function greeting(h: number): string {
  if (h < 5) return t('overview.hello')
  if (h < 11) return t('overview.goodMorning')
  if (h < 17) return t('overview.goodAfternoon')
  return t('overview.goodEvening')
}

/** "tooth 21", "teeth 24, 25, 26". */
export function teethText(teeth: readonly string[]): string {
  if (teeth.length === 0) return ''
  return t(teeth.length === 1 ? 'phone.step.tooth' : 'phone.step.teeth', { teeth: teeth.join(', ') })
}

const CHIP: Record<MyStepState, { label: () => string; cls: string }> = {
  progress: { label: () => t('phone.step.inProgress'), cls: 'bg-accent/10 text-accent-dark' },
  ready: { label: () => t('phone.step.ready'), cls: 'bg-emerald-100 text-emerald-900' },
  next: { label: () => t('phone.step.next'), cls: 'bg-ink/[0.07] text-ink-soft' },
}

/** How many of my steps Today lists before "View all". */
const SHOWN = 4

export function MobileToday({ go }: { go: (r: Route) => void }) {
  const { user, displayName } = useAuth()
  const me = user?.id ?? ''
  const perms = usePermissions()
  const { stageMap, doneStageKey } = usePipeline()
  const { data: jobs = [], isLoading } = useJobs()
  const { stages, loading: stagesLoading } = useMySteps(jobs, doneStageKey)
  const now = new Date()
  const steps = useMemo(() => myOpenSteps(jobs, stages, me, doneStageKey), [jobs, stages, me, doneStageKey])
  const all = countsWholeClinic(perms)
  const counts = dueCounts(scopedJobs(jobs, { all, me, stages }), now, doneStageKey)
  const first = displayName?.trim().split(/\s+/)[0] ?? ''

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-10 pt-3" data-phone-today>
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-page-ink">
        {greeting(now.getHours())}{first ? `, ${first}` : ''}
      </h1>

      <section className="card rounded-3xl p-2" aria-labelledby="phone-your-steps">
        <div className="flex items-center justify-between gap-2 pl-3">
          <h2 id="phone-your-steps" className="text-[19px] font-bold text-ink">{t('phone.today.yourSteps')}</h2>
          <button type="button" onClick={() => go({ name: 'my' })}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[15px] font-semibold text-accent-dark">
            {t('phone.today.viewAll')} <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
        {isLoading || (stagesLoading && steps.length === 0) ? (
          <div className="grid place-items-center py-6"><Loader2 className="animate-spin text-ink-muted" aria-hidden="true" /></div>
        ) : steps.length === 0 ? (
          <p className="px-3 pb-4 pt-1 text-sm text-ink-muted">{t('phone.today.noSteps')}</p>
        ) : (
          <ul className="phone-list rounded-2xl">
            {steps.slice(0, SHOWN).map(s => (
              <StepRow key={s.id} step={s} label={stageMap[s.node.stageKey]?.label ?? s.node.stageKey} onOpen={() => go({ name: 'job', id: s.job.id })} />
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Tile icon={<CalendarDays size={22} aria-hidden="true" />} tint="bg-accent/10 text-accent-dark" label={t('phone.today.dueToday')}
          n={counts.dueToday} tone="text-ink" onOpen={() => go({ name: 'jobs', due: 'today' })} data="due-today" />
        <Tile icon={<AlertTriangle size={22} aria-hidden="true" />} tint="bg-red-100 text-red-700" label={t('phone.today.overdue')}
          n={counts.overdue} tone="text-red-700" onOpen={() => go({ name: 'jobs', due: 'overdue' })} data="overdue" />
      </div>

      <FreeCards jobs={jobs} onSeeAll={() => go({ name: 'free' })} onOpenJob={id => go({ name: 'job', id })} />
    </main>
  )
}

function StepRow({ step, label, onOpen }: { step: MyStep; label: string; onOpen: () => void }) {
  const { work, teeth } = stepWork(step.job, step.node.itemIds)
  const chip = CHIP[step.state]
  return (
    <li>
      <button type="button" onClick={onOpen} data-phone-step={step.state}
        className="flex min-h-[68px] w-full items-center gap-3 px-3 py-2.5 text-left">
        {step.state === 'next' ? (
          <span aria-hidden="true" className="h-9 w-9 flex-shrink-0 rounded-full border-2 border-ink-faint/50" />
        ) : (
          <span aria-hidden="true" className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full ${step.state === 'progress' ? 'bg-accent text-white' : 'border-2 border-accent text-accent'}`}>
            <Play size={16} fill="currentColor" strokeWidth={0} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-bold text-ink">{label}</span>
          <span className="block truncate text-[13px] text-ink-soft">{[work, teethText(teeth)].filter(Boolean).join(' · ')}</span>
          {step.job.patsient && <span className="block truncate text-[12px] text-ink-muted">{step.job.patsient}</span>}
        </span>
        <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${chip.cls}`}>{chip.label()}</span>
      </button>
    </li>
  )
}

function Tile({ icon, tint, label, n, tone, onOpen, data }: {
  icon: React.ReactNode; tint: string; label: string; n: number; tone: string; onOpen: () => void; data: string
}) {
  return (
    <button type="button" onClick={onOpen} data-phone-tile={data}
      className="card flex flex-col items-start gap-1.5 rounded-3xl p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${tint}`}>{icon}</span>
      <span className="text-[15px] font-medium leading-tight text-ink">{label}</span>
      <span className={`text-[34px] font-bold leading-none tabular-nums ${tone}`}>{n}</span>
    </button>
  )
}

/** The free steps I can take, side by side. Requests waiting for my answer are on the Free steps screen. */
function FreeCards({ jobs, onSeeAll, onOpenJob }: { jobs: readonly Job[]; onSeeAll: () => void; onOpenJob: (id: string) => void }) {
  const { user } = useAuth()
  const { stageMap, doneStageKey } = usePipeline()
  const perms = usePermissions()
  const needsOk = useStepTakeNeedsOk()
  const asks = !!needsOk && !(perms.isOwner || perms.isOrgAdmin || perms.can('pipeline.write'))
  const free = useFreeSteps().filter(s => !s.toAnswer)
  const claim = useStepClaim()
  const [offer, setOffer] = useState<UndoOffer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const undo = useMemo(() => createUndoWindow({ onChange: setOffer, onError: e => setError(describeError(e)) }), [])
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), 5000)
    return () => clearTimeout(timer)
  }, [error])

  const label = (key: string) => stageMap[key]?.label ?? key
  async function take(step: FreeStep) {
    if (busy) return
    setBusy(step.stageId)
    setError(null)
    const ids = { stageId: step.stageId, jobId: step.jobId }
    try {
      const got = await claim.take.mutateAsync(ids)
      undo.offer({
        label: t(got === 'taken' ? 'phone.action.taken' : 'phone.action.asked', { step: label(step.stageKey) }),
        undo: () => claim.giveBack.mutateAsync(ids),
      })
    } catch (e) {
      setError(isAlreadyTaken(e) ? t('freeSteps.someoneElse') : describeError(e))
    } finally {
      setBusy(null)
    }
  }

  const bar = <UndoBar label={offer?.label ?? null} error={error} onUndo={() => void undo.undo()} />
  if (free.length === 0) return bar
  return (
    <section aria-labelledby="phone-free-steps">
      <div className="flex items-center justify-between gap-2">
        <h2 id="phone-free-steps" className="text-[19px] font-bold text-page-ink">{t('phone.today.freeSteps')}</h2>
        <button type="button" onClick={onSeeAll}
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[15px] font-semibold text-page-ink">
          {t('phone.today.seeAll')} <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" data-phone-free>
        {free.map(step => {
          const view = freeStepView(step, jobs.find(j => j.id === step.jobId), undefined, { doneStageKey, stageLabel: label, today: new Date().toISOString().slice(0, 10) })
          const asked = step.requestedBy !== null && step.requestedBy === user?.id
          return (
            <li key={step.stageId} data-phone-free-step={step.stageId}
              className="phone-row flex w-[172px] flex-shrink-0 snap-start flex-col rounded-3xl p-3">
              <button type="button" onClick={() => onOpenJob(step.jobId)} className="min-h-[72px] text-left">
                <span className="line-clamp-2 text-[15px] font-bold leading-tight text-ink">{view.workType || view.code}</span>
                <span className="mt-0.5 block truncate text-[13px] text-ink-soft">{[label(step.stageKey), view.teeth.join(', ')].filter(Boolean).join(' · ')}</span>
                {view.patient && <span className="block truncate text-[12px] text-ink-muted">{view.patient}</span>}
              </button>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className={`min-w-0 truncate rounded-xl px-2.5 py-1.5 text-[14px] font-bold tabular-nums ${view.pay ? 'bg-emerald-100 text-emerald-900' : 'bg-ink/[0.06] text-ink-soft'}`}>
                  {view.pay ?? t('freeSteps.noRate')}
                </span>
                {asked ? (
                  <span className="text-[12px] font-semibold text-ink-soft">{t('phone.today.asked')}</span>
                ) : (
                  <button type="button" disabled={busy !== null} onClick={() => void take(step)} data-take-step
                    aria-label={takeLabel(label(step.stageKey), view.code, asks)}
                    className={`${view.ready ? 'take-fill' : 'take-outline'} flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 disabled:opacity-60`}>
                    {busy === step.stageId ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <Hand size={20} aria-hidden="true" />}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {bar}
    </section>
  )
}
