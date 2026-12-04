/**
 * The patient card's first tab, Mouth & history (the board PatientMouth,
 * Kevin 2026-12-01): the patient's mouth today on the same mouth map as Add
 * Job, built from every job (mouthToday); a click on a tooth shows its
 * history, its hand mark, the files of its jobs and "New job on 21"; every
 * job below, in the job history table.
 *
 * With treatment plans (docs/PLAN-TREATMENT-PLAN.md 8.1): "Show plan" draws
 * the accepted (else the latest) plan's chosen option dashed over the mouth
 * today, and a tooth's card offers "Plan on 21" (the builder with that tooth
 * picked) to someone who may make plans.
 *
 * A tooth's card is one timeline, newest first: its jobs, the visits that
 * name it (sql/182, visits.teeth; visits.read; a click opens the visit with
 * visits.write) and its history entries (sql/184: "+ Note on 21", the history
 * from before Wivo, corrections as new entries; patients.write to write).
 * Its files: the files of its jobs and the patient's own files that show it
 * (sql/183).
 *
 * The time slider (docs/PLAN-PATIENT-CARD.md 8): the map as it was on a day
 * (mouthOn), from the dated jobs, history entries and hand marks; the tooth's
 * timeline then shows only what had happened by that day. "Today" goes back;
 * "Show plan" draws the plan over whichever day is shown.
 */
import { useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { format, parseISO, isValid } from 'date-fns'
import { CalendarClock, ClipboardList, History, NotebookPen, Plus, Paperclip, Smile } from 'lucide-react'
import { chartTeeth, restorationLabel, teethLabel, teethOf } from '@shared/case'
import { NaturalShadeField } from './NaturalShadeField'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import type { Visit } from '../../types/visit'
import { VISIT_STATUS_HEX, VISIT_STATUS_LABEL } from '../../types/visit'
import { stageChipStyle } from '../../config/pipeline'
import type { ManualToothStatus } from '../../types/teeth'
import { useWorkTypes, useToothChart } from '@/stores/useSettings'
import { usePipeline } from '../../context/PipelineContext'
import { usePermissions } from '../../hooks/usePermissions'
import { usePatientTeeth, useSetToothStatus, useClearToothStatus } from '../../hooks/usePatientTeeth'
import { jobFileListQuery, fileTypeLabel, type JobFileRow } from '../Files/JobFiles'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import { TOOTH_STATE_MAP } from '../../config/teeth'
import { MOUTH_COLOR, MOUTH_KINDS, mouthDays, mouthOn, mouthToday, type DatedMark, type MouthKind, type ToothEntry } from './mouthToday'
import { toothTimeline } from './toothTimeline'
import { ToothEntryForm, ToothHistoryItem, confirmStrike, type EntryDraft } from './ToothHistory'
import { chainsOnTooth, shownVersion, toothChains, type NewToothEntry, type ToothChain, type ToothHistoryRow } from '../../lib/toothHistory'
import { fileDay, filesOnTooth, type PatientFile } from '../../lib/patientFiles'
import { todayLocal } from '../../lib/patientConsents'
import { patientFileKindLabel } from './PatientFilesPanel'
import { EXTRACTION_RED } from '../NewJobWizard/case/chartModel'
import type { ShownPlan } from '../TreatmentPlan/shownPlan'
import { JobHistoryPanel } from './JobHistoryPanel'
import { PanelCard } from './PanelCard'
import { t, dateLocale } from '@/lib/i18n'

export const MOUTH_KIND_LABEL = (k: MouthKind): string => ({
  crown: t('patients.kindCrown'), veneer: t('patients.kindVeneer'), inlay: t('patients.kindInlay'),
  implant: t('patients.kindImplant'), bridge: t('patients.kindBridge'), denture: t('patients.kindDenture'),
  treated: t('patients.kindTreated'), planned: t('patients.kindPlanned'), missing: t('patients.kindMissing'),
})[k]

const MARKS: ManualToothStatus[] = ['ravi', 'puudub', 'terve']

const dayText = (s: string | null | undefined): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : '—'
}

/** A job on the tooth's timeline: its work, teeth, whether finished; a click opens the job. */
function JobRow({ e, orderRefs, onJobClick }: { e: ToothEntry; orderRefs: Map<string, string>; onJobClick: (job: Job) => void }) {
  return (
    <button type="button" onClick={() => onJobClick(e.job)}
      className={`w-full rounded-xl border p-2.5 text-left hover:bg-bg-sidebar ${e.current ? 'border-accent/50' : 'border-ink-faint/20'}`}>
      <span className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0 break-words font-semibold">
          {entryTitle(e)}
          <span className="font-normal text-ink-muted"> · {teethLabel(teethOf(e.item))}</span>
        </span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${e.done ? 'bg-emerald-500/15 text-emerald-800' : 'bg-blue-500/15 text-blue-800'}`}>
          {e.done ? t('patients.jobFinished') : t('patients.jobInProduction')}
        </span>
      </span>
      <span className="block text-xs text-ink-muted">
        {[dayText(e.job.kuupaev), orderRefs.get(e.job.id), [e.item.materjal, e.item.shade?.base].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
      </span>
    </button>
  )
}

/** A visit on the tooth's timeline: its day, type, doctor and state; a click opens it (visits.write). */
function VisitRow({ v, onVisitClick }: { v: Visit; onVisitClick?: (visit: Visit) => void }) {
  const body = (
    <>
      <CalendarClock size={12} className="flex-shrink-0 text-ink-faint" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">
        <span className="font-semibold tabular-nums">{dayText(v.algus)}</span>
        {[t('patients.timelineVisit'), v.tyyp, v.arst].filter(x => x?.trim()).map((x, i) => `${i ? ' · ' : ' '}${x}`).join('')}
      </span>
      <span className="flex-shrink-0 rounded-full px-1.5 text-[10px] font-medium" style={stageChipStyle(VISIT_STATUS_HEX[v.staatus])}>
        {VISIT_STATUS_LABEL[v.staatus]}
      </span>
    </>
  )
  return onVisitClick
    ? <button type="button" onClick={() => onVisitClick(v)} className="flex w-full items-center gap-2 rounded-xl border border-ink-faint/20 px-2.5 py-1.5 text-left text-xs hover:bg-bg-sidebar" data-tooth-visit>{body}</button>
    : <span className="flex items-center gap-2 rounded-xl border border-ink-faint/20 px-2.5 py-1.5 text-xs" data-tooth-visit>{body}</span>
}

/** The patient's visits that name this tooth (sql/182), newest first: by id, or unlinked with the patient's name (as the visits panel). */
export function visitsOnTooth(visits: readonly Visit[], patient: Pick<Patient, 'id' | 'nimi'>, tooth: number): Visit[] {
  const key = patient.nimi.trim().toLowerCase()
  return visits
    .filter(v => (v.patient_id === patient.id || (!v.patient_id && v.patsient.trim().toLowerCase() === key)) && (v.teeth ?? []).includes(tooth))
    .sort((a, b) => b.algus.localeCompare(a.algus))
}

export function PatientMouthTab({ patient, patientJobs, orderRefs, onJobClick, onRevisionClick, onNewJob, onError, initialTooth, plan, initialShowPlan, onPlanTooth, visits, onVisitClick, onNewVisit,
  toothHistory, onAddToothEntry, patientFiles, onOpenPatientFile, initialDay, today = todayLocal() }: {
  patient: Patient
  patientJobs: Job[]
  orderRefs: Map<string, string>
  onJobClick: (job: Job) => void
  onRevisionClick?: (job: Job, revisionId: string) => void
  /** Add Job with this patient and these teeth; absent where it cannot be opened from here. */
  onNewJob?: (teeth: number[]) => void
  onError: (err: unknown) => void
  /** The tooth shown first (the chart preview); none: "Click a tooth". */
  initialTooth?: number
  /** The plan "Show plan" draws (useShownPlan); absent without treatment plans or without a plan. */
  plan?: ShownPlan | null
  /** "Show plan" on when the tab opens (the preview). */
  initialShowPlan?: boolean
  /** "Plan on 21": the builder with these teeth picked; absent without treatment_plans.write. */
  onPlanTooth?: (teeth: number[]) => void
  /** The clinic's visits (visits.read; useVisits in the card): a tooth's card lists the patient's that name it. Absent: none listed. */
  visits?: readonly Visit[]
  /** Opens a visit (visits.write); absent: the visits are listed, not opened. */
  onVisitClick?: (visit: Visit) => void
  /** "+ Visit on 21": a new visit about these teeth (visits.write, a database with sql/182). */
  onNewVisit?: (teeth: number[]) => void
  /** The patient's tooth history rows (sql/184, useToothHistory); absent: a database without it. */
  toothHistory?: readonly ToothHistoryRow[]
  /** Writes an entry (patients.write, sql/184): "+ Note on 21", from before Wivo, a correction. */
  onAddToothEntry?: (e: Omit<NewToothEntry, 'patientId'>) => Promise<void>
  /** The patient's own files (sql/183): a tooth's card lists those that show it. */
  patientFiles?: readonly PatientFile[]
  /** Opens one of them (through file-link). */
  onOpenPatientFile?: (f: PatientFile) => void
  /** The time slider's day when the tab opens (the preview); none: today. */
  initialDay?: string
  /** Today (YYYY-MM-DD), the slider's last stop. */
  today?: string
}) {
  const { types } = useWorkTypes()
  const toothChart = useToothChart()
  const { doneStageKey } = usePipeline()
  const { data: teethRows = [] } = usePatientTeeth()
  const marks = useMemo(
    () => new Map(teethRows.filter(r => r.patient_id === patient.id).map(r => [r.fdi, r] as const)),
    [teethRows, patient.id])
  const statusMarks = useMemo(() => new Map([...marks].map(([fdi, r]) => [fdi, r.staatus] as const)), [marks])
  const datedMarks = useMemo(() => new Map<number, DatedMark>([...marks].map(([fdi, r]) => [fdi, { staatus: r.staatus, updated_at: r.updated_at }])), [marks])
  const chains = useMemo(() => toothChains(toothHistory ?? []), [toothHistory])
  const toothVisits = useMemo(() => (visits ?? []).filter(v => v.patient_id === patient.id && (v.teeth ?? []).length > 0), [visits, patient.id])
  const days = useMemo(() => mouthDays({ jobs: patientJobs, chains, marks: datedMarks, visits: toothVisits, today }),
    [patientJobs, chains, datedMarks, toothVisits, today])
  // The time slider: null is today.
  const [day, setDay] = useState<string | null>(initialDay && initialDay < today ? initialDay : null)
  const mouth = useMemo(() => (day
    ? mouthOn(day, patientJobs, types, datedMarks, doneStageKey, chains)
    : mouthToday(patientJobs, types, statusMarks, doneStageKey, chains)),
  [day, patientJobs, types, datedMarks, statusMarks, doneStageKey, chains])
  const [tooth, setTooth] = useState<number | null>(initialTooth ?? null)
  const [showPlan, setShowPlan] = useState(!!initialShowPlan)
  const layer = showPlan && plan ? plan.layer : undefined
  const chart = chartTeeth(toothChart, layer ? { items: [...mouth.kase.items, ...layer.kase.items], missing: mouth.kase.missing } : mouth.kase)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4 items-start">
        <PanelCard title={day ? t('patients.mouthOn', { date: dayLabel(day) }) : t('patients.mouthToday')} icon={Smile}>
          {days.length > 0 && <TimeSlider days={days} day={day} onDay={setDay} />}
          {plan && (
            <div className="flex flex-wrap items-center gap-2" data-show-plan>
              <button type="button" aria-pressed={showPlan} onClick={() => setShowPlan(v => !v)}
                className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${showPlan ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
                <ClipboardList size={14} aria-hidden="true" /> {t('plan.showPlan')}
              </button>
              {showPlan && (
                <span className="text-xs text-ink-muted" data-shown-plan>
                  {t('plan.shownPlan', { n: plan.plan.version, label: plan.option.label, status: planStatusWord(plan.plan.status) })}
                </span>
              )}
            </div>
          )}
          <div data-patient-mouth className="surface-warm mx-auto w-full max-w-[560px] rounded-xl">
            <CaseChart kase={mouth.kase} colors={mouth.colors} selection={tooth != null ? [tooth] : []} anchor={null} activeId={null}
              mirror={false} chart={chart} minWidth={320} noGroupLegend plan={layer}
              onTooth={n => setTooth(n)} onSweep={(_teeth, start) => setTooth(start)} onMenu={n => setTooth(n)} />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label={t('patients.mouthToday')}>
            {MOUTH_KINDS.filter(k => mouth.shown.has(k)).map(k => (
              <li key={k} className="flex items-center gap-1.5 text-xs text-ink-soft">
                <span aria-hidden="true" className={`h-3 w-3 rounded-full ${k === 'missing' ? 'border border-dashed border-ink-faint' : ''}`}
                  style={k === 'missing' ? undefined : { background: MOUTH_COLOR[k] }} />
                {MOUTH_KIND_LABEL(k)}
              </li>
            ))}
            {layer && (
              <>
                <li className="flex items-center gap-1.5 text-xs text-ink-soft"><span aria-hidden="true" className="h-3 w-3 rounded-sm border-2 border-dashed border-accent" />{t('plan.legendPlanned')}</li>
                <li className="flex items-center gap-1.5 text-xs text-ink-soft"><span aria-hidden="true" className="text-base font-black leading-none" style={{ color: EXTRACTION_RED }}>×</span>{t('plan.legendExtraction')}</li>
              </>
            )}
          </ul>
          <p className="text-xs text-ink-muted">{day ? t('patients.mouthOnHint') : t('patients.mouthHint')}</p>
          <NaturalShadeField patient={patient} onError={onError} />
        </PanelCard>

        <ToothCard tooth={tooth} entries={tooth != null ? mouth.history.get(tooth) ?? [] : []}
          kind={tooth != null ? kindOfTooth(tooth, mouth) : null}
          mark={tooth != null && (!day || (marks.get(tooth)?.updated_at ?? '').slice(0, 10) <= day) ? marks.get(tooth) ?? null : null}
          patientId={patient.id} orderRefs={orderRefs} onJobClick={onJobClick} onNewJob={day ? undefined : onNewJob} onPlanTooth={day ? undefined : onPlanTooth} onError={onError}
          visits={visits && tooth != null ? visitsOnTooth(visits, patient, tooth) : undefined} onVisitClick={onVisitClick} onNewVisit={day ? undefined : onNewVisit}
          chains={toothHistory && tooth != null ? chainsOnTooth(chains, tooth) : undefined}
          onAddEntry={onAddToothEntry && !day ? onAddToothEntry : undefined}
          patientFiles={patientFiles && tooth != null ? filesOnTooth(patientFiles, tooth) : undefined} onOpenPatientFile={onOpenPatientFile}
          day={day} />
      </div>

      <JobHistoryPanel jobs={patientJobs} orderRefs={orderRefs} onJobClick={onJobClick} onRevisionClick={onRevisionClick} />
    </div>
  )
}

const dayLabel = (d: string): string => {
  const x = parseISO(d)
  return isValid(x) ? format(x, 'd MMM yyyy', { locale: dateLocale }) : d
}

/**
 * The time slider: a stop on every day something happened (mouthDays), and
 * Today. Moving it shows the mouth as it was at the end of that day.
 */
export function TimeSlider({ days, day, onDay }: { days: readonly string[]; day: string | null; onDay: (d: string | null) => void }) {
  // A day between two stops sits on the last stop before it.
  const at = day ? Math.max(0, days.filter(d => d <= day).length - 1) : days.length
  return (
    <div className="flex flex-wrap items-center gap-2" data-time-slider>
      <History size={14} className="text-ink-faint" aria-hidden="true" />
      <input type="range" min={0} max={days.length} step={1} value={at} aria-label={t('patients.timeSlider')}
        aria-valuetext={day ? dayLabel(day) : t('patients.timeToday')}
        onChange={e => { const i = Number(e.target.value); onDay(i >= days.length ? null : days[i]) }}
        className="min-w-[160px] flex-1 accent-[var(--accent,#2563c4)]" />
      <span className="min-w-[88px] text-xs font-semibold tabular-nums" data-time-day>{day ? dayLabel(day) : t('patients.timeToday')}</span>
      <button type="button" aria-pressed={day == null} onClick={() => onDay(null)} disabled={day == null}
        className={`min-h-[28px] rounded-lg border px-2 text-xs font-semibold ${day == null ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
        {t('patients.timeToday')}
      </button>
    </div>
  )
}

const planStatusWord = (s: ShownPlan['plan']['status']): string => ({
  draft: t('plan.statusDraft'), presented: t('plan.statusPresented'), accepted: t('plan.statusAccepted'),
  replaced: t('plan.statusReplaced'), declined: t('plan.statusDeclined'), cancelled: t('plan.statusCancelled'),
})[s]

/** "Implant bridge · Zirkoonsild": the kind, and the work type when it says something else. */
export function entryTitle(e: Pick<ToothEntry, 'item'>): string {
  const kind = restorationLabel(e.item.restoration ?? 'other')
  const type = e.item.too?.trim()
  return type && type.toLowerCase() !== kind.toLowerCase() ? `${kind} · ${type}` : kind
}

function kindOfTooth(tooth: number, mouth: ReturnType<typeof mouthToday>): MouthKind | null {
  if (mouth.kase.missing.includes(tooth)) return 'missing'
  const item = mouth.kase.items.find(i => teethOf(i).includes(tooth))
  return item ? mouth.kinds.get(item.id) ?? null : null
}

/**
 * One tooth: what it is (today, or on the slider's day), its timeline (jobs,
 * visits, history entries; newest first), its hand mark, its files (its
 * jobs' and the patient's own), and a new job, visit, plan or note on it.
 */
export function ToothCard({ tooth, entries, kind, mark, patientId, orderRefs, onJobClick, onNewJob, onPlanTooth, onError, visits, onVisitClick, onNewVisit,
  chains, onAddEntry, patientFiles, onOpenPatientFile, day = null }: {
  tooth: number | null
  entries: ToothEntry[]
  kind: MouthKind | null
  mark: { staatus: ManualToothStatus; markus: string | null } | null
  patientId: string
  orderRefs: Map<string, string>
  onJobClick: (job: Job) => void
  onNewJob?: (teeth: number[]) => void
  /** "Plan on 21" (treatment_plans.write, the module, the clinical side); absent otherwise. */
  onPlanTooth?: (teeth: number[]) => void
  onError: (err: unknown) => void
  /** The visits naming this tooth (visitsOnTooth); absent without visits.read. */
  visits?: Visit[]
  onVisitClick?: (visit: Visit) => void
  onNewVisit?: (teeth: number[]) => void
  /** This tooth's history entries (sql/184); absent: a database without them. */
  chains?: ToothChain[]
  /** Writes an entry (patients.write); absent: no "+ Note", no Correct. */
  onAddEntry?: (e: Omit<NewToothEntry, 'patientId'>) => Promise<void>
  /** The patient's own files that show this tooth (sql/183). */
  patientFiles?: PatientFile[]
  onOpenPatientFile?: (f: PatientFile) => void
  /** The slider's day; null: today. */
  day?: string | null
}) {
  const canMark = usePermissions().can('patients.write')
  // The entry form: a new note (null) or the correction of an entry.
  const [form, setForm] = useState<{ correcting: ToothChain | null } | null>(null)
  const setMark = useSetToothStatus()
  const clearMark = useClearToothStatus()
  const jobs = useMemo(() => [...new Map(entries.map(e => [e.job.id, e.job])).values()], [entries])
  const files = useQueries({ queries: jobs.map(j => jobFileListQuery(j.id)) })

  if (tooth == null) {
    return (
      <PanelCard title={t('patients.toothTitle', { n: '' }).trim()}>
        <p className="text-sm text-ink-muted">{t('patients.toothPick')}</p>
      </PanelCard>
    )
  }

  const shownFiles: { job: Job; file: JobFileRow }[] = jobs.flatMap((job, i) =>
    (files[i]?.data ?? []).filter(f => f.is_active).map(file => ({ job, file })))
  const ownFiles = (patientFiles ?? []).filter(f => !day || fileDay(f) <= day)
  const timeline = toothTimeline({ entries, visits, chains, day })
  const anyVisits = timeline.some(i => i.kind === 'visit')

  const saveEntry = async (d: EntryDraft) => {
    if (!onAddEntry) return
    await onAddEntry({ ...d, fdi: tooth })
    setForm(null)
  }
  const strike = async (c: ToothChain) => {
    if (!onAddEntry || !(await confirmStrike())) return
    const v = shownVersion(c)
    try {
      await onAddEntry({ fdi: tooth, day: v.happened_on.slice(0, 10), precision: v.date_precision, source: v.source, state: null, material: null, body: '', amends: c.id, struck: true })
    } catch (e) { onError(e) }
  }

  const markTo = (next: ManualToothStatus | null) => {
    const done = { onError }
    if (next === null) clearMark.mutate({ patient_id: patientId, fdi: tooth }, done)
    else setMark.mutate({ patient_id: patientId, fdi: tooth, staatus: next, markus: mark?.markus ?? null }, done)
  }

  return (
    <section className="card p-4 space-y-3" aria-label={t('patients.toothTitle', { n: tooth })} data-tooth-card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold">{t('patients.toothTitle', { n: tooth })}</h3>
        {kind && <span className="text-sm text-ink-muted">{day ? t('patients.toothThen') : t('patients.toothToday')}: {MOUTH_KIND_LABEL(kind)}</span>}
      </div>

      {timeline.length === 0
        ? <p className="text-sm text-ink-muted">{t('patients.toothNothing')}</p>
        : (
          <ol className="space-y-2" data-tooth-timeline {...(anyVisits ? { 'data-tooth-visits': '' } : {})}>
            {timeline.map(i => i.kind === 'history' ? (
              <li key={`h:${i.chain.id}`}>
                <ToothHistoryItem chain={i.chain}
                  onCorrect={onAddEntry && canMark ? c => setForm({ correcting: c }) : undefined}
                  onStrike={onAddEntry && canMark ? c => void strike(c) : undefined} />
              </li>
            ) : i.kind === 'visit' ? (
              <li key={`v:${i.visit.id}`}><VisitRow v={i.visit} onVisitClick={onVisitClick} /></li>
            ) : (
              <li key={`${i.entry.key}`}><JobRow e={i.entry} orderRefs={orderRefs} onJobClick={onJobClick} /></li>
            ))}
          </ol>
        )}

      {form && onAddEntry && (
        <ToothEntryForm key={form.correcting?.id ?? 'new'} tooth={tooth} correcting={form.correcting} onSave={saveEntry} onCancel={() => setForm(null)} />
      )}

      {mark && (
        <p className="text-sm text-ink-soft">
          {t('patients.markedByHand', { status: TOOTH_STATE_MAP[mark.staatus].label })}{mark.markus ? ` · ${mark.markus}` : ''}
        </p>
      )}

      {(shownFiles.length > 0 || ownFiles.length > 0) && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('patients.toothFiles', { n: tooth })}</p>
          <ul className="flex flex-wrap gap-1.5">
            {ownFiles.map(f => (
              <li key={f.id}>
                <button type="button" onClick={() => onOpenPatientFile?.(f)} disabled={!onOpenPatientFile} title={patientFileKindLabel(f.kind)} data-tooth-patient-file
                  className="flex max-w-full items-center gap-1 rounded-lg border border-accent/30 px-2 py-1 text-xs hover:bg-bg-sidebar">
                  <Paperclip size={12} aria-hidden="true" /><span className="break-all">{patientFileKindLabel(f.kind)} · {dayText(fileDay(f))}</span>
                </button>
              </li>
            ))}
            {shownFiles.map(({ job, file }) => (
              <li key={file.id}>
                <button type="button" onClick={() => onJobClick(job)} title={fileTypeLabel(file.type)}
                  className="flex max-w-full items-center gap-1 rounded-lg border border-ink-faint/30 px-2 py-1 text-xs hover:bg-bg-sidebar">
                  <Paperclip size={12} aria-hidden="true" /><span className="break-all">{file.file_name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canMark && !day && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('patients.markByHand')}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('patients.markByHand')}>
            {MARKS.map(m => (
              <button key={m} type="button" aria-pressed={mark?.staatus === m} onClick={() => markTo(m)}
                className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-semibold ${mark?.staatus === m ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
                {TOOTH_STATE_MAP[m].label}
              </button>
            ))}
            {mark && (
              <button type="button" onClick={() => markTo(null)} className="min-h-[32px] rounded-lg border border-ink-faint/30 px-2.5 text-xs text-ink-soft hover:bg-bg-sidebar">
                {t('patients.markClear')}
              </button>
            )}
          </div>
        </div>
      )}

      {onAddEntry && canMark && !form && (
        <button type="button" onClick={() => setForm({ correcting: null })} className="btn-ghost w-full justify-center border border-ink-faint/30" data-note-on-tooth>
          <NotebookPen size={16} aria-hidden="true" /> {t('patients.noteOnTooth', { n: tooth })}
        </button>
      )}
      {onNewJob && (
        <button type="button" onClick={() => onNewJob([tooth])} className="btn-primary w-full justify-center">
          <Plus size={16} aria-hidden="true" /> {t('patients.newJobOnTooth', { n: tooth })}
        </button>
      )}
      {onNewVisit && (
        <button type="button" onClick={() => onNewVisit([tooth])} className="btn-ghost w-full justify-center border border-ink-faint/30" data-visit-on-tooth>
          <CalendarClock size={16} aria-hidden="true" /> {t('patients.visitOnTooth', { n: tooth })}
        </button>
      )}
      {onPlanTooth && (
        <button type="button" onClick={() => onPlanTooth([tooth])} className="btn-ghost w-full justify-center border border-ink-faint/30" data-plan-on-tooth>
          <ClipboardList size={16} aria-hidden="true" /> {t('plan.planOnTooth', { n: tooth })}
        </button>
      )}
    </section>
  )
}
