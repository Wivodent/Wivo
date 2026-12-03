/**
 * DEV ONLY: the 2D tooth chart with fake cases, one state per address, to look
 * at without a database (npm run chart:preview, then
 * http://localhost:5180/chart-preview.html). Screenshots of every state:
 * node scripts/chart-preview-shots.mjs (docs/chart-preview/).
 *
 * Never part of a build: electron.vite.config.ts and vite.mobile.config.ts
 * name their pages, and this page (chart-preview.html) is not one of them
 * (src/renderer/src/dev/chartPreview.test.ts checks).
 *
 *   ?state=<name>&theme=hele|contrast[&debug=1][&onPage=1]
 *
 * onPage=1 draws the chart straight on the page, with no card around it (the
 * mouth map has no card of its own: its numbers, legend and sides on navy).
 *
 * debug=1 (and the debug-* states) draws, over the mouth map, each gum's ridge
 * centre line as fitted (red dashes: it should run under the blue dots), each
 * tooth's centre (blue), and where its number goes
 * (green dot and box, on a green line along the arch's outward normal).
 */
import { StrictMode, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import '../styles/index.css'
import {
  EMPTY_CASE, ITEM_COLORS, DEFAULT_CATALOG, applyRestoration, markMissing, chartTeeth, quickJobSteps, makeBar, setBarItems,
  type CaseState, type CaseSpec, type Restoration,
} from '@shared/case'
import { createEmptyNewJobState, wizardFieldsFromCase, type NewJobState } from '@shared/wizard'
import { CaseChart } from '../components/NewJobWizard/case/CaseChart'
import { CaseColumns } from '../components/NewJobWizard/case/CaseColumns'
import { CasePanel } from '../components/NewJobWizard/case/CasePanel'
import { CaseDetails } from '../components/NewJobWizard/case/CaseDetails'
import { CaseRail } from '../components/NewJobWizard/case/CaseRail'
import { QuickJobsButton } from '../components/NewJobWizard/case/QuickJobs'
import { useCaseEditor, type Brush } from '../components/NewJobWizard/case/useCaseEditor'
import { SelectionBar } from '../components/NewJobWizard/case/SelectionBar'
import { ToothMenu } from '../components/NewJobWizard/case/ToothMenu'
import { MissingToothDialog } from '../components/NewJobWizard/case/MissingToothDialog'
import { CaseBoard } from '../components/NewJobWizard/case/CaseBoard'
import { buildCaseHistory, missingToMark } from '../components/NewJobWizard/case/caseHistory'
import { toothChains } from '../lib/toothHistory'
import { caseOfJob } from '@shared/case'
import { HISTORY_JOBS, HISTORY_PATIENT_ID, HISTORY_TOOTH_ROWS } from './previewCaseHistory'
import { clickTooth, startRange, NO_SELECTION } from '../components/NewJobWizard/case/toothSelection'
import { SectionCard } from '../components/ui/SectionCard'
import { useWideScreen } from '../hooks/useWideScreen'
import { useEditorCatalog, useWorkTypes } from '@/stores/useSettings'
import type { WorkType } from '@shared/pricing/workTypes'
import { t } from '@/lib/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PipelineProvider } from '../context/PipelineContext'
import { PatientMouthTab } from '../components/Patients/PatientMouthTab'
import { PatientTabs } from '../components/Patients/PatientTabs'
import { RavikaartPanel, type HealthView } from '../components/Patients/RavikaartPanel'
import { PersonalPanel } from '../components/Patients/PersonalPanel'
import { ConsentPanel } from '../components/Patients/ConsentPanel'
import { VisitTeethPicker } from '../components/CalendarView/VisitTeethPicker'
import type { Profile } from '../lib/supabase'
import type { PatientConsent } from '../lib/patientConsents'
import { EMPTY_HEALTH, type PatientInput } from '../types/patient'
import { buildOrderRefs } from '../components/Patients/derive'
import type { Patient } from '../types/patient'
import { PREVIEW_JOBS, PREVIEW_PATIENT_FILES, PREVIEW_PATIENT_ID, PREVIEW_TOOTH_HISTORY, PREVIEW_VISITS } from './previewPatient'
import { PatientFilesPanel } from '../components/Patients/PatientFilesPanel'
import { FlowGraph, FlowList, type FlowItemInfo, type FlowLabels } from '../components/flow/FlowGraph'
import { buildFlow, mergeNodes, nodeStates, setNodeSkipped, type FlowNode, type FlowSteps } from '@shared/workflow/flow'

interface Preview {
  title: string
  kase: CaseState
  mode: 28 | 32
  mirror?: boolean
  /** Selected teeth. */
  selection?: number[]
  /** The item being edited: its index in the case. */
  editing?: number
  showWisdom?: boolean
  /** The chart's width in px (the square fallback below 300). */
  width?: number
  /** The ridge lines, tooth centres and number anchors drawn over the map. */
  debug?: boolean
  /** A case flow instead of the chart (docs/WORK-STEPS-PLAN.md §13). */
  flow?: { nodes: FlowNode[]; items: FlowItemInfo[]; progress?: boolean; phone?: boolean; edit?: boolean }
  /**
   * Add Job step 2 as laid out (CaseColumns): the rail, the real panel and
   * Case details around the chart, at the window's width (wide from 1280 px).
   * Not drawn: the chart's toolbar and legend, and the flow under it.
   */
  addJob?: {
    brush?: Brush
    /** Teeth clicked in this order, as a person would (toothSelection clickTooth). */
    clicks?: number[]
    /** Then this made of them (the panel's button). */
    make?: Restoration
    /** After the clicks, the tooth menu's "Select from here to…" from this tooth (waiting for its last, unless rangeTo). */
    rangeFrom?: number
    /** Then this tooth clicked: the range's last. */
    rangeTo?: number
    /** The tooth menu open on this tooth. */
    menu?: number
    /** Opened this many px above the window's bottom edge (2.4.2: it must flip up and fit). */
    menuFromBottom?: number
  }
  /** The patient card's Mouth & history tab (dev/previewPatient), with this tooth open; `day`: the time slider on that day. */
  patient?: { tooth?: number; day?: string }
  /** Details & visits' Files block (sql/183): the patient's own files and "+ N from jobs". */
  files?: true
  /** The patient card's health notes panel (sql/179): with patients.health, or without it. */
  health?: 'shown' | 'hidden'
  /** Details & visits, step 6b (sql/180-181): Personal, Consent (history open) and Health; `edit`: in Edit. */
  details?: { edit?: boolean }
  /** The visit form's teeth picker (sql/182), these teeth picked. */
  visitTeeth?: number[]
  /**
   * The case board with the patient's history (caseHistory, dev/previewCaseHistory):
   * Anna's crown on 13, implant on 26, missing 36, imported crown on 21.
   * `menu`: the tooth menu open on that tooth; `make`: then this asked for on
   * those teeth; `answer`: and the question answered; `off`: "Show history" off;
   * `edit`: Edit job of her crown on 13 (that job left out of the history).
   */
  history?: { menu?: number; make?: { teeth: number[]; r: Restoration }; answer?: 'replace' | 'add'; off?: boolean; edit?: boolean }
  /**
   * A shared framework (docs/PLAN-FRAMEWORK.md §5) on the real case board:
   * `ask` opens that question as a person would (Add bar with the bridge and
   * the crowns ticked; crown 24 picking Metal bar beside a bar; Edit bar;
   * crown 13 added next to the bar; the last item taken off); `editing` opens
   * the bar in the item editor.
   */
  framework?: { ask?: 'which' | 'same' | 'edit' | 'existing' | 'last'; editing?: boolean }
}

const spec = (restoration: Restoration, extra: Partial<CaseSpec> = {}): CaseSpec => ({ restoration, too: 'T', ...extra })
function build(steps: [number[], CaseSpec][], missing: number[] = []): CaseState {
  let c = missing.length ? markMissing(EMPTY_CASE, missing) : EMPTY_CASE
  for (const [teeth, s] of steps) c = applyRestoration(c, teeth, s, { row: chartTeeth(28, c).row }).state
  return c
}
const row28 = chartTeeth(28, EMPTY_CASE).row
/** Every tooth of the chart missing, or every other one in each arch (from the back: 17, 15, 13 …). */
const allMissing = (mode: 28 | 32) => markMissing(EMPTY_CASE, chartTeeth(mode, EMPTY_CASE).all)
const altMissing = (mode: 28 | 32) => {
  const c = chartTeeth(mode, EMPTY_CASE)
  return markMissing(EMPTY_CASE, [...c.upper, ...c.lower].filter((_, i) => i % 2 === 0))
}

// ─── The case flow ──────────────────────────────────────────────────────────
const FLOW_ORDER = ['disain', 'print', 'puhastus', 'kihtimine', 'freesimine', 'glasuur', 'valmis']
const FLOW_STAGES: Record<string, { label: string; icon: 'design' | 'printing' | 'cleaning' | 'layering' | 'milling' | 'glazing' | 'done'; hex: string }> = {
  disain: { label: 'Design', icon: 'design', hex: '#6366F1' }, print: { label: 'Printing', icon: 'printing', hex: '#0EA5E9' },
  puhastus: { label: 'Puhastamine', icon: 'cleaning', hex: '#14B8A6' }, kihtimine: { label: 'Layering', icon: 'layering', hex: '#D946EF' },
  freesimine: { label: 'Milling', icon: 'milling', hex: '#F97316' }, glasuur: { label: 'Glazing', icon: 'glazing', hex: '#EAB308' },
  valmis: { label: 'Done', icon: 'done', hex: '#22C55E' },
}
const FLOW_PEOPLE: Record<string, string> = { mari: 'Mari Tamm', jaan: 'Jaan Kask', tehnik: 'testkasutaja Tehnik', anna: 'Anna Lepp', luks: 'Dr. Meeme Luks' }
const flowLabels: FlowLabels = {
  stage: k => ({ label: FLOW_STAGES[k]?.label ?? k, icon: (FLOW_STAGES[k]?.icon ?? null) as never, hex: FLOW_STAGES[k]?.hex }),
  person: id => (FLOW_PEOPLE[id] ? { name: FLOW_PEOPLE[id], named: true } : null),
}
const VENEERS: FlowItemInfo = { id: 'V', color: ITEM_COLORS[0], label: 'Veneers 13–11' }
const CROWN: FlowItemInfo = { id: 'C', color: ITEM_COLORS[1], label: 'Crown 21' }
const steps = (pairs: [string, string][]) => pairs.map(([key, who]) => ({ key, people: [who] }))
const boardSteps: FlowSteps = {
  V: { type: 'Laminaat', steps: steps([['disain', 'mari'], ['print', 'tehnik'], ['puhastus', 'tehnik'], ['kihtimine', 'anna'], ['glasuur', 'tehnik'], ['valmis', 'luks']]) },
  C: { type: 'Kroon', steps: steps([['disain', 'jaan'], ['print', 'tehnik'], ['puhastus', 'tehnik'], ['freesimine', 'tehnik'], ['glasuur', 'tehnik'], ['valmis', 'luks']]) },
}
/** The board as drawn: printing, cleaning, glazing and the last step done together (split is the default). */
const sharedSteps = (() => {
  let st = boardSteps
  for (const key of ['print', 'puhastus', 'glasuur', 'valmis']) {
    const [a, b] = buildFlow(st, ['V', 'C'], FLOW_ORDER).filter(n => n.stageKey === key)
    st = mergeNodes(st, a, b)
  }
  return st
})()
const boardFlow = buildFlow(sharedSteps, ['V', 'C'], FLOW_ORDER)
const doneUpTo = (nodes: FlowNode[], n: number) => nodes.map((x, i) => (i < n ? { ...x, doneAt: '2026-11-30' } : x))

// ─── Add Job step 2 ─────────────────────────────────────────────────────────
const ZIRCONIA = DEFAULT_CATALOG.materials.find(m => m.category === 'zirconia')!
const ZIRCONIA_LABEL = `${ZIRCONIA.manufacturer} ${ZIRCONIA.product}`
/** The job from the test copy: a crown on 13 and an implant bridge 12–21, zirconia, A2. */
const TEST_JOB = build([
  [[13], spec('crown', { too: 'Kroon', materialId: ZIRCONIA.id, materjal: ZIRCONIA_LABEL, shade: { base: 'A2' } })],
  [[12, 11, 21], spec('implant_bridge', { too: 'Implantaadisild', materialId: ZIRCONIA.id, materjal: ZIRCONIA_LABEL, shade: { base: 'A2' } })],
])

// ─── A shared framework (bar) ───────────────────────────────────────────────
/** Implant bridge 15–13 and crowns 12, 11 (zirconia), crown 24, crown 36. */
const FW_ITEMS = build([
  [[15, 13], spec('implant_bridge', { too: 'Implantaadisild', materialId: ZIRCONIA.id, materjal: ZIRCONIA_LABEL, shade: { base: 'A2' } })],
  [[12, 11], spec('crown', { too: 'Kroon', materialId: ZIRCONIA.id, materjal: ZIRCONIA_LABEL, shade: { base: 'A2' } })],
  [[24], spec('crown', { too: 'Kroon', materialId: ZIRCONIA.id, materjal: ZIRCONIA_LABEL, shade: { base: 'A2' } })],
  [[36], spec('crown', { too: 'Kroon', materialId: ZIRCONIA.id, materjal: ZIRCONIA_LABEL, shade: { base: 'A2' } })],
])
/** The same with a titanium bar under the bridge and the crowns 12, 11. */
const FW_BAR = makeBar(FW_ITEMS, 'Titanium bar', FW_ITEMS.items.slice(0, 2).map(i => i.id), { materjal: 'Ti Grade 5', method: 'milled', masina: 'Ceramill Motion 2' }).state

export const PREVIEWS: Record<string, Preview> = {
  'framework-which-items': { title: 'Shared framework: Add bar with the implant bridge and the crowns ticked: "Which items are on this bar?" (crown 36 greyed: the other jaw), 15–11 · 5 units and its price', kase: FW_ITEMS, mode: 28, framework: { ask: 'which' } },
  'framework-same-bar': { title: 'Shared framework: crown 24 picks Metal bar while the case has a bar on its jaw: "Same bar as Implant bridge 15–13 (Titanium bar)?"', kase: FW_BAR, mode: 28, framework: { ask: 'same' } },
  'framework-edit-bar': { title: 'Shared framework: Edit bar (tick / untick, Remove bar)', kase: FW_BAR, mode: 28, framework: { ask: 'edit' } },
  'framework-existing': { title: 'Shared framework: a crown 16 added beside the bar 15–11: "Is this on the existing bar (15–11)?"', kase: FW_BAR, mode: 28, framework: { ask: 'existing' } },
  'framework-last-item': { title: 'Shared framework: the bar\'s last item taken off: "The bar is on no item now. Remove the bar too?"', kase: FW_BAR, mode: 28, framework: { ask: 'last' } },
  'framework-map-line': { title: 'Shared framework: the bar under 15–11 on the map (a line in its colour), the bar open in the editor, "Under …" and "On the bar 15–11" in Case details', kase: FW_BAR, mode: 28, framework: { editing: true } },
  'addjob-start': { title: 'Add Job, wide: nothing picked yet (the help on the left)', kase: EMPTY_CASE, mode: 28, addJob: {} },
  'addjob-teeth': { title: 'Add Job, wide: teeth picked, what to make of them on the left', kase: TEST_JOB, mode: 28, selection: [23, 24], addJob: {} },
  'addjob-item': { title: 'Add Job, wide: the crown open: what on the left, how on the right', kase: TEST_JOB, mode: 28, editing: 0, addJob: {} },
  'addjob-tooth': { title: 'Add Job, wide: tooth 11 of the implant bridge: its options and the kind on the left', kase: TEST_JOB, mode: 28, selection: [11], addJob: {} },
  'addjob-brush': { title: 'Add Job, wide: the bridge brush: its kinds on the left, material and shade on the right', kase: TEST_JOB, mode: 28, addJob: { brush: 'bridge' } },
  'addjob-clicked': { title: 'Add Job (2.4.1): 14 clicked, then 16: both selected, in the bar above the map', kase: EMPTY_CASE, mode: 28, addJob: { clicks: [14, 16] } },
  'addjob-bridge-made': { title: 'Add Job (2.4.1): 14 and 16 clicked, Bridge: 14–16 with 15 the pontic; the selection is empty again', kase: EMPTY_CASE, mode: 28, addJob: { clicks: [14, 16], make: 'bridge' } },
  'addjob-range': { title: 'Add Job (2.4.1): 36 clicked, then the menu: "Select from here to…" on 13, waiting for the last tooth', kase: EMPTY_CASE, mode: 28, addJob: { clicks: [36], rangeFrom: 13 } },
  'addjob-range-done': { title: 'Add Job (2.4.1): 36, then "Select from here to…" 13 and 23 clicked: 13–23 across the midline, 36 kept', kase: EMPTY_CASE, mode: 28, addJob: { clicks: [36], rangeFrom: 13, rangeTo: 23 } },
  'addjob-menu': { title: 'Add Job (2.4.1): the tooth menu on 16 with 14 selected: Add to selection, Select from here to…, Select whole arch', kase: EMPTY_CASE, mode: 28, addJob: { clicks: [14], menu: 16 } },
  'addjob-menu-bottom': { title: 'Add Job (2.4.2): the tooth menu opened 20 px above the bottom of the window: flipped up, all on screen, Missing first', kase: EMPTY_CASE, mode: 28, addJob: { menu: 36, menuFromBottom: 20 } },
  'addjob-menu-item-bottom': { title: 'Add Job (2.4.2): the long menu of a tooth in an item, near the bottom: fits, scrolls', kase: build([[[34, 35, 36], spec('crown')]]), mode: 28, addJob: { menu: 35, menuFromBottom: 20 } },
  'addjob-missing-ask': { title: 'Add Job (2.4.2): 15 is missing, Crown on it: implant crown or bridge pontic?', kase: build([], [15]), mode: 28, addJob: { clicks: [15], make: 'crown' } },
  'addjob-missing-made': { title: 'Add Job (2.4.2): the answer: a bridge 14–16 with 15 the pontic, 15 still missing ("Replaces missing 15")', kase: build([[[14, 15, 16], spec('bridge')]], [15]), mode: 28, editing: 0, addJob: {} },
  'addjob-material-other': { title: 'Add Job (2.4.2): a material typed under "Other…", and a typed method and scan body', kase: build([[[11, 21], spec('crown', { materjal: 'Zolid Gen-X', methodOther: 'Sintered' })], [[36], spec('implant_crown', { materjal: 'Zirkoon', implant: { manufacturer: 'Bredent', platform: '4.0', connectionOther: 'Conical hybrid', scanBody: 'Bredent SB' } })]]), mode: 28, editing: 0, addJob: {} },
  'addjob-full-hd': { title: 'Add Job, wide, 1920 px: the crown open', kase: TEST_JOB, mode: 28, editing: 0, addJob: {} },
  'addjob-narrow': { title: 'Add Job, narrow (below 1280 px): one column, as before', kase: TEST_JOB, mode: 28, editing: 0, addJob: {} },
  'case-history': { title: 'Add Job with Anna picked: her crown on 13, implant on 26, imported crown on 21 faded under the case; 36 marked missing (recorded)', kase: EMPTY_CASE, mode: 28, history: {} },
  'case-history-menu': { title: 'Add Job with Anna: the tooth menu on 13, its history first ("Crown · e.max · 14 Oct 2026 · TF-26-0003", opens the job)', kase: EMPTY_CASE, mode: 28, history: { menu: 13 } },
  'case-replace': { title: 'Add Job with Anna: Crown on 13 asks "Replace the existing crown?" (what is recorded there, Yes / No / Cancel)', kase: EMPTY_CASE, mode: 28, history: { make: { teeth: [13], r: 'crown' } } },
  'case-implant': { title: 'Add Job with Anna: Crown on 26, "Yes, it replaces it": an implant crown with Straumann BLX RC (Ti base) as TF-25-0010 recorded, the note under the map, "Replaces implant crown from TF-25-0010"', kase: EMPTY_CASE, mode: 28, history: { make: { teeth: [26], r: 'crown' }, answer: 'replace' } },
  'case-history-off': { title: 'Add Job with Anna: "Show history" off (the case alone, the toggle stays)', kase: EMPTY_CASE, mode: 28, history: { off: true } },
  'case-edit-history': { title: 'Edit job of the crown on 13: the job\'s own crown in colour, the rest of Anna\'s history faded (the job itself left out)', kase: EMPTY_CASE, mode: 28, history: { edit: true } },
  'patient-mouth': { title: 'Patient card, Mouth & history: the mouth today from every job, no tooth picked', kase: EMPTY_CASE, mode: 28, patient: {} },
  'patient-health': { title: 'Patient card, Details & visits: the health notes with patients.health, last checked, Mark checked', kase: EMPTY_CASE, mode: 28, health: 'shown' },
  'patient-health-hidden': { title: 'Patient card, Details & visits: patients.read without patients.health (no note reaches the app)', kase: EMPTY_CASE, mode: 28, health: 'hidden' },
  'patient-tooth': { title: 'Patient card, Mouth & history: tooth 21 (the 2019 crown, the bridge in production), its visits (step 6b), its files and New job', kase: EMPTY_CASE, mode: 28, patient: { tooth: 21 } },
  'patient-tooth-history': { title: 'Patient card, Mouth & history (step 6c): tooth 21, one timeline of jobs, visits and history entries (imported, corrected, struck), its files, + Note on 21', kase: EMPTY_CASE, mode: 28, patient: { tooth: 21 } },
  'patient-time': { title: 'Patient card, Mouth & history (step 6c): the time slider on 20 Jun 2019 (the 2019 crown on 21 finished, the imported crown on 46), tooth 21 then', kase: EMPTY_CASE, mode: 28, patient: { tooth: 21, day: '2019-06-20' } },
  'patient-files': { title: 'Patient card, Details & visits (step 6c): the own files of the patient (OPG, X-ray of 21-22, signed consent), adding one, + N from jobs', kase: EMPTY_CASE, mode: 28, files: true },
  'patient-details': { title: 'Patient card, Details & visits (step 6b): Personal (sex, language, preferred doctor), consents with their history, health with anticoagulants and smoker', kase: EMPTY_CASE, mode: 28, details: {} },
  'patient-details-edit': { title: 'Patient card, Details & visits (step 6b) in Edit: sex, language, preferred doctor, anticoagulants, smoker; recording a consent', kase: EMPTY_CASE, mode: 28, details: { edit: true } },
  'visit-teeth': { title: 'Visit form (step 6b): the optional teeth picker, 21 and 22 picked', kase: EMPTY_CASE, mode: 28, visitTeeth: [21, 22] },
  'flow-split': { title: 'Case flow, Add Job, as built: every item its own lane; same step, same doer: "Do together"', kase: EMPTY_CASE, mode: 28, flow: { nodes: buildFlow(boardSteps, ['V', 'C'], FLOW_ORDER), items: [VENEERS, CROWN], edit: true } },
  'flow-plan': { title: 'Case flow, Add Job: put together by hand (two designs, a branch, merged at glazing), one skipped', kase: EMPTY_CASE, mode: 28,
    flow: { nodes: (() => { const n = buildFlow(sharedSteps, ['V', 'C'], FLOW_ORDER); return buildFlow(setNodeSkipped(sharedSteps, n.find(x => x.stageKey === 'freesimine')!, true), ['V', 'C'], FLOW_ORDER) })(), items: [VENEERS, CROWN], edit: true } },
  'flow-progress': { title: 'Case flow, job page: 3 of 8 done, cleaning now', kase: EMPTY_CASE, mode: 28, flow: { nodes: doneUpTo(boardFlow, 3), items: [VENEERS, CROWN], progress: true } },
  'flow-parallel': { title: 'Case flow, job page: layering and milling at once', kase: EMPTY_CASE, mode: 28, flow: { nodes: doneUpTo(boardFlow, 4), items: [VENEERS, CROWN], progress: true } },
  'flow-shared': {
    title: 'Case flow: one designer for both, glazing skipped',
    kase: EMPTY_CASE, mode: 28,
    flow: { nodes: buildFlow({ V: { ...boardSteps.V, steps: boardSteps.V.steps.map(x => (x.key === 'disain' ? { ...x, people: ['jaan'] } : x.key === 'glasuur' ? { ...x, skipped: true } : x)) }, C: { ...boardSteps.C, steps: boardSteps.C.steps.map(x => (x.key === 'glasuur' ? { ...x, skipped: true } : x)) } }, ['V', 'C'], FLOW_ORDER), items: [VENEERS, CROWN] },
  },
  'flow-fit': { title: 'Case flow in a narrow card (900 px): scaled to fit, no sideways scroll', kase: EMPTY_CASE, mode: 28, width: 900, flow: { nodes: doneUpTo(boardFlow, 4), items: [VENEERS, CROWN], progress: true } },
  'flow-phone': { title: 'Case flow on the phone: a list, branches side by side', kase: EMPTY_CASE, mode: 28, width: 360, flow: { nodes: doneUpTo(boardFlow, 4), items: [VENEERS, CROWN], progress: true, phone: true } },

  'empty-28': { title: 'Empty, 28 teeth', kase: EMPTY_CASE, mode: 28 },
  'empty-32': { title: 'Empty, 32 teeth', kase: EMPTY_CASE, mode: 32 },
  'crowns': {
    title: 'Single crowns, one being edited, teeth selected',
    kase: build([[[11, 21], spec('crown')], [[36], spec('crown')], [[46], spec('veneer')]]),
    mode: 28, editing: 0, selection: [12, 13],
  },
  'bridge-implant-missing': {
    title: 'Bridge 24–26 with pontic 25, implant crown 36 (screw-retained), missing 46',
    kase: build([[[24, 25, 26], spec('bridge')], [[36], spec('implant_crown', { implant: { connection: 'screw_crown' } })], [[14, 15, 16], spec('implant_bridge')]], [25, 46]),
    mode: 28, editing: 0,
  },
  'upper-denture': { title: 'Full denture, upper', kase: build([[[11], spec('denture_full')]]), mode: 28, editing: 0 },
  'lower-denture': { title: 'Full denture, lower', kase: build([[[41], spec('denture_full')]]), mode: 28, editing: 0 },
  'both-dentures': { title: 'Full dentures, upper and lower', kase: build([[[11], spec('denture_full')], [[41], spec('denture_full')]]), mode: 28, editing: 1 },
  'guard': { title: 'Night guard (upper) over crowns 11, 21', kase: build([[[11, 21], spec('crown')], [[16], spec('night_guard')]]), mode: 28 },
  'all-on-4': {
    title: 'All-on-4, upper',
    kase: (() => { let c = EMPTY_CASE; for (const st of quickJobSteps('all_on_4', ['upper'], [], [], row28)) c = applyRestoration(c, st.teeth, { ...st.spec, too: 'T' }).state; return c })(),
    mode: 28, editing: 0,
  },
  'wisdom-32': { title: '32 teeth: crowns on 18 and 38', kase: build([[[18], spec('crown')], [[38], spec('crown')]]), mode: 32 },
  'wisdom-in-28': { title: '28-tooth chart, a job with 48: shows all 32', kase: build([[[48], spec('crown')]]), mode: 28 },
  'selection': { title: 'Many teeth selected (badges)', kase: build([[[13], spec('crown')]]), mode: 28, selection: [11, 21, 22, 15, 16, 36, 37, 41, 31] },
  'dentist-view': {
    title: 'Dentist view (mirrored): bridge, implant, missing',
    kase: build([[[24, 25, 26], spec('bridge')], [[36], spec('implant_crown', { implant: { connection: 'screw_crown' } })]], [25, 46]),
    mode: 28, mirror: true, editing: 0,
  },
  'debug-28': { title: 'Debug, 28 teeth: ridge line (red), tooth centres (blue), number anchors (green)', kase: EMPTY_CASE, mode: 28, debug: true },
  'debug-32': { title: 'Debug, 32 teeth: ridge line (red), tooth centres (blue), number anchors (green)', kase: EMPTY_CASE, mode: 32, debug: true },
  'debug-alternate-28': { title: 'Debug, 28 teeth, every other tooth missing', kase: altMissing(28), mode: 28, debug: true },
  'debug-alternate-32': { title: 'Debug, 32 teeth, every other tooth missing', kase: altMissing(32), mode: 32, debug: true },
  'missing-all-28': { title: 'Every tooth missing, 28 teeth', kase: allMissing(28), mode: 28 },
  'missing-all-32': { title: 'Every tooth missing, 32 teeth', kase: allMissing(32), mode: 32 },
  'missing-alternate-28': { title: 'Every other tooth missing, 28 teeth', kase: altMissing(28), mode: 28 },
  'missing-alternate-32': { title: 'Every other tooth missing, 32 teeth', kase: altMissing(32), mode: 32 },
  'square-fallback': { title: 'Narrow container: the square chart', kase: build([[[11, 21], spec('crown')]]), mode: 28, width: 280 },
}

function Page() {
  const q = new URLSearchParams(location.search)
  const theme = q.get('theme') === 'contrast' ? 'contrast' : 'hele'
  document.documentElement.dataset.theme = theme
  const name = q.get('state') ?? ''
  const p = PREVIEWS[name]
  const debug = !!p?.debug || q.get('debug') === '1'
  const onPage = q.get('onPage') === '1'
  const colors = useMemo(() => new Map((p?.kase.items ?? []).map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [p])
  if (!p) {
    return (
      <main className="theme-page min-h-screen bg-bg p-6">
        <div className="card p-5">
          <h1 className="text-xl font-bold text-ink">Chart preview</h1>
          <ul className="mt-3 space-y-1">
            {Object.entries(PREVIEWS).map(([k, v]) => (
              <li key={k} className="text-ink">
                {v.title}: <a className="text-accent underline" href={`?state=${k}&theme=hele`}>Light</a>{' · '}
                <a className="text-accent underline" href={`?state=${k}&theme=contrast`}>Contrast</a>
              </li>
            ))}
          </ul>
        </div>
      </main>
    )
  }
  if (p.files) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page min-h-screen space-y-4 px-6 py-5">
          <p className="text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <FilesPreview />
        </div>
      </main>
    )
  }
  if (p.details) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page min-h-screen space-y-4 px-6 py-5">
          <p className="text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <DetailsPreview edit={!!p.details.edit} />
        </div>
      </main>
    )
  }
  if (p.visitTeeth) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page min-h-screen space-y-4 px-6 py-5">
          <p className="text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <div className="card w-[440px] p-5"><VisitTeethPreview teeth={p.visitTeeth} /></div>
        </div>
      </main>
    )
  }
  if (p.health) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page min-h-screen space-y-4 px-6 py-5">
          <p className="text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <div className="max-w-md"><HealthPreview shown={p.health === 'shown'} /></div>
        </div>
      </main>
    )
  }
  if (p.patient) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page min-h-screen space-y-4 px-6 py-5">
          <p className="text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <PatientPreview tooth={p.patient.tooth} day={p.patient.day} />
        </div>
      </main>
    )
  }
  if (p.framework) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page wizard-page min-h-screen px-8 py-4">
          <p className="mb-2 text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <FrameworkPreview p={p} />
        </div>
      </main>
    )
  }
  if (p.history) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        <div className="theme-page wizard-page min-h-screen px-8 py-4">
          <p className="mb-2 text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <HistoryPreview p={p} />
        </div>
      </main>
    )
  }
  if (p.addJob) {
    return (
      <main className="theme-page min-h-screen bg-bg">
        {/* As in the wizard (WizardShell): its scroll area is a page, navy in Contrast. */}
        <div className="theme-page wizard-page min-h-screen px-8 py-4">
          <p className="mb-2 text-sm font-semibold text-page-muted">{p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}</p>
          <AddJobPreview p={p} />
        </div>
      </main>
    )
  }
  return (
    <main className="theme-page min-h-screen bg-bg p-4">
      {/* The title is on the page; the picture in a card unless onPage. */}
      <p className="mx-auto mb-2 text-sm font-semibold text-page-ink" style={{ width: p.width ? p.width + 34 : p.flow ? 1420 : 820 }}>
        {p.title} · {theme === 'contrast' ? 'Contrast' : 'Light'}{debug ? ' · debug' : ''}
      </p>
      <div className={`${onPage ? '' : 'card '}mx-auto p-4`} style={{ width: p.width ? p.width + 34 : p.flow ? 1420 : 820 }}>
        {p.flow ? (p.flow.phone
          ? <FlowList nodes={p.flow.nodes} items={p.flow.items} labels={flowLabels} states={p.flow.progress ? nodeStates(p.flow.nodes) : undefined} onDone={() => {}} canDone={() => true} />
          : <FlowGraph nodes={p.flow.nodes} items={p.flow.items} labels={flowLabels} states={p.flow.progress ? nodeStates(p.flow.nodes) : undefined}
              onDone={() => {}} canDone={n => n.people.includes('tehnik')} onNode={p.flow.progress ? undefined : () => {}}
              onMerge={p.flow.edit ? () => {} : undefined} onSplit={p.flow.edit ? () => {} : undefined} />) : <CaseChart kase={p.kase} colors={colors} selection={p.selection ?? []} anchor={null}
          activeId={p.editing != null ? p.kase.items[p.editing]?.id ?? null : null} mirror={!!p.mirror}
          chart={chartTeeth(p.mode, p.kase, p.showWisdom)} onTooth={() => {}} onSweep={() => {}} onMenu={() => {}} debug={debug} />}
      </div>
    </main>
  )
}

/** The health notes panel (sql/179) on a made-up patient: as a doctor sees it, and as patients.read alone does. */
function HealthPreview({ shown }: { shown: boolean }) {
  const patient = { id: PREVIEW_PATIENT_ID, nimi: 'Anna Sample', markmed: 'Prefers morning visits.' } as Patient
  const notes = { ...EMPTY_HEALTH, ravikaart: 'Sensitive on 14. Crown 21 fitted 2026-11.', allergiad: 'Latex', eelistused: 'No metal', varvi_eelistus: 'A2, A3', lougad: 'Class I' }
  const health: HealthView = shown
    ? { see: true, edit: true, check: true, recordsCheck: true, notes, checkedAt: '2026-11-30T09:00:00Z', checkedByName: 'Dr. Meeme Luks' }
    : { see: false, edit: false, check: false, recordsCheck: false, notes: null, checkedAt: null, checkedByName: null }
  return <RavikaartPanel patient={patient} editing={false} form={{ markmed: patient.markmed } as PatientInput} onField={() => {}}
    health={health} healthForm={notes} onHealthField={() => {}} onMarkChecked={() => {}} />
}

/** Details & visits, step 6b: Personal, Consent and Health on a made-up patient (no database). */
function DetailsPreview({ edit }: { edit: boolean }) {
  const patient = {
    id: PREVIEW_PATIENT_ID, nimi: 'Anna Sample', synniaeg: '1984-04-12', telefon: '+371 2000 0000', email: 'anna@example.com',
    sex: 'female', language: 'lv', preferred_doctor_id: 'd1', turundusnousolek: 'jah', nousoleku_aeg: '2026-10-14T10:00:00Z', markmed: 'Prefers morning visits.',
  } as Patient
  const profiles = [
    { id: 'd1', full_name: 'Dr. Meeme Luks', role: 'worker', org_role: 'doctor' },
    { id: 'd2', full_name: 'Dr. Liis Kask', role: 'worker', org_role: 'doctor' },
    { id: 'o1', full_name: 'Kevin Owner', role: 'owner', org_role: 'owner' },
  ] as Profile[]
  const history: PatientConsent[] = [
    { id: 'c3', patient_id: PREVIEW_PATIENT_ID, kind: 'sms_reminders', state: 'withdrawn', signed_on: '2026-11-15', method: 'verbal', recorded_at: '2026-11-15T10:12:00Z', recorded_by: 'f1', recorded_by_name: 'Front Desk' },
    { id: 'c2', patient_id: PREVIEW_PATIENT_ID, kind: 'sms_reminders', state: 'given', signed_on: '2026-10-01', method: 'paper', recorded_at: '2026-10-01T09:05:00Z', recorded_by: 'f1', recorded_by_name: 'Front Desk' },
    { id: 'c1', patient_id: PREVIEW_PATIENT_ID, kind: 'data_processing', state: 'given', signed_on: '2026-10-01', method: 'paper', recorded_at: '2026-10-01T09:04:00Z', recorded_by: 'f1', recorded_by_name: 'Front Desk' },
  ]
  const notes = { ...EMPTY_HEALTH, ravikaart: 'Sensitive on 14.', allergiad: 'Latex', anticoagulants: 'yes', anticoagulants_note: 'Warfarin 5 mg', smoker: 'former' }
  const health: HealthView = { see: true, edit: true, check: true, recordsCheck: true, extras: true, notes, checkedAt: '2026-11-30T09:00:00Z', checkedByName: 'Dr. Meeme Luks' }
  const form = { ...patient } as unknown as PatientInput
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
      <div className="space-y-4">
        <PersonalPanel patient={patient} editing={edit} form={form} onField={() => {}} profiles={profiles} />
        <ConsentPanel patient={patient} supported history={history} canRecord onRecord={async () => {}}
          initialShowHistory={!edit} initialRecord={edit ? 'recording' : undefined} />
      </div>
      <RavikaartPanel patient={patient} editing={edit} form={form} onField={() => {}} health={health} healthForm={notes} onHealthField={() => {}} onMarkChecked={() => {}} />
    </div>
  )
}

/** Details & visits' Files block (sql/183): the patient's own files beside "+ N from jobs". */
function FilesPreview() {
  const [client] = useState(() => new QueryClient())
  const refs = useMemo(() => buildOrderRefs({ id: PREVIEW_PATIENT_ID, nimi: 'Anna Sample' } as Patient, PREVIEW_JOBS), [])
  return (
    <QueryClientProvider client={client}>
      <div className="max-w-md">
        <PatientFilesPanel patientId={PREVIEW_PATIENT_ID} jobs={PREVIEW_JOBS} orderRefs={refs} onJobClick={() => {}}
          own={{ supported: true, files: PREVIEW_PATIENT_FILES }} canAdd onDelete={async () => {}} />
      </div>
    </QueryClientProvider>
  )
}

/** The visit form's teeth picker, open. */
function VisitTeethPreview({ teeth }: { teeth: number[] }) {
  const [picked, setPicked] = useState(teeth)
  return <VisitTeethPicker teeth={picked} onChange={setPicked} initialOpen />
}

/** The patient card's tabs and its Mouth & history tab, on made-up jobs (dev/previewPatient). */
function PatientPreview({ tooth, day }: { tooth?: number; day?: string }) {
  const [client] = useState(() => new QueryClient())
  const patient = { id: PREVIEW_PATIENT_ID, nimi: 'Anna Sample' } as Patient
  const refs = useMemo(() => buildOrderRefs(patient, PREVIEW_JOBS), [])
  return (
    <QueryClientProvider client={client}>
      <PipelineProvider>
        <PatientTabs tab="mouth" onTab={() => {}} />
        <PatientMouthTab patient={patient} patientJobs={PREVIEW_JOBS} orderRefs={refs} onJobClick={() => {}} onNewJob={() => {}} onError={() => {}} initialTooth={tooth}
          visits={PREVIEW_VISITS} onVisitClick={() => {}} onNewVisit={() => {}}
          toothHistory={PREVIEW_TOOTH_HISTORY} onAddToothEntry={async () => {}} patientFiles={PREVIEW_PATIENT_FILES} onOpenPatientFile={() => {}}
          initialDay={day} today="2026-12-02" />
      </PipelineProvider>
    </QueryClientProvider>
  )
}

/** The real case board (Add Job's step 2 and Edit job) with Anna's history, as StepCase / JobCaseEditor give it. */
function HistoryPreview({ p }: { p: Preview }) {
  const h = p.history!
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const editing = h.edit ? HISTORY_JOBS.find(j => j.id === 'j-crown13')! : null
  const history = useMemo(() => buildCaseHistory({
    patientId: HISTORY_PATIENT_ID, jobs: HISTORY_JOBS.filter(j => j.patient_id === HISTORY_PATIENT_ID && j.id !== editing?.id), types,
    marks: new Map(), doneStageKey: 'valmis', chains: toothChains(HISTORY_TOOTH_ROWS),
  }), [types, editing])
  const [state, setState] = useState<NewJobState>(() => {
    // As StepCase leaves it: the recorded missing teeth marked once (Edit job: the job's own case).
    const kase = editing ? caseOfJob(editing, types) : { items: [], missing: missingToMark(EMPTY_CASE, history.facts) }
    return {
      ...createEmptyNewJobState({ date: '2026-12-03' }), case: kase, ...wizardFieldsFromCase(kase),
      patient: { name: 'Anna Sample', patientId: HISTORY_PATIENT_ID },
      ...(editing ? {} : { historySeed: { patientId: HISTORY_PATIENT_ID, missing: kase.missing } }),
    }
  })
  const patch = useCallback((x: Partial<NewJobState>) => setState(s => ({ ...s, ...x })), [])
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart: p.mode, recorded: history.facts })
  useLayoutEffect(() => { if (h.make) editor.applyTo(h.make.teeth, h.make.r) }, [])
  const answered = useRef(false)
  useLayoutEffect(() => {
    if (h.answer && editor.replaceAsk && !answered.current) { answered.current = true; editor.answerReplace(h.answer) }
  })
  // The tooth menu: opened as a right-click would, and again after the headless browser's resize (which closes it).
  useLayoutEffect(() => {
    if (h.menu == null) return
    const open = () => {
      const el = document.querySelector(`[data-case-fdi="${h.menu}"]`)
      const r = el?.getBoundingClientRect()
      if (el && r) el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.bottom }))
    }
    open()
    const again = () => setTimeout(open, 0)
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])
  return (
    <CaseBoard editor={editor} catalog={catalog} types={types} jobFinish={{ value: { dieShade: null, glaze: null, texture: null }, onChange: () => {} }}
      history={history} onOpenJob={editing ? undefined : () => {}} initialShowHistory={!h.off} />
  )
}

/** The real case board (Add Job's step 2 and Edit job) with a shared framework, a question open as a person would open it. */
function FrameworkPreview({ p }: { p: Preview }) {
  const f = p.framework!
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const book = useMemo(() => ({ workTypes: types as WorkType[], materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, options: [] }), [types])
  const [state, setState] = useState<NewJobState>(() => ({ ...createEmptyNewJobState({ date: '2026-12-03' }), case: p.kase, ...wizardFieldsFromCase(p.kase) }))
  const patch = useCallback((x: Partial<NewJobState>) => setState(s => ({ ...s, ...x })), [])
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart: p.mode })
  const bar = p.kase.items.find(i => i.framework)
  useLayoutEffect(() => {
    const on = (tooth: number) => p.kase.items.find(i => !i.framework && i.hambad.split(',').includes(String(tooth)))!.id
    if (f.ask === 'which') editor.addBar([on(15), on(12)])
    if (f.ask === 'same') editor.setOptions(on(24), { framework: ['metal-bar'] })
    if (f.ask === 'edit' && bar) editor.editBar(bar.id)
    if (f.ask === 'existing') editor.applyTo([16], 'crown')
    if (f.ask === 'last' && bar) editor.commit(setBarItems(p.kase, bar.id, []))
    if (f.editing && bar) editor.setActiveId(bar.id)
  }, [])
  return <CaseBoard editor={editor} catalog={catalog} types={types} book={book} jobFinish={{ value: { dieShade: null, glaze: null, texture: null }, onChange: () => {} }} initialShowHistory={false} />
}

/** Add Job step 2 with the real editor, panel and Case details (no database: dev/previewSettings). */
function AddJobPreview({ p }: { p: Preview }) {
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const [state, setState] = useState<NewJobState>(() => ({ ...createEmptyNewJobState({ date: '2026-12-01' }), case: p.kase, ...wizardFieldsFromCase(p.kase) }))
  const patch = useCallback((x: Partial<NewJobState>) => setState(s => ({ ...s, ...x })), [])
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart: p.mode })
  const wide = useWideScreen()
  // The state's selection, open item and brush, before the first paint.
  useLayoutEffect(() => {
    if (p.addJob?.brush) editor.setBrush(p.addJob.brush)
    if (p.selection) editor.setSelection(p.selection)
    if (p.editing != null) editor.setActiveId(p.kase.items[p.editing]?.id ?? null)
    const a = p.addJob
    if (a?.clicks) {
      // As a person would: clicked one by one, by the same rules the chart uses (toothSelection).
      let sel = a.clicks.reduce((s, tooth) => clickTooth(s, tooth), NO_SELECTION)
      if (a.rangeFrom != null) sel = startRange(sel, a.rangeFrom)
      if (a.rangeTo != null) sel = clickTooth(sel, a.rangeTo)
      if (a.make) editor.applyTo(sel.selection, a.make)
      else editor.takeSelection(sel)
    }
  }, [])
  // The tooth menu: a right-click opens it, as on step 2 (a state may open it on a tooth to start with).
  const [menu, setMenu] = useState<{ tooth: number; x: number; y: number } | null>(null)
  // A state's menu stays open for the shot: the headless browser resizes the
  // window after load, and the menu closes on a resize; it opens again there.
  const pinned = p.addJob?.menu != null
  useLayoutEffect(() => {
    if (p.addJob?.menu == null) return
    const tooth = p.addJob.menu
    const open = () => {
      const r = document.querySelector(`[data-case-fdi="${tooth}"]`)?.getBoundingClientRect()
      if (r) setMenu({ tooth, x: r.left + r.width / 2, y: p.addJob?.menuFromBottom != null ? window.innerHeight - p.addJob.menuFromBottom : r.bottom })
    }
    open()
    const again = () => setTimeout(open, 0)
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])
  const kase = editor.kase
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase.items])
  const colorOf = (id: string) => colors.get(id) ?? '#64748b'
  const jobFinish = { value: { dieShade: state.dieShade, glaze: state.glaze, texture: state.texture }, onChange: patch }
  const panel = (part?: 'what' | 'how') => <CasePanel editor={editor} catalog={catalog} types={types} colorOf={colorOf} jobFinish={jobFinish} part={part} />
  return (
    <CaseColumns
      wide={wide}
      rail={vertical => <CaseRail brush={editor.brush} onBrush={editor.setBrush} vertical={vertical} footer={<QuickJobsButton editor={editor} vertical={vertical} />} />}
      what={panel('what')}
      how={panel('how')}
      panel={panel()}
      details={
        <SectionCard title={t('caseDetails.title')} subtitle={t('caseDetails.sub')}>
          <CaseDetails items={kase.items} missing={kase.missing} colorOf={colorOf} catalog={catalog} activeId={editor.activeId}
            onEdit={id => editor.setActiveId(id)} onRemove={() => {}} onCopyFrom={() => {}} />
        </SectionCard>
      }
      chart={<>
        <SelectionBar selection={editor.selection} rangeFrom={editor.rangeFrom} onClear={editor.clearSelection} onCancelRange={editor.cancelRange} />
        <CaseChart kase={kase} colors={colors} selection={editor.selection} anchor={editor.rangeFrom ?? editor.anchor} activeId={editor.activeId} mirror={false}
          chart={editor.chart} onTooth={editor.paintTooth} onSweep={editor.paintSweep} onMenu={(tooth, x, y) => setMenu({ tooth, x, y })} />
        <p className="min-h-[1.5rem] text-base text-page-muted">{t('caseEditor.selectHint')}</p>
        <MissingToothDialog ask={editor.missingAsk} onAnswer={editor.answerMissing} />
        {menu && (
          <ToothMenu key={`${menu.x},${menu.y}`} kase={kase} tooth={menu.tooth} x={menu.x} y={menu.y} onClose={() => { if (!pinned) setMenu(null) }}
            teeth={editor.selection.includes(menu.tooth) ? editor.selection : [menu.tooth]} selected={editor.selection.includes(menu.tooth)}
            actions={{
              make: (teeth, r) => editor.applyTo(teeth, r), missing: teeth => { editor.commit(markMissing(kase, teeth)); editor.clearSelection() }, togglePontic: () => {}, toggleImplant: () => {}, sameAs: () => {},
              edit: id => editor.setActiveId(id), removeItem: () => {}, clear: () => {},
              select: { add: editor.addToSelection, from: editor.selectFrom, arch: editor.selectArch },
            }} />
        )}
      </>}
    />
  )
}

const root = document.getElementById('root')
// Rendered at once, while the page loads: its pictures then hold the load event,
// and a headless browser's screenshot waits for every tooth.
if (root) { const r = createRoot(root); flushSync(() => r.render(<StrictMode><Page /></StrictMode>)) }
