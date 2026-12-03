/**
 * The patient's history in the case editor (Kevin 2026-12-03): Anna (by id)
 * has a crown on 13, an implant on 26 and 36 missing. Add Job draws all three
 * faded under the case, each tooth's menu lists its history, "Show history"
 * hides the layer, and nothing of another patient, or of a job that only
 * names her, ever shows. Server-side renders and the pure rules; the editor
 * driven click by click is caseHistoryEditor.test.ts.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EMPTY_CASE, applyRestoration, normaliseCatalog, type CaseState } from '@shared/case'
import { createEmptyNewJobState, wizardFieldsFromCase, type NewJobState } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { t } from '@/lib/i18n'
import { en } from '@shared/i18n/en'
import { toothChains } from '@/lib/toothHistory'
import { HISTORY_JOBS, HISTORY_PATIENT_ID, HISTORY_TOOTH_ROWS, OTHER_PATIENT_ID } from '@/dev/previewCaseHistory'
import type { CaseHistory } from './caseHistory'

const TYPES = [
  { nimi: 'Kroon', hex: '#111', hind: 300 }, { nimi: 'Sild', hex: '#222', liik: 'bridge', hind: 250 },
  { nimi: 'Implantaadikroon', hex: '#333', hind: 900 },
] as WorkType[]
const catalog = normaliseCatalog(undefined)

vi.mock('@/stores/useSettings', () => ({
  useWorkTypes: () => ({ types: TYPES }),
  useCaseCatalog: () => catalog,
  useEditorCatalog: () => catalog,
  useToothChart: () => 28,
  useSettings: () => ({ settings: { masinad: [], tooValikud: [] } }),
}))
vi.mock('@/stores/useUiPrefs', () => ({ useOdontogramView: () => 'flat', setOdontogramView: () => {} }))
vi.mock('@/hooks/useWideScreen', () => ({ useWideScreen: () => false }))
vi.mock('@/components/JobDetail/MultiOdontogramPicker', () => ({ useOdontogramMirrorToggle: () => [false, () => {}] }))
vi.mock('@/components/teeth/ToothPicker', () => ({ ToothPicker: () => null }))
vi.mock('@/components/teeth/odontogram3dCore', () => ({ webglAvailable: () => false }))
vi.mock('../material/WizardDieShadePicker', () => ({ WizardDieShadePicker: () => null }))
vi.mock('./usePlanSteps', () => ({ usePlanSteps: () => [] }))
vi.mock('./useWizardPriceBook', () => ({ useWizardPriceBook: () => undefined }))
vi.mock('./useCaseFlow', async importOriginal => ({
  ...(await importOriginal<typeof import('./useCaseFlow')>()),
  useCaseFlow: () => ({ nodes: [], steps: {}, setSteps: () => {}, ready: false, defaultPeople: () => [] }),
}))
vi.mock('@/context/PipelineContext', () => ({ usePipeline: () => ({ stages: [], stageMap: {}, doneStageKey: 'valmis' }) }))
vi.mock('@/components/flow/useFlowLabels', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/flow/useFlowLabels')>()),
  useFlowLabels: () => ({ labels: { stage: () => ({ label: '', icon: null }), person: () => null }, people: [], stageKeys: [] }),
}))
// The history StepCase reads (useCaseHistory), set per test: as the hook builds it, for the patient on the state.
const reads = vi.hoisted(() => ({ history: null as CaseHistory | null, asked: [] as (string | null)[] }))
vi.mock('./useCaseHistory', () => ({
  useCaseHistory: (id: string | null) => { reads.asked.push(id); return reads.history && reads.history.patientId === id ? reads.history : null },
}))

const { buildCaseHistory, replaceTargets, implantTeeth, withRecorded, missingToMark, forgetOtherPatient, stripReplaces } = await import('./caseHistory')
const { StepCase } = await import('../steps/StepCase')
const { CaseBoard, recordedNoteText } = await import('./CaseBoard')
const { useCaseEditor } = await import('./useCaseEditor')
const { ToothMenu } = await import('./ToothMenu')
const { ReplaceDialog } = await import('./ReplaceDialog')
const { CaseDetails } = await import('./CaseDetails')
const { menuLines, historyDay } = await import('./historyLines')
const OCT14 = historyDay('2026-10-14')

/** Anna's history as useCaseHistory builds it: her jobs by id, her history entries. */
const anna = (jobs = HISTORY_JOBS) => buildCaseHistory({
  patientId: HISTORY_PATIENT_ID, jobs: jobs.filter(j => j.patient_id === HISTORY_PATIENT_ID), types: TYPES, marks: new Map(),
  doneStageKey: 'valmis', chains: toothChains(HISTORY_TOOTH_ROWS),
})

const stateFor = (patientId: string | null, c: CaseState = EMPTY_CASE): NewJobState => ({
  ...createEmptyNewJobState({ date: '2026-12-03' }), case: c, ...wizardFieldsFromCase(c),
  patient: { name: 'Anna Sample', patientId },
})
const stepProps = (state: NewJobState) => ({ state, patch: () => {}, rules: {} as never, errors: [], showErrors: false, goToStep: () => {} })
/** A tooth button's label on the mouth map. */
const labelOf = (html: string, tooth: number) => html.match(new RegExp(`data-case-fdi="${tooth}"[^>]*aria-label="([^"]*)"`))?.[1] ?? ''

describe('the history (buildCaseHistory)', () => {
  it('Anna: the crown on 13, the implant on 26 and 36 missing; her imported crown on 21; nothing of anyone else', () => {
    const h = anna()
    const owner = (tooth: number) => h.layer.kase.items.find(i => i.hambad.split(',').map(Number).includes(tooth))
    expect(owner(13)?.restoration).toBe('crown')
    expect(owner(26)?.restoration).toBe('implant_crown')
    expect(h.layer.kase.missing).toEqual([36])
    // The imported crown (sql/184, its material as the item's words), not the name-only job's gold crown; never the other patient's 11.
    expect(owner(21)?.too).toBe('Metal-ceramic')
    expect(owner(11)).toBeUndefined()
    expect(JSON.stringify([...h.lines.values()].flat().map(l => (l.source === 'job' ? l.entry.job.id : '')))).not.toMatch(/j-other|j-nameonly/)
    // The facts: the implant with its recorded details, the crown it may replace, the missing tooth.
    expect(h.facts.implants.get(26)).toEqual({ spec: { manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' }, jobId: 'j-implant26', jobCode: 'TF-25-0010' })
    expect(h.facts.replaceable.get(13)).toMatchObject({ jobId: 'j-crown13', itemId: 'i1', restoration: 'crown', jobCode: 'TF-26-0003', day: '2026-10-14' })
    expect(h.facts.missing).toEqual([36])
    expect(h.empty).toBe(false)
  })

  it('even handed every job, only the patient\'s own (by id) count', () => {
    const all = buildCaseHistory({ patientId: HISTORY_PATIENT_ID, jobs: HISTORY_JOBS, types: TYPES, marks: new Map(), doneStageKey: 'valmis' })
    expect(all.layer.kase.items.some(i => i.materjal === 'Gold' || i.materjal === 'Metal-ceramic')).toBe(false)
    const other = buildCaseHistory({ patientId: OTHER_PATIENT_ID, jobs: HISTORY_JOBS, types: TYPES, marks: new Map(), doneStageKey: 'valmis' })
    expect(other.layer.kase.items.map(i => i.hambad)).toEqual(['11'])
    expect(other.facts.missing).toEqual([])
  })

  it('a tooth\'s menu lines: "Crown · e.max · 14 Oct 2026 · TF-26-0003", the history entry, the hand mark first', () => {
    const h = buildCaseHistory({
      patientId: HISTORY_PATIENT_ID, jobs: HISTORY_JOBS.filter(j => j.patient_id === HISTORY_PATIENT_ID), types: TYPES,
      marks: new Map([[21, { staatus: 'ravi' as const, markus: 'Root canal' }]]), doneStageKey: 'valmis', chains: toothChains(HISTORY_TOOTH_ROWS),
    })
    const l13 = menuLines(h.lines.get(13) ?? [])
    expect(l13).toEqual([{ text: `${t('case.r.crown')} · e.max · ${OCT14} · TF-26-0003`, jobId: 'j-crown13' }])
    const l21 = menuLines(h.lines.get(21) ?? [])
    expect(l21[0].text).toContain('Root canal')
    expect(l21[0].jobId).toBeNull()
    expect(l21[1].text).toBe(`${t('patients.kindCrown')} · Metal-ceramic · 2016 · ${t('patients.importedTag')}`)
  })

  it('the pre-fills: a crown on 26 is an implant crown with the recorded details; work on 13 asks to replace the crown', () => {
    const { facts } = anna()
    expect(implantTeeth(facts, [25, 26], 'crown')).toEqual([26])
    expect(implantTeeth(facts, [26], 'veneer')).toEqual([])
    expect(replaceTargets(facts, [12, 13, 14])).toMatchObject([{ jobId: 'j-crown13', itemId: 'i1', teeth: [13] }])
    // The made implant crown takes the recorded details; one the person already set keeps its own.
    const made = applyRestoration(EMPTY_CASE, [26], { restoration: 'implant_crown', too: 'Implantaadikroon' })
    const out = withRecorded(made.state, made.made, facts)
    expect(out.items[0].implantSpecs?.['26']).toEqual({ manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' })
    const own = applyRestoration(EMPTY_CASE, [26], { restoration: 'implant_crown', too: 'Implantaadikroon', implant: { manufacturer: 'Nobel', platform: 'NP' } })
    expect(withRecorded(own.state, own.made, facts).items[0].implantSpecs?.['26']).toMatchObject({ manufacturer: 'Nobel', platform: 'NP' })
    // The confirmed link, on the item that has the tooth.
    const crown = applyRestoration(EMPTY_CASE, [13], { restoration: 'crown', too: 'Kroon' })
    const linked = withRecorded(crown.state, crown.made, facts, replaceTargets(facts, [13]))
    expect(linked.items[0].replaces).toEqual([{ jobId: 'j-crown13', itemId: 'i1', teeth: [13], restoration: 'crown', jobCode: 'TF-26-0003' }])
  })

  it('the missing teeth to mark: recorded, not marked yet, on no item', () => {
    const { facts } = anna()
    expect(missingToMark(EMPTY_CASE, facts)).toEqual([36])
    expect(missingToMark({ items: [], missing: [36] }, facts)).toEqual([])
    expect(missingToMark(applyRestoration(EMPTY_CASE, [36], { restoration: 'implant_crown' }).state, facts)).toEqual([])
  })

  it('a change of patient takes the marked missing teeth and every link to the previous patient\'s jobs off the case', () => {
    const { facts } = anna()
    const crown = applyRestoration({ items: [], missing: [36, 46] }, [13], { restoration: 'crown', too: 'Kroon' })
    const kase = withRecorded(crown.state, crown.made, facts, replaceTargets(facts, [13]))
    const prev: NewJobState = { ...stateFor(HISTORY_PATIENT_ID, kase), historySeed: { patientId: HISTORY_PATIENT_ID, missing: [36] } }
    const next = forgetOtherPatient(prev, { ...prev, patient: { name: 'Mart', patientId: OTHER_PATIENT_ID } })
    // 36 (the history's) goes, 46 (marked by hand) stays; the link goes; the seed is spent.
    expect(next.case?.missing).toEqual([46])
    expect(next.case?.items[0].replaces).toBeUndefined()
    expect(next.historySeed).toBeUndefined()
    // Typing a name over the picked patient (no id) is a change of patient too.
    expect(forgetOtherPatient(prev, { ...prev, patient: { name: 'Anna Sample', patientId: null } }).case?.missing).toEqual([46])
    // The same patient: nothing changes.
    const same = { ...prev, notes: 'x' }
    expect(forgetOtherPatient(prev, same)).toBe(same)
    expect(stripReplaces(EMPTY_CASE)).toBe(EMPTY_CASE)
  })
})

describe('Add Job, step 2, with Anna picked', () => {
  it('the crown on 13, the implant on 26 and missing 36 faded under the case, with "Show history" on and its legend', () => {
    reads.history = anna()
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateFor(HISTORY_PATIENT_ID))} />)
    expect(reads.asked.at(-1)).toBe(HISTORY_PATIENT_ID)
    expect(html).toContain('data-case-history=""')
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*>(<svg[^>]*>.*?</svg>)? ?${t('caseHistory.show')}</button>`))
    for (const tooth of [13, 26, 36, 21]) expect(html).toContain(`data-history-tooth="${tooth}"`)
    expect(html).toContain('data-history-implant="26"')
    expect(html).not.toContain('data-history-tooth="11"')
    expect(labelOf(html, 13)).toContain(t('caseHistory.earlierOn', { what: t('case.r.crown') }))
    expect(labelOf(html, 26)).toContain(t('caseHistory.earlierOn', { what: t('case.r.implant_crown') }))
    expect(labelOf(html, 36)).toContain(t('caseHistory.earlierOn', { what: t('case.r.missing') }))
    expect(labelOf(html, 11)).not.toContain(t('caseHistory.earlierOn', { what: '' }).trim())
    for (const k of ['patients.kindCrown', 'patients.kindImplant', 'patients.kindMissing'] as const) expect(html).toContain(t(k))
    expect(html).toContain(t('caseHistory.hint'))
  })

  it('what the case has on a tooth is drawn over the history: a new crown on 13 is the case\'s, not "earlier"', () => {
    reads.history = anna()
    const c = applyRestoration(EMPTY_CASE, [13], { restoration: 'crown', too: 'Kroon' }).state
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateFor(HISTORY_PATIENT_ID, c))} />)
    expect(html).not.toContain('data-history-tooth="13"')
    expect(labelOf(html, 13)).not.toContain(t('caseHistory.earlierOn', { what: t('case.r.crown') }))
    expect(html).toContain('data-history-tooth="26"')
  })

  it('a patient matched only by name (no id), or a new patient: nothing read, an empty map as before', () => {
    reads.history = anna()
    reads.asked = []
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateFor(null))} />)
    expect(reads.asked).toEqual([null])
    expect(html).not.toContain('data-case-history')
    expect(html).not.toContain('data-history-tooth')
  })

  it('another patient picked: Anna\'s layer is gone in the same render (the history is keyed by the patient\'s id)', () => {
    reads.history = anna()
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateFor(OTHER_PATIENT_ID))} />)
    expect(html).not.toContain('data-history-tooth')
  })

  it('"Show history" off: the toggle stays, the layer and its legend go', () => {
    const h = anna()
    function Board() {
      const editor = useCaseEditor({ state: stateFor(HISTORY_PATIENT_ID), patch: () => {}, catalog, types: TYPES, recorded: h.facts })
      return <CaseBoard editor={editor} catalog={catalog} types={TYPES} jobFinish={{ value: {}, onChange: () => {} }} history={h} initialShowHistory={false} />
    }
    const html = renderToStaticMarkup(<Board />)
    expect(html).toContain('data-case-history=""')
    expect(html).toMatch(new RegExp(`aria-pressed="false"[^>]*>(<svg[^>]*>.*?</svg>)? ?${t('caseHistory.show')}</button>`))
    expect(html).not.toContain('data-history-tooth')
    expect(html).not.toContain(t('caseHistory.hint'))
  })
})

describe('the tooth menu, the question and Case details', () => {
  it('the menu on 13: its history first, a line opens the job; without a way to open, the lines are only words', () => {
    const lines = menuLines(anna().lines.get(13) ?? [])
    const actions = { make: () => {}, missing: () => {}, togglePontic: () => {}, toggleImplant: () => {}, sameAs: () => {}, edit: () => {}, removeItem: () => {}, clear: () => {} }
    const html = renderToStaticMarkup(<ToothMenu kase={EMPTY_CASE} tooth={13} teeth={[13]} x={0} y={0} onClose={() => {}} actions={actions} history={{ lines, onOpenJob: () => {} }} />)
    expect(html).toContain(t('caseHistory.onTooth', { tooth: 13 }))
    expect(html).toContain('data-history-job="j-crown13"')
    expect(html).toContain('TF-26-0003')
    // The history comes before what to make of the tooth.
    expect(html.indexOf('data-tooth-history')).toBeLessThan(html.indexOf(t('case.r.missing')))
    const words = renderToStaticMarkup(<ToothMenu kase={EMPTY_CASE} tooth={13} teeth={[13]} x={0} y={0} onClose={() => {}} actions={actions} history={{ lines }} />)
    expect(words).not.toContain('data-history-job')
    expect(words).toContain('data-history-line=""')
    const none = renderToStaticMarkup(<ToothMenu kase={EMPTY_CASE} tooth={13} teeth={[13]} x={0} y={0} onClose={() => {}} actions={actions} />)
    expect(none).not.toContain('data-tooth-history')
  })

  it('"Replace the existing crown?" names what is recorded there, and asks', () => {
    const targets = replaceTargets(anna().facts, [13])
    const html = renderToStaticMarkup(<ReplaceDialog ask={{ teeth: [13], restoration: 'crown', targets }} onAnswer={() => {}} />)
    expect(html).toContain(t('caseHistory.replaceTitle', { what: t('case.r.crown').toLocaleLowerCase() }))
    expect(en['caseHistory.replaceTitle']).toBe('Replace the existing {what}?')
    expect(html).toContain(`${t('case.r.crown')} · ${OCT14} · TF-26-0003`)
    for (const k of ['caseHistory.replaceYes', 'caseHistory.replaceNo', 'caseMissing.cancel'] as const) expect(html).toContain(t(k))
    expect(html).toContain('role="alertdialog"')
    expect(renderToStaticMarkup(<ReplaceDialog ask={null} onAnswer={() => {}} />)).toBe('')
  })

  it('Case details (the wizard\'s, the review\'s and the job page\'s): "Replaces crown from TF-26-0003 (13)"', () => {
    const { facts } = anna()
    const crown = applyRestoration(EMPTY_CASE, [13], { restoration: 'crown', too: 'Kroon' })
    const kase = withRecorded(crown.state, crown.made, facts, replaceTargets(facts, [13]))
    const html = renderToStaticMarkup(<CaseDetails items={kase.items} missing={[]} colorOf={() => '#000'} readOnly />)
    expect(html).toContain(t('caseHistory.replaces', { what: t('case.r.crown').toLocaleLowerCase(), job: 'TF-26-0003', teeth: '13' }))
    expect(en['caseHistory.replaces']).toBe('Replaces {what} from {job} ({teeth})')
  })
})

describe('the note under the map', () => {
  it('says what was recorded and where the implant details came from', () => {
    expect(recordedNoteText({ onImplant: [26], filled: [26], jobs: ['TF-25-0010'] })).toBe(
      `${t('caseHistory.madeOnImplant', { teeth: '26' })} ${t('caseHistory.implantFilled', { teeth: '26', jobs: 'TF-25-0010' })}`)
    expect(en['caseHistory.madeOnImplant']).toBe('An implant is recorded on {teeth}: made as an implant crown.')
    expect(recordedNoteText({ onImplant: [], filled: [26], jobs: [] })).toBe(t('caseHistory.implantFilled', { teeth: '26', jobs: t('caseHistory.anEarlierJob') }))
  })
})

describe('wired in', () => {
  const read = (p: string) => readFileSync(join(__dirname, p), 'utf8')
  it('Edit job reads its patient\'s history without the job itself; Add Job opens a job only once its draft is kept', () => {
    expect(read('../../JobDetail/JobDetailPanel.tsx')).toMatch(/patientId=\{form\.patient_id \?\? null\}\s+jobId=\{job\?\.id \?\? null\}/)
    expect(read('../../JobDetail/JobCaseEditor.tsx')).toContain('useCaseHistory(patientId, { excludeJobId: jobId })')
    expect(read('../NewJobWizard.tsx')).toContain('openJob: onOpenJob && ((jobId: string) => { if (wizard.saveDraft()) onOpenJob(jobId) })')
    expect(read('../../../App.tsx')).toContain('onOpenJob={openJobFromWizard}')
    // A change of patient goes through forgetOtherPatient on every patch.
    expect(read('../state/useNewJobWizard.ts')).toContain('setState(prev => forgetOtherPatient(prev, { ...prev, ...next }))')
  })

  it('the words say what was recorded, never what to do (Wivo is not a medical device)', () => {
    const words = Object.entries(en).filter(([k]) => k.startsWith('caseHistory.')).map(([, v]) => String(v)).join(' | ')
    expect(words).not.toMatch(/\b(recommend|suggest|should|advis|best|better|indicat)/i)
  })
})
