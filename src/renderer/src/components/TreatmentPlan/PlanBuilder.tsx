/**
 * The treatment plan builder (docs/PLAN-TREATMENT-PLAN.md 8.2, the board
 * PlanBuilder): step 1 of a plan, in the app's language.
 *
 *   left    the clinic's treatments offered in plans, in the clinic's own
 *           order (offeredInPlans): nothing sorted, highlighted or chosen;
 *   middle  the mouth map: today's mouth (mouthToday) and the plan over it,
 *           Today / Plan on top / Only plan;
 *   right   options A to D, the items, the item being edited (material,
 *           shade or "Decide later", the price and "Change price", the lab
 *           note), the live total with the package discount, and the
 *           estimate "about 4 visits, about 4 months, ready earliest ...".
 *
 * The doctor decides the treatment. Wivo only adds up prices and times
 * (the footer, always shown). No default material, shade or treatment; the
 * options keep the doctor's order; "Doctor recommends" is the doctor's,
 * off by default.
 *
 * Save draft writes the rows (useSavePlanDraft). "Next · compare options"
 * opens step 2 for the doctor (PlanOptions), "Show to patient" the patient's
 * full-screen view in the plan's language; both save the draft first. The
 * PDF is made from the doctor's step 2 (8.6: recorded, presented, then the
 * file). "Visits & payment" opens steps 3 and 4 (PlanVisitsStep: the visits,
 * how the patient pays, Accept), also on an accepted plan (read only, with
 * "New version" and "Cancel plan").
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarRange, Check, Loader2, MonitorPlay, Plus, Save, Trash2, X } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import { fmtDate } from '../../lib/dates'
import { chartTeeth, teethLabel } from '@shared/case'
import { PLAN_LANGS, type PlanLang, type PublicService } from '@shared/portal/publicService'
import {
  OPTION_LABELS, discountNeedsReason, estimateOption, isVisitService, labCostOf, partnerSourceOf, includedVisitWarningsOfSplit, itemTotal, localDay, splitIntoVisits, missingPatientNames, offeredInPlans, optionTotals,
  barKeyOf, isBarItem, ordered, patientOptions, paymentSchedule, pt, shownForSnapshot, splitOf, vatOf, withDoctorTitle,
} from '@shared/plan'
import { useLabHints, usePartnerUnitPrices } from '../../hooks/usePlanLabHints'
import { workTypePriceFor } from '@shared/pricing/priceBook'
import { NETWORK_LANGUAGES } from '@shared/i18n'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import { useAuth } from '../../context/AuthContext'
import { usePipeline } from '../../context/PipelineContext'
import { usePermissions } from '../../hooks/usePermissions'
import { usePatientTeeth } from '../../hooks/usePatientTeeth'
import { usePartnerOrgs } from '../../hooks/usePartners'
import { useProfileNames } from '../../hooks/useProfileNames'
import {
  PlansNotAvailable, draftOf, usePatientPlans, usePatientPriceList, usePlanBoardRows, usePresentPlan, useSavePlanDraft, useUpdatePlan,
} from '../../hooks/useTreatmentPlans'
import { recordExport } from '../../lib/exportAudit'
import { downloadFile } from '../../lib/exports'
import { mouthMapSvg } from '../../lib/mouthMapSvg'
import { describeError } from '../Patients/errors'
import { PlanOptions, type PlanTweaks } from './PlanOptions'
import { PinForm } from '../Settings/KioskPinSection'
import { myPinSet } from '../../lib/kioskPin'
import { makePlanPdf, planPdfHtml, type PlanPdfSchedule } from './planPdf'
import { DiscountField } from './DiscountField'
import { PlanVisitsStep } from './PlanVisitsStep'
import { boardFromRows } from './planBoardRows'
import { usePlanSettings, useToothChart, useWorkTypes } from '@/stores/useSettings'
import { useHoldRestart } from '../../lib/restartGuard'
import { confirmDialog } from '../../lib/confirm'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import { ShadeField } from '../NewJobWizard/case/ItemFields'
import { EXTRACTION_RED, PLAN_VIEWS, type PlanView } from '../NewJobWizard/case/chartModel'
import { mouthToday } from '../Patients/mouthToday'
import {
  addTeeth, copyOption, isEditable, itemsWithoutTeeth, newItem, newOption, newPlan, planLayerOf, relabel,
  barOf, repriced, setRecommended, syncBar, toggleTooth, withFramework, withMaterial, type ItemDraft, type OptionDraft, type PlanDraft,
} from './planDraft'
import { UNIT_KIND_LABEL } from '../Settings/PlanPriceEditor'
import { t, dateLocale } from '@/lib/i18n'
import { faceDefault, faceName, faceOf, smileTeeth, smileText } from '@shared/smile'
import { SmilePanel } from './smile/SmilePanel'
import { currentTheme, pageTokensOf } from '../../lib/themeTokens'
import { usePlanSmile } from './smile/planSmile'
import { smileItemsOf } from './smile/smileItems'
import { smileImage, useSmileImages } from './smile/useSmile'
import { SecondScreen } from './screen/SecondScreen'
import { Layer } from '../ui/Layer'

/** "3 120 €" / "420.50 €". */
export const eur = (n: number): string => `${n.toFixed(2).replace(/\.00$/, '')} €`

const VIEW_LABEL = (v: PlanView): string => ({ today: t('plan.viewToday'), plan: t('plan.viewPlanOnTop'), only: t('plan.viewOnlyPlan') })[v]
const langLabel = (l: string): string => NETWORK_LANGUAGES.find(x => x.key === l)?.label ?? l.toUpperCase()
const day = (s: string | null | undefined): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : ''
}

export function PlanBuilder({ patient, patientJobs, planId, initialTeeth, onClose, onOpenPlan, onOpenJob, now = new Date() }: {
  patient: Patient
  patientJobs: Job[]
  /** A saved plan to open; null: a new draft. */
  planId: string | null
  /** "Plan on 21" from a tooth's card: these teeth picked, waiting for the doctor's treatment. */
  initialTeeth?: number[]
  onClose: () => void
  /** Another plan to open in the builder (a new version, release 3). */
  onOpenPlan?: (planId: string) => void
  /** T5: a job made from the plan, opened to set it up. */
  onOpenJob?: (jobId: string) => void
  /** Today, for the estimate (the preview fixes it). */
  now?: Date
}) {
  const settings = usePlanSettings()
  const priceList = usePatientPriceList()
  const plans = usePatientPlans(patient.id)
  const { user, displayName, clinic } = useAuth()
  const perms = usePermissions()
  const save = useSavePlanDraft()
  const services = useMemo(() => priceList.data?.services ?? [], [priceList.data])
  const offered = useMemo(() => offeredInPlans(services), [services])
  const byId = useMemo(() => new Map(services.map(s => [s.id, s])), [services])

  const saved = useMemo(() => (planId ? draftOf(plans.data, planId) : null), [plans.data, planId])
  // A new plan starts as an empty draft with option A: nothing to save until the doctor adds to it.
  const [initial] = useState<PlanDraft | null>(() => (planId ? saved : newPlan(patient.id, user?.id ?? null, settings, patient.language)))
  const [draft, setDraft] = useState<PlanDraft | null>(initial)
  const [base, setBase] = useState<PlanDraft | null>(initial)
  useEffect(() => {
    if (planId && saved && !draft) { setDraft(saved); setBase(saved) }
  }, [planId, saved, draft])

  const [optionId, setOptionId] = useState<string | null>(null)
  const [itemId, setItemId] = useState<string | null>(null)
  const [brush, setBrush] = useState<string | null>(null)
  // "Plan on 21": the tooth is picked; the treatment the doctor picks next starts on it. Nothing is chosen for them.
  const [picked, setPicked] = useState<number[]>(() => (planId ? [] : [...(initialTeeth ?? [])]))
  const [view, setView] = useState<PlanView>('plan')
  const [error, setError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  // Step 2: the doctor's look at the options, or the patient's full-screen view (and where it goes back to).
  // 'present': "Show to patient", the doctor beside the patient, no lock; 'kiosk': the tablet handed over, locked (A1).
  const [stage, setStage] = useState<'build' | 'compare' | 'present' | 'kiosk' | 'visits' | 'accept'>('build')
  // "Hand the tablet to the patient" without a PIN yet: set one first.
  const [askPin, setAskPin] = useState(false)
  // T2: the plan on a second screen by QR code, while Present mode (or kiosk) is open; leaving it ends the code.
  const [screenAsked, setScreenAsked] = useState(false)
  const [screenDialog, setScreenDialog] = useState(false)
  const chooseRef = useRef<(id: string) => void>(() => {})
  useEffect(() => {
    if (stage !== 'present' && stage !== 'kiosk') { setScreenAsked(false); setScreenDialog(false) }
  }, [stage])
  // A tweak in Present mode is saved and shown again shortly after (the presented snapshot follows the screen).
  const refreshRef = useRef<() => void>(() => {})
  const [busy, setBusy] = useState(false)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [validUntil, setValidUntil] = useState<string | null>(null)
  const present = usePresentPlan()
  const updatePlan = useUpdatePlan()
  // The saved visits and schedule (release 3), for the PDF; a database without them has none.
  const boardRows = usePlanBoardRows(planId)

  const option = draft?.options.find(o => o.id === optionId) ?? draft?.options[0]
  const item = option?.items.find(i => i.id === itemId) ?? null
  const canWrite = perms.can('treatment_plans.write') && !!draft && isEditable(draft.status)
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(base)
  useHoldRestart(dirty)
  // The status is the database's (presented, accepted, a new version replacing it): the screen follows it.
  const savedStatus = plans.data?.plans.find(p => p.id === draft?.id)?.status
  useEffect(() => {
    if (!savedStatus) return
    setDraft(d => (d && d.status !== savedStatus ? { ...d, status: savedStatus } : d))
    setBase(b => (b && b.status !== savedStatus ? { ...b, status: savedStatus } : b))
  }, [savedStatus])
  const draftKey = draft ? JSON.stringify(draft.options) : ''
  useEffect(() => {
    if (stage !== 'present') return
    const id = window.setTimeout(() => refreshRef.current(), 900)
    return () => window.clearTimeout(id)
  }, [stage, draftKey])

  // Today's mouth, as on the patient card.
  const { types } = useWorkTypes()
  const toothChart = useToothChart()
  const { doneStageKey } = usePipeline()
  const { data: teethRows = [] } = usePatientTeeth()
  const marks = useMemo(() => new Map(teethRows.filter(r => r.patient_id === patient.id).map(r => [r.fdi, r.staatus] as const)), [teethRows, patient.id])
  const todayMouth = useMemo(() => mouthToday(patientJobs, types, marks, doneStageKey), [patientJobs, types, marks, doneStageKey])
  const layer = useMemo(() => planLayerOf(option, services, view), [option, services, view])

  // The smile illustration (v1): the face is this plan's presentation setting, never the patient's.
  const [smile, setSmile] = usePlanSmile(draft?.id ?? 'new')
  const smileFace = faceOf(smile.face, faceDefault(patient, localDay(now)))
  const smileLang: PlanLang = draft?.language ?? plans.data?.plans.find(p => p.id === draft?.id)?.language ?? clinic?.default_language ?? 'en'
  /** An option's picture after it, as the patient and the PDF see it; null when the doctor turned it off or no face is chosen. */
  const smileAskOf = (o: OptionDraft, size: number) => (smile.show && smileFace
    ? { face: smileFace, size, stamp: smileText(smileLang).label,
        teeth: smileTeeth({ view: 'after', missingToday: todayMouth.kase.missing, natural: patient.natural_shade ?? null, items: smileItemsOf(o, byId) }) }
    : null)
  const optionSmiles = useSmileImages(stage !== 'build' && draft ? draft.options.map(o => smileAskOf(o, 512)) : [])
  const chart = chartTeeth(toothChart, { items: [...todayMouth.kase.items, ...layer.kase.items], missing: todayMouth.kase.missing })

  const { data: partners = [] } = usePartnerOrgs()
  const partnerName = (org: string | null | undefined): string | null => {
    const p = org ? partners.find(x => x.org_id === org && x.status === 'active') : undefined
    return p ? p.name : null
  }
  const { data: names } = useProfileNames(draft?.doctor_id && draft.doctor_id !== user?.id ? [draft.doctor_id] : [])
  const doctorName = draft?.doctor_id && draft.doctor_id !== user?.id ? names?.get(draft.doctor_id)?.full_name ?? '' : displayName

  if (priceList.error instanceof PlansNotAvailable || plans.error instanceof PlansNotAvailable) {
    return <Shell onClose={onClose}><p className="p-6 text-sm text-page-muted">{t('app.notAvailableYet')}</p></Shell>
  }
  if (!draft || priceList.isLoading) {
    return <Shell onClose={onClose}><p className="flex items-center gap-2 p-6 text-sm text-page-muted"><Loader2 size={14} className="animate-spin" /> {t('plan.loading')}</p></Shell>
  }

  // ── Editing ────────────────────────────────────────────────────────────────
  const update = (fn: (d: PlanDraft) => PlanDraft) => setDraft(d => (d ? fn(d) : d))
  const updateOption = (id: string, fn: (o: OptionDraft) => OptionDraft) =>
    update(d => ({ ...d, options: d.options.map(o => (o.id === id ? fn(o) : o)) }))
  // A treatment's bar follows its teeth and its maker (C1).
  const updateItem = (id: string, fn: (i: ItemDraft) => ItemDraft) =>
    option && updateOption(option.id, o => {
      const items = o.items.map(i => (i.id === id ? fn(i) : i))
      const parent = items.find(i => i.id === id)
      return { ...o, items: parent && !isBarItem(parent) ? syncBar(items, parent, byId.get(parent.service_id)) : items }
    })
  const addItem = (it: ItemDraft) => {
    if (!option) return
    updateOption(option.id, o => ({ ...o, items: [...o.items, { ...it, sort: o.items.length }] }))
    setItemId(it.id)
  }

  const pickTreatment = (s: PublicService) => {
    if (!canWrite) return
    const kind = s.raviplaan?.kind ?? 'item'
    if (picked.length && (kind === 'tooth' || kind === 'bridge' || kind === 'arch')) {
      addItem(kind === 'arch'
        ? newItem(s, [], picked[0] >= 31 ? 'lower' : 'upper', option?.items.length ?? 0)
        : newItem(s, picked, null, option?.items.length ?? 0))
      setPicked([])
      setBrush(s.id)
      return
    }
    setPicked([])
    if (kind === 'mouth' || kind === 'item') {
      addItem(newItem(s, [], null, option?.items.length ?? 0))
      setBrush(null)
      return
    }
    // A per-tooth treatment: the next tooth tapped starts its item.
    setBrush(s.id)
    setItemId(null)
  }
  const onTooth = (tooth: number) => {
    if (!canWrite || !option) return
    // Teeth picked and no treatment yet: a tap adds or removes a tooth from the pick.
    if (picked.length && !brush && !item) {
      setPicked(p => (p.includes(tooth) ? p.filter(x => x !== tooth) : [...p, tooth].sort((a, b) => a - b)))
      return
    }
    setPicked([])
    if (item && (!brush || brush === item.service_id)) {
      updateItem(item.id, i => toggleTooth(i, byId.get(i.service_id), tooth))
      return
    }
    const s = brush ? byId.get(brush) : undefined
    if (s) {
      const kind = s.raviplaan?.kind
      addItem(kind === 'arch'
        ? newItem(s, [], tooth >= 31 ? 'lower' : 'upper', option.items.length)
        : newItem(s, [tooth], null, option.items.length))
      return
    }
    // No treatment picked: a tap on a planned tooth opens its item.
    const hit = option.items.find(i => i.teeth.includes(tooth))
    if (hit) { setItemId(hit.id); setBrush(hit.service_id) }
  }
  const onSweep = (teeth: number[], start: number) => {
    if (!canWrite || !option) return
    if (item && (!brush || brush === item.service_id)) { updateItem(item.id, i => addTeeth(i, byId.get(i.service_id), teeth)); return }
    const s = brush ? byId.get(brush) : undefined
    if (s && (s.raviplaan?.kind === 'tooth' || s.raviplaan?.kind === 'bridge')) addItem(newItem(s, teeth, null, option.items.length))
    else onTooth(start)
  }
  const removeItem = (id: string) => {
    if (!option) return
    const bar = barOf(option.items, id)
    updateOption(option.id, o => ({ ...o, items: o.items.filter(i => i.id !== id && i.id !== bar?.id) }))
    if (itemId === id) setItemId(null)
  }
  const addOption = () => {
    if (!option || draft.options.length >= OPTION_LABELS.length) return
    const copy = copyOption(option, OPTION_LABELS[draft.options.length], draft.options.length)
    // T1: a discount above the clinic's maximum is copied only by someone who may give it (with its reason).
    const next = perms.isOrgAdmin || (copy.discount_pct ?? 0) <= settings.planDiscountMaxPct
      ? copy
      : { ...copy, discount_pct: settings.planDiscountMaxPct || null, discount_reason: null }
    update(d => ({ ...d, options: [...d.options, next] }))
    setOptionId(next.id)
    setItemId(null)
  }
  const removeOption = async (id: string) => {
    if (draft.options.length < 2) return
    if (!(await confirmDialog({ message: t('plan.removeOptionConfirm'), danger: true }))) return
    update(d => ({ ...d, options: relabel(d.options.filter(o => o.id !== id)) }))
    setOptionId(null)
    setItemId(null)
  }

  const missingTeeth = itemsWithoutTeeth(draft, services)
  /** Save draft; true when the rows are saved. */
  const saveNow = async (): Promise<boolean> => {
    setError(null)
    if (missingTeeth.length) { setError(t('plan.tapTeethFirst', { items: missingTeeth.map(m => `${m.option}: ${m.item.names.nimi ?? ''}`).join(', ') })); return false }
    const noReason = draft.options.filter(o => discountNeedsReason(o.discount_pct, o.discount_reason, settings))
    if (noReason.length) { setError(t('plan.discountReasonMissing', { options: noReason.map(o => o.label).join(', ') })); return false }
    try {
      await save.mutateAsync({ draft, saved: base })
      const next = { ...draft, isNew: false }
      setDraft(next)
      setBase(next)
      setSavedAt(Date.now())
      return true
    } catch (e) {
      setError(e instanceof PlansNotAvailable ? t('app.notAvailableYet')
        : (e as { hint?: string } | null)?.hint === 'discount_over_max' ? t('plan.discountOverMax', { n: settings.planDiscountMaxPct })
          : t('plan.saveFailed'))
      return false
    }
  }
  const onSave = () => { void saveNow() }
  const close = async () => {
    if (dirty && !(await confirmDialog({ message: t('plan.leaveUnsaved'), confirmLabel: t('plan.leave'), cancelLabel: t('plan.keepEditing'), danger: true }))) return
    onClose()
  }

  const totals = option ? optionTotals(option) : { treatment: 0, discount: 0, total: 0 }
  const estimate = option ? estimateOption(option.items, services, settings, localDay(now), priceList.data?.closed ?? []) : null
  /** D2 (b): a visit item the automatic split puts at a treatment's visit: "Already included in <treatment>". */
  const includedIn = option
    ? new Map(includedVisitWarningsOfSplit(splitIntoVisits(option.items, services, settings, localDay(now), priceList.data?.closed ?? []), option.items, services)
      .map(w => [w.itemId, option.items.find(i => i.id === w.inItemId)?.names.nimi ?? byId.get(w.inServiceId)?.nimi ?? '']))
    : new Map<string, string>()

  // ── Step 2: the options for the patient (8.3) and the PDF (8.6) ───────────
  const planRow = plans.data?.plans.find(p => p.id === draft.id)
  const lang: PlanLang = draft.language ?? planRow?.language ?? clinic?.default_language ?? 'en'
  const deposit = planRow?.deposit !== null && planRow?.deposit !== undefined ? Number(planRow.deposit) : settings.planDeposit
  const chosen = chosenId ?? planRow?.chosen_option_id ?? null
  const shownUntil = validUntil ?? planRow?.prices_valid_until ?? null
  const viewsIn = (l: PlanLang) => patientOptions(draft.options, { lang: l, services, settings, deposit, doctorName: doctorName || null })
  const layers = draft.options.map(o => planLayerOf(o, services, 'plan'))
  const hasItems = draft.options.some(o => o.items.length > 0)

  /** Saved, with something in it, before anything leaves the builder. */
  const ready = async (): Promise<boolean> => {
    if (!hasItems) { setError(t('plan.addTreatmentFirst')); return false }
    if (dirty || draft.isNew) return saveNow()
    return true
  }
  /** "No Latvian name for: Crown": the clinic's own name is shown only after the doctor confirms (8.3). */
  const namesOk = async (l: PlanLang): Promise<boolean> => {
    const missing = missingPatientNames(draft.options, services, l)
    if (!missing.length) return true
    return confirmDialog({
      title: t('plan.missingNamesTitle', { language: langLabel(l) }),
      message: t('plan.missingNames', { language: langLabel(l), names: missing.join(', ') }),
      confirmLabel: t('plan.showAnyway'), cancelLabel: t('plan.addNamesFirst'),
    })
  }
  /** The presented snapshot of what is shown, in that language (sql/175). */
  const presentIn = async (l: PlanLang, via: 'screen' | 'pdf') => {
    const illustration = smile.show && smileFace ? { face: faceName(smileFace) } : null
    const r = await present.mutateAsync({ planId: draft.id, patientId: patient.id, shown: shownForSnapshot(viewsIn(l), l, via, deposit, illustration) })
    setValidUntil(r.prices_valid_until)
    const mark = (d: PlanDraft | null) => (d ? { ...d, status: 'presented' as const } : d)
    setDraft(mark)
    setBase(mark)
    return r
  }
  const setLanguage = async (l: PlanLang) => {
    await updatePlan.mutateAsync({ planId: draft.id, patientId: patient.id, patch: { language: l } })
    const withLang = (d: PlanDraft | null) => (d ? { ...d, language: l } : d)
    setDraft(withLang)
    setBase(withLang)
  }
  const failed = (e: unknown) => setError(e instanceof PlansNotAvailable ? t('app.notAvailableYet') : t('plan.presentFailed', { reason: describeError(e) }))

  const openCompare = async () => {
    if (!hasItems) { setError(t('plan.addTreatmentFirst')); return }
    if (canWrite && !(await ready())) return
    setError(null)
    setStage('compare')
  }
  /** S4: why "Show to patient" is disabled, said beside it; null when it may be pressed. */
  const showWhy: string | null = !hasItems ? t('plan.addTreatmentFirst') : busy || save.isPending ? t('plan.busyWait') : null
  const showToPatient = async () => {
    // The whole screen, asked for while the click still counts as the doctor's own (the browser allows it only then).
    void document.documentElement.requestFullscreen?.().catch(() => {})
    setBusy(true)
    try {
      if (!(await ready()) || !(await namesOk(lang))) { exitFullscreen(); return }
      await presentIn(lang, 'screen')
      setError(null)
      setStage('present')
    } catch (e) {
      exitFullscreen()
      failed(e)
    } finally {
      setBusy(false)
    }
  }
  /** "Back to plan": the builder, on the option the doctor was looking at. */
  const backToPlan = (id?: string) => {
    exitFullscreen()
    if (id) { setOptionId(id); setItemId(null); setBrush(null) }
    setStage('build')
  }
  /** A tweak made in Present mode: saved, then shown again (a new snapshot of what the patient sees). */
  refreshRef.current = () => {
    if (!dirty || busy || !canWrite) return
    setBusy(true)
    void (async () => {
      try {
        if (await saveNow()) await presentIn(lang, 'screen')
      } catch (e) {
        failed(e)
      } finally {
        setBusy(false)
      }
    })()
  }
  const handTablet = async () => {
    try {
      const has = await myPinSet()
      // A database without PINs: the account password leaves kiosk mode.
      if (has === false) { setAskPin(true); return }
    } catch { /* the password still leaves it */ }
    setStage('kiosk')
  }
  const continueToVisits = () => {
    exitFullscreen()
    setStage('visits')
  }
  const changeLanguage = async (l: PlanLang) => {
    if (l === lang) return
    setBusy(true)
    try {
      if (stage === 'present' || stage === 'kiosk') {
        // The patient now reads it in another language: shown again, a new snapshot in that language.
        if (!(await namesOk(l))) return
        await setLanguage(l)
        await presentIn(l, 'screen')
      } else {
        await setLanguage(l)
      }
      setError(null)
    } catch (e) {
      failed(e)
    } finally {
      setBusy(false)
    }
  }
  const choose = async (id: string) => {
    setBusy(true)
    try {
      await updatePlan.mutateAsync({ planId: draft.id, patientId: patient.id, patch: { chosen_option_id: id } })
      setChosenId(id)
      setError(null)
    } catch {
      setError(t('plan.chooseFailed'))
    } finally {
      setBusy(false)
    }
  }
  chooseRef.current = id => { if (id !== chosen) void choose(id) }
  /** Each option's mouth map as the PDF and the second screen show it (an SVG document), in the options' order. */
  /** Each option's map as a picture: the PDF's (as it was), and the second screen's with the sides in the plan's language. */
  const optionMaps = (sides?: { right: string; left: string }) => draft.options.map((o, i) => mouthMapSvg(todayMouth.kase, todayMouth.colors, {
    chart: chartTeeth(toothChart, { items: [...todayMouth.kase.items, ...layers[i].kase.items], missing: todayMouth.kase.missing }),
    plan: layers[i], width: 360, sides,
  }))
  /** The chosen option's saved visits and schedule, for the PDF (release 3); none before the plan is split. */
  const pdfSchedule = (): PlanPdfSchedule | null => {
    const o = draft.options.find(x => x.id === chosen)
    if (!o || !boardRows.data) return null
    const board = boardFromRows(boardRows.data.visits, boardRows.data.steps, o.id, new Set(o.items.map(i => i.id)))
    if (!board.visits.length) return null
    const s = paymentSchedule(o, splitOf(board), planRow?.pay_mode ?? 'per_visit', deposit, settings)
    return { label: o.label, visits: ordered(board).visits.map(v => ({ seq: v.seq, day: v.day, time: v.time })), rows: s.rows, total: s.total }
  }
  const openVisits = async () => {
    if (!hasItems) { setError(t('plan.addTreatmentFirst')); return }
    if (canWrite && !(await ready())) return
    setError(null)
    setStage('visits')
  }
  const makePdf = async () => {
    setBusy(true)
    setError(null)
    try {
      if (!(await ready()) || !(await namesOk(lang))) return
      const views = viewsIn(lang)
      const day0 = localDay(now)
      const maps = optionMaps()
      // The smile pictures, made before the HTML (the PDF window runs no script); one that cannot be drawn is left out.
      const smiles = await Promise.all(draft.options.map(o => {
        const ask = smileAskOf(o, 280)
        return ask ? smileImage({ ...ask, stamp: smileText(lang).label }).catch(() => null) : Promise.resolve(null)
      }))
      await makePlanPdf({
        // The export is recorded first (sql/106, 176): no entry, no file.
        record: () => recordExport('treatment_plan_pdf', 1, { options: views.length, language: lang }),
        present: () => presentIn(lang, 'pdf'),
        html: until => planPdfHtml({
          lang, clinicName: clinic?.name ?? '', patientName: patient.nimi, doctorName: doctorName || null, today: day0,
          version: draft.version, title: draft.title, note: planRow?.note ?? null, validUntil: until, deposit,
          vat: vatOf(draft.options, services), options: views, maps, schedule: pdfSchedule(),
          smiles, smileLabel: smileText(lang).label, theme: pageTokensOf(currentTheme()),
        }),
        toPdf: async html => (window.wivo?.htmlToPdf ? window.wivo.htmlToPdf(html) : undefined),
        save: downloadFile,
      }, `${pt(lang, 'pdfTitle')} ${patient.nimi} ${day0}`)
    } catch (e) {
      setError(e instanceof PlansNotAvailable ? t('app.notAvailableYet') : t('plan.pdfFailed', { reason: describeError(e) }))
    } finally {
      setBusy(false)
    }
  }

  if (stage === 'visits' || stage === 'accept') {
    return (
      <Shell onClose={() => setStage('build')} wide>
        <PlanVisitsStep patient={patient} draft={draft} planRow={planRow} services={services} closed={priceList.data?.closed ?? []}
          settings={settings} now={now} stage={stage} onStage={setStage} onBack={() => setStage('build')} onDone={onClose} onOpenPlan={onOpenPlan} onOpenJob={onOpenJob} chosenId={chosen} />
      </Shell>
    )
  }

  if (stage !== 'build') {
    const optionsProps = {
      lang, views: viewsIn(lang), layers, today: todayMouth, toothChart, patientName: patient.nimi, doctorName: doctorName || null,
      deposit, validUntil: shownUntil, chosenId: chosen, busy, error, onLanguage: (l: PlanLang) => void changeLanguage(l), canPresent: canWrite,
      planId: draft.id,
      smiles: optionSmiles.map(x => (x.status === 'ready' ? x.url : null)),
    }
    const tweaks: PlanTweaks | undefined = canWrite ? {
      options: draft.options, services: byId, settings,
      onItem: (oid, iid, fn) => updateOption(oid, o => ({ ...o, items: o.items.map(i => (i.id === iid ? fn(i) : i)) })),
      onRemoveItem: (oid, iid) => updateOption(oid, o => ({ ...o, items: o.items.filter(i => i.id !== iid) })),
      onDiscount: (oid, pct) => updateOption(oid, o => ({ ...o, discount_pct: pct || null, discount_amount: null })),
    } : undefined
    return (
      <Shell onClose={() => { if (stage === 'compare') setStage('build') }} wide>
        <PlanOptions mode="doctor" {...optionsProps} onBack={backToPlan}
          onShowToPatient={() => void showToPatient()} onPdf={() => void makePdf()} onNext={() => setStage('visits')} />
        {stage === 'present' && (
          <PlanOptions mode="present" {...optionsProps} onChoose={id => void choose(id)} onBack={backToPlan} tweaks={tweaks}
            onKiosk={() => void handTablet()} onNext={continueToVisits}
            onSecondScreen={canWrite ? () => { setScreenAsked(true); setScreenDialog(true) } : undefined} secondScreenOn={screenAsked} />
        )}
        {screenAsked && (stage === 'present' || stage === 'kiosk') && (
          <SecondScreen planId={draft.id} dialog={screenDialog} onCloseDialog={() => setScreenDialog(false)}
            onStopped={() => { setScreenAsked(false); setScreenDialog(false) }} onChosen={id => chooseRef.current(id)}
            smileAsks={draft.options.map(o => smileAskOf(o, 320))}
            input={{ lang, doctor: doctorName || null, views: optionsProps.views, maps: optionMaps({ right: pt(lang, 'right'), left: pt(lang, 'left') }), deposit, validUntil: shownUntil, chosenId: chosen, theme: currentTheme() }} />
        )}
        {stage === 'kiosk' && (
          <PlanOptions mode="kiosk" {...optionsProps} onChoose={id => void choose(id)} onBack={() => {}} onUnlock={() => setStage('present')} />
        )}
        {askPin && (
          <Layer>
            <div role="alertdialog" aria-modal="true" aria-label={t('kioskPin.setFirstTitle')} className="fixed inset-0 z-modal flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-sm space-y-3 rounded-2xl bg-bg-card p-5 shadow-xl" data-plan-set-pin>
                <h2 className="text-base font-bold text-ink">{t('kioskPin.setFirstTitle')}</h2>
                <p className="text-xs text-ink-muted">{t('kioskPin.setFirst')}</p>
                <PinForm autoFocus onCancel={() => setAskPin(false)} onDone={() => { setAskPin(false); setStage('kiosk') }} />
              </div>
            </div>
          </Layer>
        )}
      </Shell>
    )
  }

  return (
    <Shell onClose={close} wide>
      {/* ── Header: the patient, the doctor, the date; Save draft ──────────── */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-faint/20 px-4 py-3 sm:px-6">
        <button type="button" onClick={close} className="flex items-center gap-1.5 text-sm font-medium text-page-muted hover:text-page-ink">
          <ArrowLeft size={15} /> {patient.nimi}
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="type-card text-page-ink">{t('plan.title')}</h2>
          <p className="text-xs text-page-muted">
            {[doctorName ? withDoctorTitle(doctorName, n => t('plan.byDoctor', { doctor: n })) : null, day(localDay(now)), t('plan.version', { n: draft.version }), STATUS_LABEL(draft.status)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <input className="input text-sm w-56" value={draft.title ?? ''} disabled={!canWrite} placeholder={t('plan.planTitlePlaceholder')}
          aria-label={t('plan.planTitle')} onChange={e => update(d => ({ ...d, title: e.target.value }))} />
        <select className="input text-sm w-auto" value={draft.language ?? ''} disabled={!canWrite} aria-label={t('plan.patientLanguage')} title={t('plan.patientLanguage')}
          onChange={e => update(d => ({ ...d, language: (e.target.value || null) as PlanLang | null }))}>
          <option value="">{t('plan.clinicLanguage')}</option>
          {PLAN_LANGS.map(l => <option key={l} value={l}>{langLabel(l)}</option>)}
        </select>
        {hasItems && !draft.isNew && (
          <button type="button" onClick={() => void openVisits()} disabled={busy || save.isPending}
            className="btn-on-page" data-plan-visits-open>
            <CalendarRange size={14} /> {t('plan.visitsStep')}
          </button>
        )}
        {canWrite && (
          <button type="button" onClick={() => void showToPatient()} disabled={!!showWhy}
            aria-describedby={showWhy ? 'plan-show-why' : undefined} className="btn-on-page" data-plan-show>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <MonitorPlay size={14} />} {t('plan.showToPatient')}
          </button>
        )}
        {canWrite && (
          <button type="button" onClick={onSave} disabled={save.isPending || !dirty} className="btn-page-primary" data-plan-save>
            {save.isPending ? <Loader2 size={14} className="animate-spin" /> : savedAt && !dirty ? <Check size={14} /> : <Save size={14} />}
            {savedAt && !dirty ? t('plan.saved') : t('plan.saveDraft')}
          </button>
        )}
      </header>
      {/* S4: why "Show to patient" cannot be pressed now, in words beside it. */}
      {canWrite && showWhy && (
        <p id="plan-show-why" role="status" className="px-4 pt-2 text-right text-xs font-medium text-page-ink sm:px-6" data-plan-show-why>{showWhy}</p>
      )}
      {error && (
        <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:mx-6">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-6 lg:grid-cols-[minmax(180px,220px)_minmax(0,1fr)_minmax(320px,400px)]">
        {/* ── Left: what to do, in the clinic's own order ───────────────────── */}
        <section className="card space-y-2 self-start p-3" aria-label={t('plan.whatToDo')} data-plan-rail>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('plan.whatToDo')}</h3>
          {offered.length === 0 && <p className="text-sm text-ink-muted">{t('plan.noTreatments')}</p>}
          <ul className="space-y-1">
            {offered.map(s => (
              <li key={s.id}>
                <button type="button" disabled={!canWrite} aria-pressed={brush === s.id} onClick={() => pickTreatment(s)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-60 ${brush === s.id ? 'border-accent bg-accent/10 font-semibold text-accent' : 'border-ink-faint/25 text-ink hover:bg-bg-sidebar'}`}>
                  {s.nimi}
                  <span className="block text-[11px] font-normal text-ink-muted">{UNIT_KIND_LABEL(s.raviplaan!.kind)}</span>
                </button>
              </li>
            ))}
          </ul>
          {picked.length > 0 && canWrite
            ? <p className="text-xs font-semibold text-accent" data-plan-picked>{t('plan.toothPicked', { teeth: teethLabel(picked) })}</p>
            : <p className="text-[11px] text-ink-muted">{t('plan.pickThenTap')}</p>}
        </section>

        {/* ── Middle: the mouth map, today and the plan ──────────────────────── */}
        <section className="card min-w-0 space-y-2 self-start p-3" aria-label={t('plan.mouth')}>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('plan.mapView')}>
            {PLAN_VIEWS.map(v => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={`min-h-[32px] rounded-lg border px-3 text-xs font-semibold ${view === v ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
                {VIEW_LABEL(v)}
              </button>
            ))}
          </div>
          <div data-plan-map className="surface-warm mx-auto w-full max-w-[640px] rounded-xl">
            <CaseChart kase={todayMouth.kase} colors={todayMouth.colors} selection={item?.teeth ?? picked} anchor={null} activeId={null}
              mirror={false} chart={chart} minWidth={320} noGroupLegend plan={layer} readOnly={!canWrite}
              onTooth={onTooth} onSweep={onSweep} onMenu={onTooth} />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft" aria-label={t('plan.mapLegend')}>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm bg-ink-faint/60" />{t('plan.legendThere')}</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm border-2 border-dashed border-accent" />{t('plan.legendPlanned')}</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="text-base font-black leading-none" style={{ color: EXTRACTION_RED }}>×</span>{t('plan.legendExtraction')}</li>
          </ul>
        </section>

        {/* ── Right: options, items, the item, the total ─────────────────────── */}
        <section className="card min-w-0 space-y-3 self-start p-3" aria-label={t('plan.options')}>
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label={t('plan.options')}>
            {draft.options.map(o => (
              <span key={o.id} className="flex items-center">
                <button type="button" role="tab" aria-selected={o.id === option?.id} onClick={() => { setOptionId(o.id); setItemId(null) }}
                  className={`min-h-[34px] rounded-lg border px-3 text-sm font-semibold ${o.id === option?.id ? 'border-accent bg-accent text-white' : 'border-ink-faint/30 text-ink hover:bg-bg-sidebar'}`}>
                  {t('plan.optionLabel', { label: o.label })}
                </button>
                {canWrite && draft.options.length > 1 && o.id === option?.id && (
                  <button type="button" onClick={() => void removeOption(o.id)} className="p-1 text-ink-faint hover:text-red-600"
                    aria-label={t('plan.removeOption', { label: o.label })} title={t('plan.removeOption', { label: o.label })}><X size={13} /></button>
                )}
              </span>
            ))}
            {canWrite && draft.options.length < OPTION_LABELS.length && (
              <button type="button" onClick={addOption} className="min-h-[34px] rounded-lg border border-dashed border-ink-faint/40 px-3 text-sm text-ink-soft hover:bg-bg-sidebar">
                <Plus size={13} className="inline" /> {t('plan.addOption', { label: OPTION_LABELS[draft.options.length] })}
              </button>
            )}
          </div>

          {option && (
            <div className="space-y-2 rounded-xl border border-ink-faint/20 p-3" role="tabpanel">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input className="input text-sm" value={option.title ?? ''} disabled={!canWrite} placeholder={t('plan.optionTitlePlaceholder')}
                  aria-label={t('plan.optionTitle')} onChange={e => updateOption(option.id, o => ({ ...o, title: e.target.value }))} />
                <input className="input text-sm" value={option.subtitle ?? ''} disabled={!canWrite} placeholder={t('plan.optionSubtitlePlaceholder')}
                  aria-label={t('plan.optionSubtitle')} onChange={e => updateOption(option.id, o => ({ ...o, subtitle: e.target.value }))} />
              </div>
              <label className="flex items-center gap-2 text-xs text-ink-soft">
                <input type="checkbox" disabled={!canWrite} checked={option.doctor_recommends}
                  onChange={e => update(d => ({ ...d, options: setRecommended(d.options, e.target.checked ? option.id : null) }))} />
                {t('plan.doctorRecommends', { doctor: doctorName || t('plan.theDoctor') })}
              </label>

              {option.items.length === 0 && <p className="text-sm text-ink-muted">{t('plan.noItems')}</p>}
              <ul className="space-y-1.5" aria-label={t('plan.items')}>
                {option.items.map(i => {
                  const s = byId.get(i.service_id)
                  return (
                    <li key={i.id}>
                      <button type="button" onClick={() => { setItemId(i.id); setBrush(i.service_id) }} aria-pressed={i.id === item?.id}
                        className={`w-full rounded-lg border p-2.5 text-left ${i.id === item?.id ? 'border-accent bg-accent/5' : 'border-ink-faint/20 hover:bg-bg-sidebar'}`} data-plan-item>
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 break-words text-sm font-semibold text-ink">
                            {i.names.nimi ?? s?.nimi ?? i.service_id}
                            {i.teeth.length > 0 && <span className="font-normal text-ink-muted"> · {teethLabel(i.teeth)}</span>}
                            {i.arch && <span className="font-normal text-ink-muted"> · {archLabel(i.arch)}</span>}
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{eur(itemTotal(i))}</span>
                        </span>
                        <span className="block text-xs text-ink-muted">
                          {[
                            i.material_names?.nimi,
                            i.material_key ? makerLine(i, partnerName(i.partner_org)) : null,
                            i.shade_later ? t('plan.shadeLater') : i.shade,
                            i.price_override !== null ? t('plan.priceChanged') : i.qty > 1 ? `${i.qty} × ${eur(i.unit_price)}` : null,
                          ].filter(Boolean).join(' · ')}
                        </span>
                        {includedIn.has(i.id) && (
                          <span className="mt-0.5 flex items-center gap-1 text-xs text-amber-800 dark:text-amber-200" data-plan-included>
                            <AlertTriangle size={12} aria-hidden="true" /> {t('plan.alreadyIncluded', { service: includedIn.get(i.id) ?? '' })}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>

              {item && (
                <ItemCard key={item.id} item={item} service={byId.get(item.service_id)} canWrite={canWrite} partnerName={partnerName}
                  bar={barOf(option.items, item.id)} partners={partners.filter(x => x.status === 'active').map(x => ({ id: x.org_id, name: x.name }))}
                  onFramework={key => updateOption(option.id, o => ({ ...o, items: withFramework(o.items, item, byId.get(item.service_id), key) }))}
                  onChange={fn => updateItem(item.id, fn)} onRemove={() => removeItem(item.id)} onDone={() => { setItemId(null); setBrush(null) }} />
              )}

              {/* T8: the smile illustration beside the material and the shade, following them live. */}
              <SmilePanel patient={patient} missingToday={todayMouth.kase.missing} items={smileItemsOf(option, byId)} lang={lang}
                today={localDay(now)} smile={smile} onSmile={setSmile} canWrite={canWrite} optionLabel={option.label} />

              {/* The live total: the package discount is the doctor's, within the clinic's maximum. */}
              <div className="space-y-1 border-t border-ink-faint/15 pt-2 text-sm" data-plan-totals>
                <div className="flex justify-between"><span className="text-ink-soft">{t('plan.treatmentTotal')}</span><span className="tabular-nums">{eur(totals.treatment)}</span></div>
                <div className="flex items-start justify-between gap-2">
                  <DiscountField pct={option.discount_pct} reason={option.discount_reason} max={settings.planDiscountMaxPct}
                    mayGoOver={perms.isOrgAdmin} disabled={!canWrite}
                    onChange={(pct, reason) => updateOption(option.id, o => ({ ...o, discount_pct: pct, discount_reason: reason, discount_amount: null }))} />
                  <span className="pt-1 tabular-nums">{totals.discount > 0 ? `−${eur(totals.discount)}` : eur(0)}</span>
                </div>
                <div className="flex justify-between text-base font-bold"><span>{t('plan.total')}</span><span className="tabular-nums">{eur(totals.total)}</span></div>
                {estimate && estimate.visits > 0 && (
                  <p className="text-xs text-ink-muted" data-plan-estimate>
                    {t('plan.estimate', { visits: estimate.visits, months: estimate.months, date: day(estimate.readyEarliest) })}
                  </p>
                )}
                <button type="button" onClick={() => void openCompare()} disabled={busy || save.isPending || !hasItems}
                  className="btn-primary mt-2 w-full justify-center disabled:opacity-40" data-plan-compare-open>
                  {t('plan.compareOptions')} <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <footer className="border-t border-ink-faint/20 px-4 py-2 text-center text-xs font-medium text-page-muted sm:px-6" data-plan-footer>
        {t('plan.footer')}
      </footer>
    </Shell>
  )
}

export const STATUS_LABEL = (s: PlanDraft['status']): string => ({
  draft: t('plan.statusDraft'), presented: t('plan.statusPresented'), accepted: t('plan.statusAccepted'),
  replaced: t('plan.statusReplaced'), declined: t('plan.statusDeclined'), cancelled: t('plan.statusCancelled'),
})[s]

const archLabel = (a: 'upper' | 'lower' | 'both'): string =>
  a === 'upper' ? t('wizard.upperJaw') : a === 'lower' ? t('wizard.lowerJaw') : t('plan.bothJaws')

/** "In-house", or "Partner: Dentiks · +4 days" (never "maker": wivo-2.0-spec, 4.3). */
function makerLine(i: Pick<ItemDraft, 'made_by' | 'extra_days'>, partner: string | null): string {
  if (i.made_by !== 'partner') return t('plan.inHouse')
  const who = partner ? t('plan.partnerNamed', { name: partner }) : t('plan.partnerNotConnected')
  return i.extra_days > 0 ? `${who} · ${t('plan.plusDays', { n: i.extra_days })}` : who
}

/** The item being edited: material, shade or "Decide later", price, lab note. */
function ItemCard({ item, service, canWrite, partnerName, bar, partners, onFramework, onChange, onRemove, onDone }: {
  item: ItemDraft
  service: PublicService | undefined
  canWrite: boolean
  partnerName: (org: string | null | undefined) => string | null
  /** The bar under this item (C1), if any. */
  bar?: ItemDraft
  /** The clinic's active partners (C2). */
  partners: { id: string; name: string }[]
  onFramework: (key: string | null) => void
  onChange: (fn: (i: ItemDraft) => ItemDraft) => void
  onRemove: () => void
  onDone: () => void
}) {
  const isBar = isBarItem(item)
  const frameworks = isBar ? [] : (service?.raviplaan?.raamid ?? []).filter(f => !f.arhiivis || (bar && barKeyOf(bar) === f.key))
  // C2: who makes it; choosing a partner takes that partner's usual working days here, when known (E2).
  const partnerIds = useMemo(() => partners.map(x => x.id), [partners])
  // T6: who makes it and the shade are offered for every treatment (not a bar, not a visit or consultation).
  const makes = !isBar && !!service && !isVisitService(service)
  const hints = useLabHints([], makes ? partnerIds : [], makes && canWrite)
  const materials = isBar ? [] : (service?.raviplaan?.materjalid ?? []).filter(m => !m.arhiivis || m.key === item.material_key)
  const material = materials.find(m => m.key === item.material_key)
  const [editPrice, setEditPrice] = useState(item.price_override !== null)
  const listTotal = itemTotal({ ...item, price_override: null })
  // A whitening service (ticked in the price list) asks for its target shade: the smile illustration draws the natural teeth in it.
  const whitening = !isBar && !!service?.raviplaan?.valgendus
  const asksShade = whitening || (makes && (material ? material.toon : true))
  // T7: the partner's own price for this treatment, where the price list has a material made by that partner.
  const partnerMaterial = item.made_by === 'partner' && item.partner_org
    ? materials.find(m => m.teeb === 'partner' && m.partnerOrg === item.partner_org && m.key !== item.material_key) ?? null
    : null
  // T7: the lab's cost and the margin, for the doctor only (never on the patient's view or the PDF).
  const { types } = useWorkTypes()
  const prices = usePartnerUnitPrices(makes && item.made_by === 'partner' && item.partner_org ? [item.partner_org] : [], makes && canWrite)
  const workType = service?.raviplaan?.workType ?? null
  const units = item.teeth.length || item.qty
  // Where a partner's price came from: the job and the day it was agreed (Kevin 2026-12-04).
  const from = item.made_by === 'partner' ? partnerSourceOf(prices.data ?? new Map(), item.partner_org, workType) : null
  const lab$ = makes && workType ? labCostOf({
    madeBy: item.made_by === 'partner' ? 'partner' : 'in_house', units,
    ownAmount: workTypePriceFor(workType, types, units)?.amount ?? null,
    partnerUnit: from?.unit ?? null,
    patientTotal: itemTotal(item),
    set: item.lab_cost ?? null,
  }) : null
  const [editLab, setEditLab] = useState(false)
  const labText = (): string => {
    if (!lab$) return item.made_by === 'partner' ? t('plan.labCostPartnerUnknown') : t('plan.labCostOwnUnknown', { type: workType ?? '' })
    const money = { cost: eur(lab$.cost), margin: eur(lab$.margin) }
    if (lab$.source === 'set') return t('plan.labCostSet', { ...money })
    if (lab$.source === 'own') return t('plan.labCostOwn', { ...money })
    const name = partnerName(item.partner_org) ?? ''
    const date = fmtDate(from?.at, 'd MMM yyyy', '')
    return from?.jobCode
      ? t('plan.labCostPartnerFrom', { ...money, name, job: from.jobCode, date })
      : t('plan.labCostPartnerFromDay', { ...money, name, date })
  }

  return (
    <div className="space-y-3 rounded-xl border border-accent/40 bg-accent/5 p-3" data-plan-item-card>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold text-ink">
          {item.names.nimi ?? service?.nimi}
          {item.teeth.length > 0 && <span className="font-normal text-ink-muted"> · {teethLabel(item.teeth)}</span>}
        </p>
        <button type="button" onClick={onDone} className="text-xs font-semibold text-accent">{t('plan.done')}</button>
      </div>
      {!service && <p className="text-xs text-amber-700">{t('plan.notInPriceList')}</p>}
      {service && !isBar && materials.length === 0 && (
        <p className="text-xs text-ink-muted" data-plan-no-materials>{t('plan.noMaterials')}</p>
      )}

      {materials.length > 0 && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-xs font-semibold text-ink-soft">{t('plan.material')}</legend>
          {materials.map(m => {
            const partner = m.teeb === 'partner' ? partnerName(m.partnerOrg) : null
            // A material whose partnership ended is kept on an old item, never offered for a new choice.
            const unusable = m.teeb === 'partner' && !partner && m.key !== item.material_key
            return (
              <button key={m.key} type="button" disabled={!canWrite || unusable} aria-pressed={m.key === item.material_key}
                onClick={() => onChange(i => withMaterial(i, service, i.material_key === m.key ? null : m.key))}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-50 ${m.key === item.material_key ? 'border-accent bg-white ring-2 ring-accent/40 dark:bg-transparent' : 'border-ink-faint/25 hover:bg-bg-sidebar'}`}>
                <span className="min-w-0">
                  <span className="font-semibold text-ink">{m.nimi}</span>
                  <span className="block text-xs text-ink-muted">
                    {m.teeb === 'partner'
                      ? `${partner ? t('plan.partnerNamed', { name: partner }) : t('plan.partnerNotConnected')}${m.lisaPaevad > 0 ? ` · ${t('plan.plusDays', { n: m.lisaPaevad })}` : ''}`
                      : t('plan.inHouse')}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-ink">{t('plan.perUnit', { price: eur(m.hind), unit: UNIT_KIND_LABEL(service!.raviplaan!.kind).toLowerCase() })}</span>
              </button>
            )
          })}
        </fieldset>
      )}

      {frameworks.length > 0 && (
        <label className="block text-xs font-semibold text-ink-soft" data-plan-framework>
          {t('plan.framework')}
          <select className="input mt-1 w-full text-sm" disabled={!canWrite} value={bar ? barKeyOf(bar) ?? '' : ''}
            onChange={e => onFramework(e.target.value || null)}>
            <option value="">{t('plan.noFramework')}</option>
            {frameworks.map(f => (
              <option key={f.key} value={f.key}>
                {f.nimi} · {f.yhik === 'bar' ? t('plan.frameworkPerBar', { price: eur(f.hind) }) : f.yhik === 'implant' ? t('plan.frameworkPerImplant', { price: eur(f.hind) }) : t('plan.frameworkPerSpan', { price: eur(f.hind) })}
              </option>
            ))}
          </select>
        </label>
      )}

      {makes && (
        <label className="block text-xs font-semibold text-ink-soft" data-plan-maker>
          {t('plan.madeBy')}
          <select className="input mt-1 w-full text-sm" disabled={!canWrite} value={item.made_by === 'partner' ? item.partner_org ?? '' : ''}
            onChange={e => {
              const org = e.target.value || null
              const hint = org ? hints.data?.partners.get(org) : undefined
              const m = service?.raviplaan?.materjalid.find(x => x.key === item.material_key)
              onChange(i => ({
                ...i, made_by: org ? 'partner' : 'in_house', partner_org: org,
                lab_days: hint ? hint.days : m?.laboriPaevad ?? i.lab_days,
                extra_days: hint ? 0 : m?.teeb === 'partner' && org ? m.lisaPaevad : 0,
              }))
            }}>
            <option value="">{t('plan.inHouse')}</option>
            {partners.map(x => <option key={x.id} value={x.id}>{t('plan.partnerNamed', { name: x.name })}</option>)}
          </select>
          {item.made_by === 'partner' && item.partner_org && hints.data?.partners.get(item.partner_org) && (
            <span className="mt-1 block font-normal text-ink-muted">{t('plan.labHintPartner', { n: hints.data.partners.get(item.partner_org)!.days })}</span>
          )}
          {partnerMaterial && canWrite && (
            <button type="button" className="mt-1 block text-left font-semibold text-accent" data-plan-partner-price
              onClick={() => onChange(i => withMaterial(i, service, partnerMaterial.key))}>
              {t('plan.usePartnerPrice', { name: partnerName(item.partner_org) ?? '', price: eur(partnerMaterial.hind) })}
            </button>
          )}
        </label>
      )}

      {asksShade && (
        <div className="space-y-2">
          {whitening && <p className="text-xs font-semibold text-ink-soft" data-plan-whitening>{t('smile.whiteningTarget')}</p>}
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" disabled={!canWrite} checked={item.shade_later}
              onChange={e => onChange(i => ({ ...i, shade_later: e.target.checked, shade: e.target.checked ? null : i.shade }))} />
            {t('plan.shadeLater')}
          </label>
          {!item.shade_later && canWrite && (
            <ShadeField value={item.shade ? { base: item.shade, incisal: item.shade_incisal ?? undefined, cervical: item.shade_cervical ?? undefined } : undefined}
              onChange={sh => onChange(i => repriced({ ...i, shade: sh.base ?? null, shade_incisal: sh.incisal ?? null, shade_cervical: sh.cervical ?? null }, service))} />
          )}
          {!canWrite && item.shade && <p className="text-sm">{item.shade}</p>}
        </div>
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-ink-soft">{t('plan.price')}</p>
        <p className="text-sm tabular-nums text-ink">
          {item.qty > 0 ? `${item.qty} × ${eur(item.unit_price)} = ${eur(listTotal)}` : t('plan.tapTeeth')}
        </p>
        {makes && workType && item.qty > 0 && (
          <div className="rounded-md bg-bg-sidebar px-2 py-1 text-xs text-ink-soft" data-plan-lab-cost title={t('plan.labCostDoctorOnly')}>
            <p>{labText()}</p>
            <span className="block text-[11px] text-ink-faint">{t('plan.labCostDoctorOnly')}</span>
            {/* The doctor may change it for this plan (sql/203); never on what the patient sees. */}
            {canWrite && (editLab
              ? (
                <label className="mt-1 flex flex-wrap items-center gap-2" data-plan-lab-cost-edit>
                  <span className="font-semibold">{t('plan.labCostField')}</span>
                  <input type="number" min={0} step="0.01" autoFocus className="input w-28 py-1 text-sm tabular-nums"
                    defaultValue={lab$ ? String(lab$.cost) : ''}
                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditLab(false) }}
                    onBlur={e => {
                      const v = e.target.value.trim() === '' ? null : Number(e.target.value)
                      if (v === null || (Number.isFinite(v) && v >= 0)) onChange(i => ({ ...i, lab_cost: v === null ? null : Math.round(v * 100) / 100 }))
                      setEditLab(false)
                    }} />
                </label>
              )
              : (
                <span className="mt-1 flex flex-wrap gap-3">
                  <button type="button" onClick={() => setEditLab(true)} className="font-semibold text-accent" data-plan-lab-cost-change>{t('plan.labCostChange')}</button>
                  {item.lab_cost != null && (
                    <button type="button" onClick={() => onChange(i => ({ ...i, lab_cost: null }))} className="font-semibold text-accent" data-plan-lab-cost-usual>{t('plan.labCostUsual')}</button>
                  )}
                </span>
              ))}
          </div>
        )}
        {canWrite && !editPrice && (
          <button type="button" onClick={() => setEditPrice(true)} className="text-xs font-semibold text-accent">{t('plan.changePrice')}</button>
        )}
        {editPrice && (
          <div className="flex flex-wrap items-center gap-2">
            <input type="number" min={0} step="0.01" disabled={!canWrite} className="input w-32 text-sm" aria-label={t('plan.priceByHand')}
              value={item.price_override ?? ''} placeholder={String(listTotal)}
              onChange={e => onChange(i => ({ ...i, price_override: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) }))} />
            {item.price_override !== null && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200">{t('plan.priceChanged')}</span>}
            {canWrite && (
              <button type="button" className="text-xs text-ink-soft underline" onClick={() => { onChange(i => ({ ...i, price_override: null })); setEditPrice(false) }}>
                {t('plan.useListPrice')}
              </button>
            )}
          </div>
        )}
      </div>

      {service?.raviplaan?.restoration && (
        <div>
          <label className="label">{t('plan.labNote')}</label>
          <textarea className="input min-h-[60px] text-sm" disabled={!canWrite} value={item.lab_note ?? ''} maxLength={2000}
            placeholder={t('plan.labNotePlaceholder')} onChange={e => onChange(i => ({ ...i, lab_note: e.target.value }))} />
          <p className="mt-1 text-[11px] text-ink-faint">{t('plan.labNoteHelp')}</p>
        </div>
      )}

      {canWrite && (
        <button type="button" onClick={onRemove} className="flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:underline">
          <Trash2 size={12} /> {t('plan.removeItem')}
        </button>
      )}
    </div>
  )
}

const exitFullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }

/** The builder's frame: the whole window, over the patient card. */
function Shell({ children, onClose, wide }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <Layer>
      <div role="dialog" aria-modal="true" aria-label={t('plan.title')} data-plan-builder
        className={`theme-page plan-page fixed inset-0 z-modal flex flex-col bg-bg ${wide ? '' : 'items-start'}`}>
        {!wide && (
          <div className="flex w-full justify-end p-3">
            <button type="button" onClick={onClose} className="btn-ghost" aria-label={t('plan.close')}><X size={16} /></button>
          </div>
        )}
        {children}
      </div>
    </Layer>
  )
}
