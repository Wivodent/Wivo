/**
 * The revision editor (2.5.0, Kevin's design "RevisionStart", 12 Dec): one
 * full-width editor in three steps, for Add revision and Edit revision alike.
 *
 *   1 Remake         where it starts again (the job's flow as a row of steps),
 *                    what went wrong, who pays, the new due date, Rush, Model.
 *   2 Teeth & work   Edit job's case editor (JobCaseEditor: Add Job's mouth
 *                    map, Case details and item fields), prefilled.
 *   3 Review         the summary, Done by, Designer, Print ID, Design ID,
 *                    "Paid", capsules, abutments, extra costs, the remake cost.
 *                    Save is here.
 *
 * Only the layout is new: every field writes what it wrote before (the save
 * below is the old one, unchanged). Who does a redone step stays the job's
 * step doers (sql/211). "Who pays" writes bill_to and client_price (sql/210);
 * "Paid" is another thing, kept as it was: Not paid = the lab's fault, nobody
 * is paid for the redo (earnings, sql/211).
 *
 * The step logic is in lib/revisionEditor (tested); revisionCase reads and
 * writes the work.
 */
import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import { debugLog } from '../Workers/DebugConsole'
import { Save, Loader2, Zap, Euro, Cpu, Check, X, ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import type { Job, Revision, StageKey } from '../../types/job'
import { REVISION_REASONS, revisionReasons, revisionReasonText } from '../../types/job'
import { WorkerSelect } from './WorkerSelect'
import { JobCaseEditor } from './JobCaseEditor'
import { revisionStartCase, revisionWorkFromCase } from './revisionCase'
import { keepDesignSplit, newJobStateFrom, type NewJobState } from '@shared/wizard'
import { EMPTY_CASE } from '@shared/case'
import { usePipeline } from '../../context/PipelineContext'
import { useSettings, useWorkTypes, priceBookOf } from '../../stores/useSettings'
import { jobMaterialCost, jobMaterialDetail } from '../../lib/finance'
import { pickRateFor } from '../../lib/earnings'
import { useWorkerRates } from '../../hooks/useWorkerPay'
import { useStepPaySettings } from '../../hooks/useStepPay'
import { abutmentUnitPrice, abutmentUnitParts } from '../../config/workTypes'
import { usesCapsules } from '@shared/pricing/priceBook'
import { t, dateLocale } from '@/lib/i18n'
import { useHoldRestart } from '../../lib/restartGuard'
import { useJobStages } from '../../lib/jobStages'
import { revisionStepOptions, revisionMissing, withStart } from '../../lib/revisionSteps'
import { revisionListPrice } from '../../lib/revisionBilling'
import { editorMissing, itemsLine, mayGo, rowSummary, startRow, teethCount, type EditorMissing, type EditorStep, type RowBox } from '../../lib/revisionEditor'
import { Layer } from '../ui/Layer'

interface RevisionEditFullscreenProps {
  revision: Revision
  /** The parent job's assigned_to — used when revision says "Sama mis tööl" */
  jobAssignedTo?: string | null
  /** The parent job's designed_by */
  jobDesignedBy?: string | null
  /**
   * The parent job's printer. A revision has no machine of its own — the read
   * view says "sama kui tööl" — but the material COST is machine-specific
   * ("Crown HT|Midas"), so without this a remake was priced off the base
   * material and a capsule price set on the Midas tab never applied.
   */
  jobMasina?: string | null
  /** The job: its steps are what a remake starts again from (2.5.0). */
  jobId?: string | null
  /** The job being remade, for the header: code, patient, work, teeth, shade, first done. */
  job?: Pick<Job, 'job_code' | 'patsient' | 'work_items' | 'hambad' | 'too' | 'varv' | 'valmis_kuupaev'> | null
  /** "Revision #n": the remake's number on the job. */
  number?: number
  /** A remake being added: it needs a reason and the step it starts from. */
  isNew?: boolean
  /** May see prices (payments.read): who pays for the remake and its client price. */
  money?: boolean
  onSave: (updated: Revision) => void
  onCancel: () => void
  saving?: boolean
}

const STEPS = [
  { id: 1, key: 'revisionEditor.stepRemake' },
  { id: 2, key: 'revisionEditor.stepWork' },
  { id: 3, key: 'revisionEditor.stepReview' },
] as const satisfies readonly { id: EditorStep; key: string }[]

const day = (d: string | null | undefined): string => {
  if (!d) return ''
  try { return format(parseISO(d), 'd MMM', { locale: dateLocale }) } catch { return d }
}

/** A card of the editor: the theme's card on the page, its title and an optional line on the right. */
function Card({ title, aside, children, className = '', ...rest }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLElement>, 'title'>) {
  return (
    <section className={`card p-5 ${className}`} {...rest}>
      {(title || aside) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          {title && <h3 className="text-base font-bold text-ink">{title}</h3>}
          {aside && <p className="text-xs text-ink-soft">{aside}</p>}
        </div>
      )}
      {children}
    </section>
  )
}

/** "Required" and its mark: shown once someone tried to go on without it. */
function Need({ show, children, id }: { show: boolean; children: React.ReactNode; id?: string }) {
  if (!show) return null
  return <p id={id} role="alert" className="mt-1 text-xs font-semibold text-late">{children}</p>
}

/** A toggle chip of the editor (a reason, Rush, Model): filled when on. */
function Chip({ on, onClick, children, ...rest }: { on: boolean; onClick: () => void; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} {...rest}
      className={`${on ? 'take-fill' : 'take-quiet'} inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold`}>
      {on && <Check size={14} aria-hidden="true" />}{children}
    </button>
  )
}

export function RevisionEditFullscreen({ revision, jobAssignedTo, jobDesignedBy, jobMasina, jobId = null, job = null, number, isNew = false, money = false, onSave, onCancel, saving }: RevisionEditFullscreenProps) {
  // An update restart waits while a remake is being edited (lib/restartGuard).
  useHoldRestart()
  const { stages, stageMap, doneStageKey } = usePipeline()
  const { data: jobSteps } = useJobStages(jobId)
  const { data: payOnRedo } = useStepPaySettings()
  // The steps a remake may start again from: the job's own (lib/revisionSteps).
  const stepOptions = useMemo(
    () => revisionStepOptions(jobSteps, stages.map(s => s.key), doneStageKey),
    [jobSteps, stages, doneStageKey],
  )
  const stageLabel = (key: string) => stageMap[key]?.label ?? key
  const { settings } = useSettings()
  const wt = settings.tooTuubid
  const { types: caseTypes } = useWorkTypes()
  const { data: allRates = [] } = useWorkerRates()

  // The work being remade, as Edit job's case editor edits it: the case it
  // opened as (unchanged: the work is saved exactly as stored) and the one
  // being edited, inside a wizard state (the editor's own shape).
  const [caseStart] = useState(() => revisionStartCase(revision, caseTypes))
  const [caseWiz, setCaseWiz] = useState<NewJobState>(() => newJobStateFrom({ case: caseStart }))
  const patchCase = useCallback((p: Partial<NewJobState>) => setCaseWiz(s => {
    const next = { ...s, ...p }
    if (p.designByType && !p.case && s.case) next.case = keepDesignSplit(s.case, p.designByType, s.case)
    return next
  }), [])
  const lockedTypes = useMemo(() => caseStart.items.map(i => i.id), [caseStart])
  const work = useMemo(
    () => revisionWorkFromCase(revision, caseWiz.case ?? EMPTY_CASE, caseStart),
    [revision, caseWiz.case, caseStart],
  )
  const workItems = work.work_items ?? []

  const [form, setForm] = useState({
    note: revision.note,
    reasons: revisionReasons(revision),
    // null = the same abutments were reused, which is both the common case and
    // the free one. A number is how many new ones were ordered.
    uusi_tarvikuid: typeof revision.uusi_tarvikuid === 'number' ? revision.uusi_tarvikuid : null as number | null,
    // A remake is its own print. Absent = price it by tooth, as on the job.
    materjali_yhikud: typeof revision.materjali_yhikud === 'number' ? revision.materjali_yhikud : null as number | null,
    // null = whoever is on the job. A remake is often picked up by someone else.
    assigned_to: revision.assigned_to ?? null as string | null,
    designed_by: revision.designed_by ?? null as string | null,
    kondivarv: revision.kondivarv ?? null as string | null,
    deadline: revision.deadline ? revision.deadline.replace('Z', '').slice(0, 16) : '',
    kiirtoo: revision.kiirtoo ?? false,
    mudel: revision.mudel ?? false,
    taspidev: revision.taspidev !== false,  // default true (billable)
    purunenud_hambad: revision.purunenud_hambad ?? '',
    extra_costs: Array.isArray(revision.extra_costs) && revision.extra_costs.length > 0
      ? revision.extra_costs.map(c => ({ ...c }))
      : [] as { nimi: string; summa: number }[],
    print_id: revision.print_id ?? '',
    disain_id: revision.disain_id ?? '',
    mudel_id: revision.mudel_id ?? '',
    status: revision.status ?? 'disain' as StageKey,
    from_step: revision.from_step ?? null as StageKey | null,
    // Who pays (2.5.0, lib/revisionBilling): the lab by default.
    bill_to: (revision.bill_to === 'client' ? 'client' : 'lab') as 'lab' | 'client',
    // Text while typed; empty: the price list's, until somebody types one.
    client_price: revision.client_price != null ? String(revision.client_price) : '',
  })

  const [showBreakageOdonto, setShowBreakageOdonto] = useState(false)
  // The wizard: the step on screen; `tried`: Continue or Save was pressed with
  // something missing, so the missing fields are marked (never on opening).
  const [step, setStep] = useState<EditorStep>(1)
  const [tried, setTried] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
    headingRef.current?.focus()
  }, [step])

  const set = useCallback(<K extends keyof typeof form>(key: K, val: (typeof form)[K]) => {
    debugLog('info', `RevisionEdit set: ${String(key)}`, val)
    setForm(f => ({ ...f, [key]: val }))
  }, [])

  // Auto-computed revision cost: material + consumables
  const allHambad = workItems.length > 0
    ? workItems.map(i => i.hambad).filter(Boolean).join(',')
    : (work.hambad ?? '')
  // Auto cost: material + actual worker rate + extra costs
  // Material: the items' first, then the remake's own
  const effectiveMaterjal = workItems.find(i => i.materjal)?.materjal ?? work.materjal ?? ''
  const matArg = {
    materjal: effectiveMaterjal, hambad: allHambad,
    // The job's printer: a revision has none of its own, and the cost table is
    // keyed "material|machine". Passing null priced every remake off the base
    // material and skipped anything set on the Midas tab.
    masina: jobMasina ?? null,
  }
  const matDetail = jobMaterialDetail(
    { ...matArg, materjali_yhikud: form.materjali_yhikud },
    settings.materialCosts, settings.materialPrices,
  )
  const matCost = matDetail?.summa ?? 0
  // What it would cost by tooth, for the hint under the capsule box — so the
  // difference is visible before the count is typed, not after.
  const matHammasteJargi = jobMaterialCost(
    { ...matArg, materjali_yhikud: null },
    settings.materialCosts, settings.materialPrices,
  ) ?? 0
  // Same rule as the job form: the printer decides, not the material.
  const kapslimasin = usesCapsules(jobMasina, settings.kapslimasinad)
  const tykihind = kapslimasin ? (matDetail?.tykihind ?? 0) : 0
  const teethCountAll = allHambad.split(',').filter(tooth => tooth.trim()).length
  const today = new Date().toISOString().slice(0, 10)
  const types = wt

  // Resolve actual worker: form value, or fall back to job's worker
  const effectiveTechId = form.assigned_to ?? jobAssignedTo ?? null
  const effectiveDesignId = form.designed_by ?? jobDesignedBy ?? null
  const primaryToo = workItems[0]?.too ?? null

  // Technician labour from their actual pay rules
  const techRates = effectiveTechId ? allRates.filter(r => r.profile_id === effectiveTechId) : []
  const techRate = effectiveTechId ? pickRateFor(techRates, primaryToo, today, types, 'muudatus')
    ?? pickRateFor(techRates, primaryToo, today, types, 'too')
    : null
  let techCost = 0
  let techLabel = ''
  if (techRate) {
    switch (techRate.kind) {
      case 'hammas': techCost = teethCountAll * techRate.amount; techLabel = t('jobDetail.tooth3', { teethCount: teethCountAll, amount: techRate.amount }); break
      case 'too':    techCost = techRate.amount; techLabel = t('jobDetail.job3', { amount: techRate.amount }); break
      default:       break
    }
  }

  // Designer labour
  const designRates = effectiveDesignId ? allRates.filter(r => r.profile_id === effectiveDesignId) : []
  const designRate = effectiveDesignId ? pickRateFor(designRates, primaryToo, today, types, 'disain') : null
  let designCost = 0
  let designLabel = ''
  if (designRate) {
    switch (designRate.kind) {
      case 'hammas': designCost = teethCountAll * designRate.amount; designLabel = t('jobDetail.tooth3', { teethCount: teethCountAll, amount: designRate.amount }); break
      case 'too':    designCost = designRate.amount; designLabel = t('jobDetail.job3', { amount: designRate.amount }); break
      default:       break
    }
  }

  // Newly ordered hardware. The unit price comes from the work type's per-tooth
  // consumables — the same 1200 €/12 the original was costed from — so nobody
  // has to look an abutment price up and type it as a euro sum.
  const tarvikuHind = abutmentUnitPrice(primaryToo, types)
  const tarvikuOsad = abutmentUnitParts(primaryToo, types)
  const uusiTarvikuid = form.uusi_tarvikuid ?? 0
  const tarvikuKulu = Math.round(uusiTarvikuid * tarvikuHind * 100) / 100

  const labourCost = form.taspidev ? Math.round((techCost + designCost) * 100) / 100 : 0
  const extraTotal = form.extra_costs.reduce((s, c) => s + (c.summa || 0), 0)
  const autoPrice = Math.round((matCost + labourCost + extraTotal + tarvikuKulu) * (form.kiirtoo ? settings.kiirtooKordaja : 1) * 100) / 100

  // A charged remake's client price: typed, else the price list's for its items.
  const listPrice = revisionListPrice({ work_items: workItems, materjal: work.materjal, kiirtoo: form.kiirtoo, mudel: form.mudel }, priceBookOf(settings))
  const clientPrice = form.client_price.trim() !== '' ? Math.round((parseFloat(form.client_price) || 0) * 100) / 100 : (listPrice ?? 0)
  const missingPrice = money && form.bill_to === 'client' && !(clientPrice > 0)

  const missing = revisionMissing(
    { note: form.note, reasons: form.reasons, fromStep: form.from_step },
    { isNew, hadReason: revisionReasons(revision).length > 0 },
  )
  const marks = editorMissing(missing, missingPrice)
  const marked = (m: EditorMissing) => tried && marks.includes(m)

  // Step 1's row: the job's flow as this remake treats it (read only for an existing remake).
  const shownStart = isNew ? form.from_step : (revision.from_step ?? null)
  const stepPays = (key: string) => {
    const s = (jobSteps ?? []).find(x => x.stageKey === key && !x.skipped)
    return s?.stepPay !== false
  }
  const row = startRow(stepOptions, doneStageKey, shownStart, { payOnRedo: payOnRedo ?? new Set(), stepPays, paid: form.taspidev })
  const summary = rowSummary(row)

  function handleSubmit(e?: React.FormEvent | React.MouseEvent) {
    e?.preventDefault()
    if (missing.length > 0 || missingPrice) return
    const out: Revision = {
      ...revision,
      note: form.note.trim(),
      reasons: form.reasons.length > 0 ? form.reasons : undefined,
      assigned_to: form.assigned_to ?? undefined,
      designed_by: form.designed_by ?? undefined,
      ...work,
      kondivarv: form.kondivarv || undefined,
      deadline: form.deadline || undefined,
      price: autoPrice > 0 ? autoPrice : undefined,
      extra_costs: form.extra_costs.filter(c => c.nimi.trim() && c.summa > 0).length > 0
        ? form.extra_costs.filter(c => c.nimi.trim() && c.summa > 0)
        : undefined,
      kiirtoo: form.kiirtoo || undefined,
      mudel: form.mudel || undefined,
      taspidev: form.taspidev ? undefined : false,
      // Absent, never 0: "reused them" and "ordered zero" are the same fact,
      // and storing a 0 would make the question look answered when it was not.
      uusi_tarvikuid: (form.uusi_tarvikuid ?? 0) > 0 ? form.uusi_tarvikuid! : undefined,
      // Absent means "by tooth"; a deliberate 0 means this remake opened no
      // capsule. Both are real answers and must stay apart.
      materjali_yhikud: form.materjali_yhikud ?? undefined,
      purunenud_hambad: form.purunenud_hambad || undefined,
      print_id: form.print_id || undefined,
      disain_id: form.disain_id || undefined,
      // Dropped along with the flag — see JobDetailPanel's save for why.
      mudel_id: form.mudel ? (form.mudel_id || undefined) : undefined,
      status: form.status || 'disain',
      // Who pays: only someone who may see prices sets it; otherwise as it was.
      ...(money ? (form.bill_to === 'client'
        ? { bill_to: 'client' as const, client_price: clientPrice }
        : { bill_to: undefined, client_price: undefined }) : {}),
    }
    // A new remake starts at the step it goes back to (lib/revisionSteps).
    onSave(isNew && form.from_step ? withStart(out, form.from_step, stepOptions) : out)
  }

  /** Go to a step; forward only with step 1 complete, else its missing fields are marked. */
  const go = (to: EditorStep) => {
    if (mayGo(step, to, marks)) { setStep(to); return }
    setTried(true)
    if (step !== 1) setStep(1)
  }

  // ── The header line: the job being remade ──────────────────────────────
  const headItems = job?.work_items?.length ? job.work_items : workItems
  const headTeeth = teethCount(headItems, job?.hambad ?? work.hambad)
  const headShade = job?.varv ?? work.varv ?? null
  const headLine = [
    job?.patsient?.trim() || null,
    itemsLine(headItems) || job?.too || null,
    headTeeth === 1 ? t('freeSteps.oneTooth') : headTeeth > 1 ? t('freeSteps.teeth', { n: headTeeth }) : null,
    headShade,
    job?.valmis_kuupaev ? t('revisionEditor.firstDone', { date: day(job.valmis_kuupaev) }) : null,
  ].filter(Boolean).join(' · ')
  const workLine = itemsLine(workItems) || work.hambad || '—'
  const workTeeth = teethCount(workItems, work.hambad)
  const dueText = form.deadline
    ? `${day(form.deadline.split('T')[0])}${form.deadline.split('T')[1] ? ` ${form.deadline.split('T')[1].slice(0, 5)}` : ''}`
    : t('revisionEditor.noDue')

  // ── Step 1 ──────────────────────────────────────────────────────────────
  const boxLines = (b: RowBox): [string | null, string | null] => {
    switch (b.state) {
      case 'kept': return [`✓ ${t('revisionEditor.kept')}`, t('revisionEditor.notDoneAgain')]
      case 'start':
      case 'again': return [t('revisionEditor.doneAgain'), b.pay === 'again' ? t('revisionEditor.paysAgain') : t('revisionEditor.noRedoPay')]
      case 'done': return b.pay === 'nobody' ? [t('revisionEditor.doneAgain'), t('revisionEditor.paysNobody')] : [null, null]
      default: return [null, null]
    }
  }
  const BOX: Record<RowBox['state'], string> = {
    kept: 'border-2 border-ok bg-emerald-50 text-slate-900',
    start: 'border-2 border-orange-600 bg-orange-50 text-slate-900 shadow-[0_0_0_3px_rgba(234,88,12,0.25)]',
    again: 'border border-orange-600 bg-orange-50 text-slate-900',
    open: 'border border-ink-muted bg-bg-card text-ink',
    done: 'border border-dashed border-ink-muted bg-bg-sidebar text-ink',
  }
  const LINE1: Record<RowBox['state'], string> = {
    kept: 'font-semibold text-emerald-800', start: 'font-semibold text-orange-800', again: 'font-semibold text-orange-800', open: '', done: 'text-ink-soft',
  }
  const line2Class = (b: RowBox) => b.state === 'done' || b.state === 'open' ? 'text-ink-soft'
    : b.pay === 'again' ? 'font-semibold text-orange-800' : 'text-slate-600'

  const startCard = (
    <Card title={<>{t('jobDetail.revisionStartFrom')}{isNew && <span aria-hidden="true" className="text-late"> *</span>}</>}
      aside={isNew ? t('revisionEditor.startHelp') : null} data-revision-start>
      {(isNew || revision.from_step) ? (
        <>
          <ol className={`flex gap-1 overflow-x-auto pb-1 pt-3 ${marked('fromStep') ? 'rounded-xl ring-2 ring-late ring-offset-2' : ''}`}
            aria-label={t('jobDetail.revisionStartFrom')} aria-describedby={marked('fromStep') ? 'rev-need-start' : undefined}>
            {row.map((b, i) => {
              const [l1, l2] = boxLines(b)
              const pick = isNew && b.state !== 'done'
              const body = (
                <>
                  {b.state === 'start' && (
                    <span className="absolute -top-2.5 left-2.5 rounded bg-orange-700 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-white">
                      {t('revisionEditor.startHere')}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: stageMap[b.key]?.hex ?? '#64748b' }} aria-hidden="true" />
                    <span className="truncate">{stageLabel(b.key)}</span>
                  </span>
                  {l1 && <span className={`text-xs ${LINE1[b.state]}`}>{l1}</span>}
                  {l2 && <span className={`text-[11px] ${line2Class(b)}`}>{l2}</span>}
                </>
              )
              const cls = `relative flex min-h-[78px] w-full min-w-[124px] flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 text-left ${BOX[b.state]}`
              return (
                <li key={b.key} className="flex min-w-0 flex-1 items-center gap-1" data-row-step={b.key} data-row-state={b.state}>
                  {i > 0 && <ArrowRight size={14} className="flex-shrink-0 text-ink-muted" aria-hidden="true" />}
                  {pick
                    ? <button type="button" aria-pressed={b.state === 'start'} onClick={() => set('from_step', b.key as StageKey)} className={`${cls} take-ring hover:brightness-[0.98]`}>{body}</button>
                    : <div className={cls}>{body}</div>}
                </li>
              )
            })}
          </ol>
          <Need show={marked('fromStep')} id="rev-need-start">{t('jobDetail.revisionNeedsStart')}</Need>
          {summary && (
            <p className="mt-3 rounded-lg bg-bg-sidebar px-3 py-2 text-sm text-ink-soft" data-row-summary>
              <strong className="text-ink">
                {summary.after > 0
                  ? t('revisionEditor.summaryAfter', { step: stageLabel(summary.start), n: summary.after })
                  : t('revisionEditor.summaryOne', { step: stageLabel(summary.start) })}
              </strong>{' '}
              {summary.kept.length > 0 && <>{t('revisionEditor.summaryKept', { steps: summary.kept.map(stageLabel).join(', ') })}{' '}</>}
              {form.taspidev ? t('revisionEditor.summaryPay') : t('revisionEditor.summaryNotPaid')}
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-soft">{t('revisionEditor.noStartStep')}</p>
      )}
      {/* An existing remake keeps today's Status buttons: its status is where it is now. */}
      {!isNew && (
        <div className="mt-4">
          <p className="label">{t('jobDetail.status')}</p>
          <div className="flex flex-wrap gap-1.5">
            {stages.map(s => (
              <Chip key={s.key} on={form.status === s.key} onClick={() => set('status', s.key as StageKey)}>{s.label}</Chip>
            ))}
          </div>
        </div>
      )}
    </Card>
  )

  const broken = new Set(form.purunenud_hambad.split(',').map(tooth => tooth.trim()).filter(Boolean))
  const toggleBreak = (n: number) => {
    const s = String(n)
    const next = new Set(broken)
    if (next.has(s)) next.delete(s); else next.add(s)
    set('purunenud_hambad', [...next].join(','))
  }
  const toothButtons = (row: number[]) => (
    <div className="flex flex-wrap gap-1">
      {row.map(n => (
        <button key={n} type="button" aria-pressed={broken.has(String(n))} onClick={() => toggleBreak(n)}
          className={`${broken.has(String(n)) ? 'take-fill' : 'take-quiet'} h-7 w-8 rounded text-[11px] font-bold tabular-nums`}>{n}</button>
      ))}
    </div>
  )

  const wrongCard = (
    <Card title={<>{t('revisionEditor.whatWentWrong')}<span aria-hidden="true" className="text-late"> *</span></>} data-revision-wrong>
      <div role="group" aria-label={t('jobDetail.reason')}
        className={`flex flex-wrap gap-2 ${marked('reason') ? 'rounded-xl p-1 ring-2 ring-late' : ''}`}>
        {REVISION_REASONS.map(r => (
          <Chip key={r} on={form.reasons.includes(r)} onClick={() => {
            const has = form.reasons.includes(r)
            set('reasons', has ? form.reasons.filter(x => x !== r) : [...form.reasons, r])
            if (r === 'Purunemine' && !has) setShowBreakageOdonto(true)
            if (r === 'Purunemine' && has) set('purunenud_hambad', '')
          }}>{revisionReasonText(r)}</Chip>
        ))}
      </div>
      <Need show={marked('reason')}>{t('jobDetail.revisionNeedsReason')}</Need>

      {/* Breakage: which teeth broke, after the reason is picked. */}
      {form.reasons.includes('Purunemine') && form.purunenud_hambad && !showBreakageOdonto && (
        <button type="button" onClick={() => setShowBreakageOdonto(true)} className="take-link mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          {t('jobDetail.broken')} {form.purunenud_hambad.split(',').filter(tooth => tooth.trim()).map(tooth => tooth.trim()).join(', ')}
        </button>
      )}
      {showBreakageOdonto && (
        <div className="mt-3 rounded-xl border border-ink-muted bg-bg-sidebar p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-ink">{t('jobDetail.markBrokenTeeth')}</p>
            <button type="button" onClick={() => setShowBreakageOdonto(false)} className="take-quiet inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold">
              <Check size={12} aria-hidden="true" />{t('jobDetail.done')}
            </button>
          </div>
          <div className="space-y-1">
            {toothButtons([18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28])}
            {toothButtons([48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38])}
          </div>
        </div>
      )}

      <label className="label mt-4" htmlFor="rev-note">{t('jobDetail.description2')}</label>
      <textarea id="rev-note" value={form.note} onChange={e => set('note', e.target.value)}
        placeholder={t('jobDetail.describeTheChangesNeeded')} rows={4}
        aria-invalid={marked('note') || undefined} aria-describedby={marked('note') ? 'rev-need-note' : undefined}
        className={`input resize-y ${marked('note') ? 'border-late ring-2 ring-late/30' : ''}`} />
      <Need show={marked('note')} id="rev-need-note">{t('revisionEditor.needsNote')}</Need>
    </Card>
  )

  const radio = (v: 'lab' | 'client', title: string, help: string, extra?: React.ReactNode) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl p-3.5 ${form.bill_to === v ? 'border-2 border-[rgb(var(--c-take))] bg-bg-sidebar' : 'border border-ink-soft/60'}`}>
      <input type="radio" name="rev-bill-to" value={v} checked={form.bill_to === v} onChange={() => set('bill_to', v)}
        className="mt-1 h-4 w-4 flex-shrink-0 accent-[rgb(var(--c-take))]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{title}</span>
        <span className="block text-xs text-ink-soft">{help}</span>
        {extra}
      </span>
    </label>
  )

  const payCard = (
    <Card title={money ? t('jobDetail.revisionWhoPays') : t('jobDetail.newDueDate2')} data-revision-pays>
      {money && (
        <div className="mb-4 flex flex-col gap-2">
          {radio('lab', t('revisionEditor.labCost'),
            autoPrice > 0 ? t('revisionEditor.labCostHelp', { amount: autoPrice.toFixed(2) }) : t('revisionEditor.labCostHelpNone'))}
          {radio('client', t('jobDetail.revisionChargeClient'), t('revisionEditor.chargeClientHelp'), form.bill_to === 'client' && (
            <span className="mt-2 block">
              <span className="label">{t('jobDetail.revisionClientPrice')}</span>
              <span className="relative block w-36">
                <input type="number" min="0" step="0.01" value={form.client_price} onChange={e => set('client_price', e.target.value)}
                  placeholder={listPrice != null ? listPrice.toFixed(2) : '0.00'} aria-label={t('jobDetail.revisionClientPrice')}
                  aria-invalid={marked('clientPrice') || undefined}
                  className={`input pr-6 ${marked('clientPrice') ? 'border-late ring-2 ring-late/30' : ''}`} />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-ink-soft">€</span>
              </span>
              <span className="mt-1 block text-[11px] text-ink-soft">
                {t('jobDetail.revisionClientPriceHelp')}
                {listPrice != null && <> {t('jobDetail.revisionFromPriceList', { amount: listPrice.toFixed(2) })}</>}
              </span>
              <Need show={marked('clientPrice')}>{t('jobDetail.revisionNeedsClientPrice')}</Need>
            </span>
          ))}
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <div>
          <label className="label" htmlFor="rev-due">{money ? t('jobDetail.newDueDate2') : t('revisionEditor.date')}</label>
          <input id="rev-due" type="date" value={(form.deadline ?? '').split('T')[0] || ''}
            onChange={e => {
              const time = (form.deadline ?? '').split('T')[1] || '12:00'
              set('deadline', e.target.value ? `${e.target.value}T${time}` : '')
            }}
            className="input" />
        </div>
        <div>
          <label className="label" htmlFor="rev-time">{t('revisionEditor.time')}</label>
          <input id="rev-time" type="text" inputMode="numeric" placeholder="HH:MM" maxLength={5}
            value={(form.deadline ?? '').split('T')[1]?.slice(0, 5) || ''}
            onChange={e => {
              const raw = e.target.value.replace(/[^0-9:]/g, '')
              const date = (form.deadline ?? '').split('T')[0]
              if (date) set('deadline', `${date}T${raw}`)
            }}
            className="input" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Chip on={form.kiirtoo} onClick={() => set('kiirtoo', !form.kiirtoo)}>
          <Zap size={14} aria-hidden="true" />{form.kiirtoo ? t('jobDetail.rushPrice', { kiirtooKordaja: settings.kiirtooKordaja }) : t('jobDetail.rush')}
        </Chip>
        <Chip on={form.mudel} onClick={() => set('mudel', !form.mudel)}>
          <Cpu size={14} aria-hidden="true" />{t('jobDetail.model')}
        </Chip>
      </div>
      {/* Model ID: with the toggle that makes it meaningful. */}
      {form.mudel && (
        <div className="mt-3">
          <label className="label" htmlFor="rev-model-id">{t('jobDetail.modelID')}</label>
          <input id="rev-model-id" type="text" value={form.mudel_id} onChange={e => set('mudel_id', e.target.value)}
            placeholder={t('jobDetail.modelJobNo')} className="input font-mono" />
        </div>
      )}
    </Card>
  )

  // ── Step 3 ──────────────────────────────────────────────────────────────
  const summaryRows: [string, React.ReactNode, EditorStep][] = [
    [t('revisionEditor.startsFrom'), shownStart
      ? (summary && summary.after > 0 ? t('revisionEditor.startAndAfter', { step: stageLabel(shownStart), n: summary.after }) : stageLabel(shownStart))
      : '—', 1],
    [t('revisionEditor.whatWentWrong'), form.reasons.length > 0 ? form.reasons.map(revisionReasonText).join(', ') : '—', 1],
    [t('revisionEditor.descriptionShort'), form.note.trim() || '—', 1],
    ...(money ? [[t('jobDetail.revisionWhoPays'), form.bill_to === 'client'
      ? `${t('jobDetail.revisionChargeClient')} · ${clientPrice.toFixed(2)} €`
      : t('revisionEditor.labCost'), 1] as [string, React.ReactNode, EditorStep]] : []),
    [t('revisionEditor.stepWork'), `${workLine}${workTeeth > 0 ? ` · ${workTeeth === 1 ? t('freeSteps.oneTooth') : t('freeSteps.teeth', { n: workTeeth })}` : ''}`, 2],
    [t('revisionEditor.due'), [dueText, form.kiirtoo ? t('jobDetail.rush') : null, form.mudel ? t('jobDetail.model') : null].filter(Boolean).join(' · '), 1],
  ]

  const reviewStep = (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card title={t('revisionEditor.summary')} data-revision-summary>
        <dl className="divide-y divide-ink-faint/30">
          {summaryRows.map(([k, v, at]) => (
            <div key={k} className="flex items-start gap-3 py-2">
              <dt className="w-40 flex-shrink-0 text-xs font-semibold text-ink-soft">{k}</dt>
              <dd className="min-w-0 flex-1 whitespace-pre-line text-sm text-ink">{v}</dd>
              <button type="button" onClick={() => setStep(at)} className="take-link flex-shrink-0 text-xs">{t('revisionEditor.change')}</button>
            </div>
          ))}
        </dl>
      </Card>

      <div className="flex flex-col gap-4">
        <Card title={t('revisionEditor.whoAndIds')}>
          {/* Who redid it: what the old rules' rework pay is counted from. Empty: the people on the job. */}
          <div className="grid gap-3 sm:grid-cols-2">
            <WorkerSelect label={t('jobDetail.doneBy')} value={form.assigned_to} onChange={v => set('assigned_to', v)} emptyLabel={t('jobDetail.sameAsJob2')} showNone />
            <WorkerSelect label={t('jobDetail.designer2')} value={form.designed_by} onChange={v => set('designed_by', v)} emptyLabel={t('jobDetail.sameAsJob2')} showNone />
            <div>
              <label className="label" htmlFor="rev-print-id">{t('common.printId')}</label>
              <input id="rev-print-id" type="text" value={form.print_id} onChange={e => set('print_id', e.target.value)}
                placeholder={t('jobDetail.sprintRayJobNo')} className="input font-mono" />
            </div>
            <div>
              <label className="label" htmlFor="rev-design-id">{t('jobDetail.designID')}</label>
              <input id="rev-design-id" type="text" value={form.disain_id ?? ''} onChange={e => set('disain_id', e.target.value)}
                placeholder={t('jobDetail.designFileReference')} className="input font-mono" />
            </div>
          </div>
        </Card>

        <Card title={<span className="inline-flex items-center gap-1.5"><Euro size={15} aria-hidden="true" />{t('jobDetail.remakeCost')}</span>} data-revision-cost>
          {/* "Paid" as before: Not paid = the lab's fault, nobody is paid for the redo. */}
          <div className="flex flex-wrap items-center gap-3">
            <Chip on={form.taspidev} onClick={() => set('taspidev', !form.taspidev)} aria-label={`${t('jobDetail.paid2')} / ${t('jobDetail.notPaid2')}`}>
              {form.taspidev ? t('jobDetail.paid2') : t('jobDetail.notPaid2')}
            </Chip>
            <p className="min-w-0 flex-1 text-xs text-ink-soft">{t('revisionEditor.paidHelp')}</p>
          </div>

          {/* Capsules for THIS remake: its own print, its own plate. */}
          {tykihind > 0 && (
            <div className="mt-4">
              <label className="label flex items-center gap-1.5" htmlFor="rev-capsules"><Cpu size={11} aria-hidden="true" /> {t('jobDetail.capsules')}</label>
              <div className="flex flex-wrap items-center gap-2">
                <input id="rev-capsules" type="number" min={0} step={1} value={form.materjali_yhikud ?? ''}
                  onChange={e => set('materjali_yhikud', e.target.value === '' ? null : Math.max(0, parseInt(e.target.value, 10) || 0))}
                  placeholder="—" className="input w-24" />
                <span className="text-xs tabular-nums text-ink-soft">× {tykihind.toFixed(2)} € = <strong className="text-ink">{matCost.toFixed(2)} €</strong></span>
                {form.materjali_yhikud != null && (
                  <button type="button" onClick={() => set('materjali_yhikud', null)} className="take-link text-xs">{t('jobDetail.clear2')}</button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-ink-soft">{t('jobDetail.leftEmptyItIsCountedBy2')} {matHammasteJargi.toFixed(2)} €.</p>
            </div>
          )}

          {/* Abutments: asked, never assumed; only who ordered knows. */}
          {tarvikuHind > 0 && (
            <div className="mt-4">
              <p className="label">{t('jobDetail.abutmentsConsumables')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Chip on={form.uusi_tarvikuid == null} onClick={() => set('uusi_tarvikuid', null)}>{t('jobDetail.sameOnesReused')}</Chip>
                <Chip on={form.uusi_tarvikuid != null} onClick={() => set('uusi_tarvikuid', form.uusi_tarvikuid ?? teethCountAll ?? 1)}>{t('jobDetail.newOnesOrdered')}</Chip>
                {form.uusi_tarvikuid != null && (
                  <>
                    <input type="number" min={1} step={1} value={form.uusi_tarvikuid} aria-label={t('jobDetail.newOnesOrdered')}
                      onChange={e => set('uusi_tarvikuid', Math.max(1, parseInt(e.target.value, 10) || 1))} className="input w-20" />
                    <span className="text-xs tabular-nums text-ink-soft">× {tarvikuHind.toFixed(2)} € = <strong className="text-ink">{tarvikuKulu.toFixed(2)} €</strong></span>
                  </>
                )}
              </div>
              <p className="mt-1 text-[11px] text-ink-soft">
                {t('jobDetail.reusedAbutmentsAreInThePatient')}{' '}{primaryToo || t('jobDetail.workType2')} →{' '}
                {tarvikuOsad.map(k => `${k.nimi} ${k.summa.toFixed(2)} €`).join(' + ')}{' '}{t('jobDetail.tooth4')}
              </p>
            </div>
          )}

          {/* Extra costs: exceptional ones, like replacement screws. */}
          <div className="mt-4">
            <p className="label">{t('jobDetail.extraCosts')}</p>
            <div className="space-y-1.5">
              {form.extra_costs.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="text" value={c.nimi} aria-label={t('jobDetail.nameEGScrew')}
                    onChange={e => { const next = [...form.extra_costs]; next[i] = { ...next[i], nimi: e.target.value }; set('extra_costs', next) }}
                    placeholder={t('jobDetail.nameEGScrew')} className="input flex-1" />
                  <div className="relative w-28">
                    <input type="number" min="0" step="0.01" value={c.summa || ''} aria-label={t('revisionEditor.amount')}
                      onChange={e => { const next = [...form.extra_costs]; next[i] = { ...next[i], summa: parseFloat(e.target.value) || 0 }; set('extra_costs', next) }}
                      placeholder="0.00" className="input pr-6" />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-ink-soft">€</span>
                  </div>
                  <button type="button" onClick={() => set('extra_costs', form.extra_costs.filter((_, j) => j !== i))}
                    aria-label={t('revisionEditor.removeCost')} className="take-quiet rounded-lg px-2 py-1 text-xs"><X size={13} aria-hidden="true" /></button>
                </div>
              ))}
              <button type="button" onClick={() => set('extra_costs', [...form.extra_costs, { nimi: '', summa: 0 }])} className="take-link text-xs font-semibold">
                + {t('jobDetail.addCost')}
              </button>
            </div>
          </div>

          <div className="mt-4 border-t border-ink-faint/40 pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-ink">{t('jobDetail.remakeCost')}</p>
              <p className="text-xl font-bold tabular-nums text-ink">{autoPrice > 0 ? `${autoPrice.toFixed(2)} €` : '—'}</p>
            </div>
            <div className="mt-1 space-y-0.5 text-[11px] text-ink-soft">
              {techCost > 0 && <p>{t('jobDetail.technician')} {techLabel} = {techCost.toFixed(2)} €</p>}
              {designCost > 0 && <p>{t('jobDetail.design3')} {designLabel} = {designCost.toFixed(2)} €</p>}
              {!effectiveTechId && form.taspidev && <p>{t('jobDetail.noTechnicianAssigned')}</p>}
              {effectiveTechId && techCost === 0 && form.taspidev && <p>{t('jobDetail.technicianHasNoPayRule')}</p>}
              {matCost > 0 && (
                <p>{t('jobDetail.material3')} {matCost.toFixed(2)} €{matDetail?.kapsleid != null && t('jobDetail.capsuleCapsules', { matDetail, kapsleid: matDetail.kapsleid })}</p>
              )}
              {tarvikuKulu > 0 && <p>{t('jobDetail.newConsumables2')} {uusiTarvikuid} × {tarvikuHind.toFixed(2)} € = {tarvikuKulu.toFixed(2)} €</p>}
              {extraTotal > 0 && <p>{t('jobDetail.extraCosts2')} {extraTotal.toFixed(2)} €</p>}
              {form.kiirtoo && <p>× {settings.kiirtooKordaja} ({t('jobDetail.rush2')})</p>}
              {!form.taspidev && <p className="font-semibold text-late">{t('jobDetail.notPaidLabourNotCounted')}</p>}
            </div>
          </div>
        </Card>
      </div>
    </div>
  )

  const stepTitle = t(STEPS[step - 1].key)
  const fillFirst = tried && marks.length > 0

  return (
    <Layer>
      <div role="dialog" aria-modal="true" aria-labelledby="rev-editor-title"
        className="theme-page wizard-page fixed inset-0 z-modal flex flex-col overflow-hidden" data-revision-editor>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-5 md:px-8">

            {/* The header: which remake of what, the stepper, close. */}
            <header className="card flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-md border border-orange-600 bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-800">
                    <RotateCcw size={12} aria-hidden="true" />{t('revisionEditor.chip', { n: number ?? 1 })}
                  </span>
                  <h2 id="rev-editor-title" className="text-xl font-bold text-ink">
                    {job?.job_code ? t('revisionEditor.title', { code: job.job_code }) : t('revisionEditor.titleNoCode')}
                  </h2>
                </div>
                {headLine && <p className="mt-1 truncate text-sm text-ink-soft" title={headLine}>{headLine}</p>}
              </div>
              <nav aria-label={t('revisionEditor.steps')}>
                <ol className="flex items-center gap-2">
                  {STEPS.map((s, i) => {
                    const current = s.id === step
                    return (
                      <li key={s.id} className="flex items-center gap-2">
                        {i > 0 && <span className="h-px w-6 bg-ink-muted" aria-hidden="true" />}
                        <button type="button" onClick={() => go(s.id)} aria-current={current ? 'step' : undefined} data-editor-step={s.id}
                          className={`${current ? 'take-fill' : 'take-quiet'} inline-flex min-h-[38px] items-center gap-2 rounded-full px-3.5 text-sm font-semibold`}>
                          <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${current ? 'bg-[rgb(var(--c-take-ink))] text-[rgb(var(--c-take))]' : 'border border-ink-soft'}`}>
                            {s.id < step ? <Check size={11} aria-hidden="true" /> : s.id}
                          </span>
                          <span className="whitespace-nowrap">{t(s.key)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </nav>
              <button type="button" onClick={onCancel} aria-label={t('jobDetail.cancel2')} title={t('jobDetail.cancel2')}
                className="take-quiet flex h-9 w-9 items-center justify-center rounded-full">
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <h3 ref={headingRef} tabIndex={-1} className="sr-only">{stepTitle}</h3>

            {step === 1 && (
              <>
                {startCard}
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                  {wrongCard}
                  {payCard}
                </div>
              </>
            )}

            {step === 2 && (
              <Card title={t('revisionEditor.stepWork')} aside={t('revisionEditor.workHelp')} data-revision-work>
                {/* Edit job's case editor: Add Job's mouth map, Case details and item
                    fields (2.5.0). Material, shade and die shade are the items'. */}
                <JobCaseEditor
                  state={caseWiz}
                  patch={patchCase}
                  lockedTypes={lockedTypes}
                  jobFinish={{
                    value: { dieShade: form.kondivarv || null, glaze: null, texture: null },
                    onChange: p => { if ('dieShade' in p) set('kondivarv', p.dieShade ?? null) },
                    only: ['dieShade'],
                  }}
                />
              </Card>
            )}

            {step === 3 && reviewStep}
          </div>
        </div>

        {/* The footer: where to go from this step. */}
        <footer className="flex-shrink-0 px-4 pb-4 md:px-8">
          <div className="card mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-3 px-5 py-3" data-editor-footer>
            {step === 1 ? (
              <button type="button" onClick={onCancel} className="take-quiet inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
                <ArrowLeft size={16} aria-hidden="true" />{t('revisionEditor.backToJob')}
              </button>
            ) : (
              <button type="button" onClick={() => setStep((step - 1) as EditorStep)} className="take-quiet inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-semibold">
                <ArrowLeft size={16} aria-hidden="true" />{t('revisionEditor.back')}
              </button>
            )}
            <p className={`min-w-0 flex-1 text-center text-xs ${fillFirst ? 'font-semibold text-late' : 'text-ink-soft'}`} role={fillFirst ? 'alert' : undefined}>
              {fillFirst ? t('revisionEditor.fillMarked') : step === 1 ? t('revisionEditor.footerHelp') : null}
            </p>
            {step === 1 && (
              <>
                <button type="button" onClick={() => go(3)} data-same-work className="take-outline inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-bold">
                  {t('revisionEditor.sameWork')}<ArrowRight size={16} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => go(2)} data-continue className="take-fill inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-bold">
                  {t('revisionEditor.continueWork')}<ArrowRight size={16} aria-hidden="true" />
                </button>
              </>
            )}
            {step === 2 && (
              <button type="button" onClick={() => go(3)} data-continue className="take-fill inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-bold">
                {t('revisionEditor.continueReview')}<ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
            {step >= 2 && (
              <button type="button" data-save
                onClick={handleSubmit}
                disabled={saving || missing.length > 0 || missingPrice}
                className={`${step === 3 ? 'take-fill' : 'take-outline'} inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-bold`}>
                {saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
                {t('jobDetail.save')}
              </button>
            )}
          </div>
        </footer>
      </div>
    </Layer>
  )
}
