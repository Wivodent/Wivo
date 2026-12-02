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
 * A tooth's card lists the visits that name it (sql/182, visits.teeth;
 * visits.read), newest first; a click opens the visit (visits.write).
 */
import { useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { format, parseISO, isValid } from 'date-fns'
import { CalendarClock, ClipboardList, Plus, Paperclip, Smile } from 'lucide-react'
import { chartTeeth, restorationLabel, teethLabel, teethOf } from '@shared/case'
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
import { MOUTH_COLOR, MOUTH_KINDS, mouthToday, type MouthKind, type ToothEntry } from './mouthToday'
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

const day = (s: string | null | undefined): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : '—'
}

/** The patient's visits that name this tooth (sql/182), newest first: by id, or unlinked with the patient's name (as the visits panel). */
export function visitsOnTooth(visits: readonly Visit[], patient: Pick<Patient, 'id' | 'nimi'>, tooth: number): Visit[] {
  const key = patient.nimi.trim().toLowerCase()
  return visits
    .filter(v => (v.patient_id === patient.id || (!v.patient_id && v.patsient.trim().toLowerCase() === key)) && (v.teeth ?? []).includes(tooth))
    .sort((a, b) => b.algus.localeCompare(a.algus))
}

export function PatientMouthTab({ patient, patientJobs, orderRefs, onJobClick, onRevisionClick, onNewJob, onError, initialTooth, plan, initialShowPlan, onPlanTooth, visits, onVisitClick, onNewVisit }: {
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
}) {
  const { types } = useWorkTypes()
  const toothChart = useToothChart()
  const { doneStageKey } = usePipeline()
  const { data: teethRows = [] } = usePatientTeeth()
  const marks = useMemo(
    () => new Map(teethRows.filter(r => r.patient_id === patient.id).map(r => [r.fdi, r] as const)),
    [teethRows, patient.id])
  const statusMarks = useMemo(() => new Map([...marks].map(([fdi, r]) => [fdi, r.staatus] as const)), [marks])
  const mouth = useMemo(() => mouthToday(patientJobs, types, statusMarks, doneStageKey), [patientJobs, types, statusMarks, doneStageKey])
  const [tooth, setTooth] = useState<number | null>(initialTooth ?? null)
  const [showPlan, setShowPlan] = useState(!!initialShowPlan)
  const layer = showPlan && plan ? plan.layer : undefined
  const chart = chartTeeth(toothChart, layer ? { items: [...mouth.kase.items, ...layer.kase.items], missing: mouth.kase.missing } : mouth.kase)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4 items-start">
        <PanelCard title={t('patients.mouthToday')} icon={Smile}>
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
          <div data-patient-mouth className="mx-auto w-full max-w-[560px]">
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
          <p className="text-xs text-ink-muted">{t('patients.mouthHint')}</p>
        </PanelCard>

        <ToothCard tooth={tooth} entries={tooth != null ? mouth.history.get(tooth) ?? [] : []}
          kind={tooth != null ? kindOfTooth(tooth, mouth) : null}
          mark={tooth != null ? marks.get(tooth) ?? null : null}
          patientId={patient.id} orderRefs={orderRefs} onJobClick={onJobClick} onNewJob={onNewJob} onPlanTooth={onPlanTooth} onError={onError}
          visits={visits && tooth != null ? visitsOnTooth(visits, patient, tooth) : undefined} onVisitClick={onVisitClick} onNewVisit={onNewVisit} />
      </div>

      <JobHistoryPanel jobs={patientJobs} orderRefs={orderRefs} onJobClick={onJobClick} onRevisionClick={onRevisionClick} />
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

/** One tooth: what it is today, every job on it (newest first), its hand mark, its jobs' files, and a new job on it. */
export function ToothCard({ tooth, entries, kind, mark, patientId, orderRefs, onJobClick, onNewJob, onPlanTooth, onError, visits, onVisitClick, onNewVisit }: {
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
}) {
  const canMark = usePermissions().can('patients.write')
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

  const markTo = (next: ManualToothStatus | null) => {
    const done = { onError }
    if (next === null) clearMark.mutate({ patient_id: patientId, fdi: tooth }, done)
    else setMark.mutate({ patient_id: patientId, fdi: tooth, staatus: next, markus: mark?.markus ?? null }, done)
  }

  return (
    <section className="card p-4 space-y-3" aria-label={t('patients.toothTitle', { n: tooth })} data-tooth-card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold">{t('patients.toothTitle', { n: tooth })}</h3>
        {kind && <span className="text-sm text-ink-muted">{t('patients.toothToday')}: {MOUTH_KIND_LABEL(kind)}</span>}
      </div>

      {entries.length === 0
        ? <p className="text-sm text-ink-muted">{t('patients.toothNothing')}</p>
        : (
          <ol className="space-y-2">
            {entries.map(e => (
              <li key={`${e.key}`}>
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
                    {[day(e.job.kuupaev), orderRefs.get(e.job.id), [e.item.materjal, e.item.shade?.base].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}

      {visits && visits.length > 0 && (
        <div className="space-y-1.5" data-tooth-visits>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('patients.toothVisits', { n: tooth })}</p>
          <ul className="space-y-1">
            {visits.map(v => {
              const body = (
                <>
                  <CalendarClock size={12} className="flex-shrink-0 text-ink-faint" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words">
                    <span className="font-semibold tabular-nums">{day(v.algus)}</span>
                    {[v.tyyp, v.arst].filter(x => x?.trim()).map(x => ` · ${x}`).join('')}
                  </span>
                  <span className="flex-shrink-0 rounded-full px-1.5 text-[10px] font-medium" style={stageChipStyle(VISIT_STATUS_HEX[v.staatus])}>
                    {VISIT_STATUS_LABEL[v.staatus]}
                  </span>
                </>
              )
              return (
                <li key={v.id}>
                  {onVisitClick
                    ? <button type="button" onClick={() => onVisitClick(v)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-xs hover:bg-bg-sidebar">{body}</button>
                    : <span className="flex items-center gap-2 px-1.5 py-1 text-xs">{body}</span>}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {mark && (
        <p className="text-sm text-ink-soft">
          {t('patients.markedByHand', { status: TOOTH_STATE_MAP[mark.staatus].label })}{mark.markus ? ` · ${mark.markus}` : ''}
        </p>
      )}

      {shownFiles.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('patients.toothFiles', { n: tooth })}</p>
          <ul className="flex flex-wrap gap-1.5">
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

      {canMark && (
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
