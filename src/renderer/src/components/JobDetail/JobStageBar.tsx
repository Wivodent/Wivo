/**
 * A job's stage bar (docs/WORKFLOW-STAGES.md §3.2, §4, §5): the stages in
 * order, who is on each, which one the job is at, and the buttons that move
 * it. Every change is one click and saved at once. Every action asks the
 * database (lib/jobStages): a button is shown only when the database would
 * allow it, and an error from it is shown as is.
 *
 * Renders nothing for a job without stages (an old job): the caller shows the
 * plain pipeline timeline then.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Play, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { usePipeline } from '../../context/PipelineContext'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { describeError } from '../Patients/errors'
import {
  addJobStage, hasStagePeople, jobStagesUnavailable, moveJobStage, myTurnIn, neighbours, setJobStagePeople,
  setJobStageSkipped, skipStage, startJobStage, markJobStageDone, stageLines, visibleStageLines, useCanMove, useJobStages, useRefreshJobStages,
} from '../../lib/jobStages'
import { StageBar, type StageBarItem } from './StageBar'
import { explainStageMove } from '../../lib/stageMoveError'
import { setJobNodePeople, setJobNodeSkipped } from '../../lib/jobFlow'
import { stagePeopleOf } from '@/lib/stageAssign'
import { t } from '@/lib/i18n'
import { stageIconOf } from '@/components/icons/WivoIcon'

export function JobStageBar({ job, size = 'md', canAddStage = true }: {
  job: { id: string; status: string; work_items?: { masina?: string }[] | null }
  size?: 'md' | 'lg'
  /** The desk may add a stage to this job; the phone does not. */
  canAddStage?: boolean
}) {
  const { user } = useAuth()
  const { stages: clinicStages, stageMap, doneStageKey } = usePipeline()
  const { data: profiles = [] } = useClinicProfiles()
  const { data: stages = [] } = useJobStages(job.id)
  const refresh = useRefreshJobStages()
  const [error, setError] = useState<string | null>(null)
  // The move refused because its stage is switched off on this job, for
  // someone who may switch it back on: "Turn on and move".
  const [turnOn, setTurnOn] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [showSkipped, setShowSkipped] = useState(false)

  const lines = stageLines(stages, job.status)
  const { previous, next } = neighbours(lines)
  const canNext = useCanMove(job.id, job.status, next?.stageKey)
  const canPrevious = useCanMove(job.id, job.status, previous?.stageKey)
  const { data: mayEdit = false } = useQuery<boolean>({
    queryKey: ['may_edit_job_stages', job.id],
    enabled: stages.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('may_edit_job_stages', { p_job: job.id })
      if (err) {
        if (jobStagesUnavailable(err)) return false
        throw err
      }
      return data === true
    },
  })

  if (stages.length === 0) return null

  const label = (key: string) => stageMap[key]?.label ?? key
  const finished = job.status === doneStageKey
  const everyone = stagePeopleOf(profiles, t('wizard.unnamed'))
  const current = lines.find(l => l.state === 'current')
  const turnIn = myTurnIn(lines, user?.id)
  const startable = !finished && current && (current.people.includes(user?.id ?? '') || !hasStagePeople(stages))
  // "Done" (2.3.2, sql/155): the same people as "I started", while the step is
  // not marked done yet. Moving on is no longer the only way to finish a step,
  // and a step done this way is paid to its doer, not to whoever moves the job.
  const markable = !!startable && !!current && current.doneAt === null && !current.skipped
  const doneWaiting = !finished && !!current && current.doneAt !== null
  const markDone = () => run(() => markJobStageDone(job.id))
  const markDoneAndNext = () => run(async () => {
    await markJobStageDone(job.id)
    if (next) await moveJobStage(job.id, next.stageKey)
  })

  // Skipped stages are not shown (2.2.7): a job's bar is the stages it goes
  // through. The stage the job is at always shows, as an ordinary current
  // stage, even if it was skipped (moved there from the board): Next and Back
  // work from it, and there is nothing to warn about. Whoever may edit the
  // stages can show the skipped ones to take a skip back.
  const skippedCount = lines.filter(l => l.state === 'skipped').length
  const shownLines = visibleStageLines(lines, showSkipped && mayEdit)
  // Each step's icon, and on a milling / printing step the machine the job's items name (item 15).
  const machines = [...new Set((job.work_items ?? []).map(i => i.masina?.trim()).filter((m): m is string => !!m))]
  const stepLook = (key: string) => {
    const icon = stageIconOf({ key, label: label(key), icon: stageMap[key]?.icon })
    return { icon, machine: (icon === 'milling' || icon === 'printing') && machines.length ? machines.join(', ') : null }
  }
  // A flow job (sql/159) holds a step once per item: each is its own entry, named by its row.
  const flow = stages.some(s => (s.itemIds ?? null) !== null)
  const items: StageBarItem[] = shownLines.map(l => ({
    key: l.stageKey,
    id: l.id,
    label: label(l.stageKey),
    hex: stageMap[l.stageKey]?.hex ?? '#94A3B8',
    ...stepLook(l.stageKey),
    state: finished && l.state === 'current' ? 'done' : l.state,
    started: l.startedAt !== null,
    startedBy: l.startedBy,
    people: l.people,
    // The stage the job is at can be skipped too: the job then moves on to the
    // next active stage (lib/jobStages skipStage), if this person may move it there.
    canSkip: l.state === 'skipped' || l.state === 'upcoming'
      || (l.state === 'current' && !l.skipped && !finished && next !== null && canNext.data === true),
  }))
  const phone = size === 'lg'
  const goNext = () => { if (next) void moveTo(next.stageKey) }
  const goBack = () => { if (previous) void moveTo(previous.stageKey) }

  // A move says why it was refused for that move (lib/stageMoveError): a stage
  // switched off on the job (the bar is behind another computer's skip) is
  // not "no permission".
  function moveTo(to: string) {
    return run(() => moveJobStage(job.id, to), async e => {
      const why = await explainStageMove(e, job.id, to)
      if (why.mayTurnOn) setTurnOn(to)
      return why.message
    })
  }

  async function run(action: () => Promise<void>, explain: (e: unknown) => Promise<string> = async e => describeError(e)) {
    setError(null)
    setTurnOn(null)
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(await explain(e))
    } finally {
      setBusy(false)
      refresh(job.id)
    }
  }

  const btn = size === 'lg' ? 'min-h-[44px] px-4 text-sm' : 'px-3 py-1 text-xs'

  return (
    <section aria-label={t('workflow.stagesTitle')} className="space-y-3">
      <StageBar
        items={items}
        everyone={everyone}
        editable={mayEdit}
        size={size}
        busy={busy}
        onPeople={(ref, people) => void run(() => {
          const line = lines.find(l => l.id === ref)
          if (!line) return Promise.resolve()
          return flow ? setJobNodePeople(line.id, people) : setJobStagePeople(job.id, line.stageKey, people)
        })}
        onSkip={(ref, skipped) => void run(() => {
          const line = lines.find(l => l.id === ref)
          if (!line) return Promise.resolve()
          if (flow) return setJobNodeSkipped(line.id, skipped)
          return skipped ? skipStage(job.id, lines, line.stageKey) : setJobStageSkipped(job.id, line.stageKey, false)
        })}
      />

      {mayEdit && skippedCount > 0 && (
        <button type="button" onClick={() => setShowSkipped(v => !v)} className="text-xs text-ink-muted underline-offset-2 hover:underline">
          {showSkipped ? t('workflow.hideSkipped') : t('workflow.showSkipped', { n: skippedCount })}
        </button>
      )}

      {/* The phone: "Done" for the step's doer (2.3.2). */}
      {phone && markable && (
        <button type="button" disabled={busy} onClick={() => void (next && canNext.data === true ? markDoneAndNext() : markDone())}
          className="btn-primary flex min-h-[56px] w-full items-center justify-center gap-2 text-lg font-semibold">
          <Check size={20} aria-hidden="true" /> {next && canNext.data === true ? t('workflow.doneNext') : t('workflow.markDone')}
        </button>
      )}
      {phone && markable && next && canNext.data === true && (
        <button type="button" disabled={busy} onClick={() => void markDone()}
          className="btn-ghost mx-auto flex min-h-[44px] items-center gap-1 text-sm border border-ink-faint/30">
          <Check size={16} aria-hidden="true" /> {t('workflow.markDoneStay')}
        </button>
      )}
      {doneWaiting && (
        <p className="text-sm text-ink-muted">{t('workflow.doneWaiting')}</p>
      )}

      {/* The phone: one big button to move on, a smaller one back (2.2.6). */}
      {phone && !markable && next && canNext.data === true && (
        <button type="button" disabled={busy} onClick={goNext}
          className="btn-primary flex min-h-[56px] w-full items-center justify-center gap-2 text-lg font-semibold">
          {t('workflow.moveToNextStage')} <ArrowRight size={20} aria-hidden="true" />
        </button>
      )}
      {phone && previous && canPrevious.data === true && (
        <button type="button" disabled={busy} onClick={goBack}
          className="btn-ghost mx-auto flex min-h-[44px] items-center gap-1 text-sm">
          <ArrowLeft size={16} aria-hidden="true" /> {t('workflow.back')}
        </button>
      )}

      {turnIn !== null && (
        <p className="text-xs text-ink-muted">
          {turnIn === 0 ? t('workflow.myTurnNext') : t('workflow.myTurnIn', { n: turnIn })}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!phone && previous && canPrevious.data === true && (
          <button type="button" disabled={busy} onClick={goBack}
            className={`btn-ghost flex items-center gap-1 border border-ink-faint/30 ${btn}`}>
            <ArrowLeft size={14} aria-hidden="true" /> {t('workflow.previousStage')}
          </button>
        )}
        {startable && (
          <button type="button" disabled={busy} onClick={() => void run(() => startJobStage(job.id))}
            className={`btn-ghost flex items-center gap-1 border border-ink-faint/30 ${btn}`}>
            <Play size={14} aria-hidden="true" /> {t('workflow.iStarted')}
          </button>
        )}
        {!phone && markable && (
          <button type="button" disabled={busy} onClick={() => void markDone()}
            className={`btn-ghost flex items-center gap-1 border border-ink-faint/30 ${btn}`}>
            <Check size={14} aria-hidden="true" /> {t('workflow.markDone')}
          </button>
        )}
        {!phone && markable && next && canNext.data === true && (
          <button type="button" disabled={busy} onClick={() => void markDoneAndNext()}
            className={`btn-primary flex items-center gap-1 ${btn}`}>
            <Check size={14} aria-hidden="true" /> {t('workflow.doneNext')} <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
        {!phone && next && canNext.data === true && (
          <button type="button" disabled={busy} onClick={goNext}
            className={`btn-ghost flex items-center gap-1 border border-accent/40 text-accent ${btn}`}>
            {t('workflow.nextStage')} <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
        {mayEdit && canAddStage && (
          <button type="button" onClick={() => setAdding(a => !a)} className={`btn-ghost ml-auto flex items-center gap-1 ${btn}`}>
            <Plus size={12} aria-hidden="true" /> {t('workflow.addStage')}
          </button>
        )}
      </div>

      {adding && mayEdit && (
        <AddStage
          options={clinicStages.filter(s => !lines.some(l => l.stageKey === s.key)).map(s => ({ key: s.key, label: s.label }))}
          after={lines.map(l => ({ key: l.stageKey, label: label(l.stageKey) }))}
          busy={busy}
          onAdd={(stage, after) => void run(async () => { await addJobStage(job.id, stage, after); setAdding(false) })}
        />
      )}
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      {turnOn && (
        <button type="button" disabled={busy}
          onClick={() => { const to = turnOn; void run(async () => { await setJobStageSkipped(job.id, to, false); await moveJobStage(job.id, to) }) }}
          className={`btn-primary font-semibold ${phone ? 'min-h-[48px] w-full text-base' : 'min-h-[36px] px-4 text-sm'}`}>
          {t('workflow.turnOnAndMove')}
        </button>
      )}
    </section>
  )
}

function AddStage({ options, after, busy, onAdd }: {
  options: { key: string; label: string }[]
  after: { key: string; label: string }[]
  busy: boolean
  onAdd: (stage: string, after: string | null) => void
}) {
  const [stage, setStage] = useState(options[0]?.key ?? '')
  const [where, setWhere] = useState<string>(after[after.length - 1]?.key ?? '')
  if (options.length === 0) return <p className="text-xs text-ink-muted">{t('workflow.noMoreStages')}</p>
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <select className="input w-40" value={stage} onChange={e => setStage(e.target.value)} aria-label={t('workflow.addStage')}>
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
      <select className="input w-44" value={where} onChange={e => setWhere(e.target.value)} aria-label={t('workflow.addAfter')}>
        <option value="">{t('workflow.atTheStart')}</option>
        {after.map(o => <option key={o.key} value={o.key}>{t('workflow.afterStage', { stage: o.label })}</option>)}
      </select>
      <button type="button" disabled={busy || !stage} onClick={() => onAdd(stage, where || null)} className="btn-ghost border border-ink-faint/30">
        {t('workflow.addStage')}
      </button>
    </div>
  )
}
