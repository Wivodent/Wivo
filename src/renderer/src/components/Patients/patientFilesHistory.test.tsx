/**
 * Step 6c of the patient card (docs/PLAN-PATIENT-CARD.md "What needs a
 * migration" 5, 7 and 8): the patient's own files beside "+ N from jobs"
 * (sql/183), a tooth's history entries on its timeline with its jobs and
 * visits, "+ Note on 21", corrections as new entries (sql/184), and the time
 * slider on Mouth & history.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from '@/lib/i18n'
import type { Job } from '../../types/job'
import type { Visit } from '../../types/visit'
import type { PatientFile } from '../../lib/patientFiles'

let canWrite = true
vi.mock('../../lib/supabase', () => ({ supabase: {}, getActiveClinicId: () => 'c1', storageEndpoint: () => '', anonKey: () => '' }))
vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }), useToothChart: () => 28 }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis', stageMap: {}, stages: [] }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: (p: string) => p === 'patients.write' ? canWrite : true }) }))
vi.mock('../../hooks/usePatientTeeth', () => ({
  usePatientTeeth: () => ({ data: [{ patient_id: 'p1', fdi: 47, staatus: 'puudub', markus: null, updated_at: '2026-11-12T10:00:00Z' }] }),
  useSetToothStatus: () => ({ mutate: vi.fn() }),
  useClearToothStatus: () => ({ mutate: vi.fn() }),
}))
vi.mock('@tanstack/react-query', async orig => ({
  ...(await orig() as object),
  useQueries: ({ queries }: { queries: unknown[] }) => queries.map(() => ({
    data: [{ id: 'f1', type: 'xray', file_name: 'xray_21_nov.jpg', is_active: true }], isLoading: false,
  })),
}))
vi.mock('./JobHistoryPanel', () => ({ JobHistoryPanel: () => <section data-all-jobs /> }))

const { PatientMouthTab, ToothCard, TimeSlider } = await import('./PatientMouthTab')
const { PatientFilesPanel, typedTeeth } = await import('./PatientFilesPanel')
const { ToothEntryForm, draftFor, draftReady, entryHeadline } = await import('./ToothHistory')
const { toothTimeline, chainAsOf } = await import('./toothTimeline')
const { mouthToday } = await import('./mouthToday')
const lib = await import('../../lib/toothHistory')
const { toothChains, chainsOnTooth, shownVersion, historyDate, storedDay } = lib
type Row = import('../../lib/toothHistory').ToothHistoryRow

const job = (id: string, kuupaev: string, items: Record<string, unknown>[], done = true) => ({
  id, kuupaev, created_at: `${kuupaev}T09:00:00Z`, status: done ? 'valmis' : 'disain', delivery_status: done ? 'yle_antud' : 'labor', fitted_at: null,
  valmis_kuupaev: done ? kuupaev : null, too: 'Kroon', hambad: null, case_meta: null, patient_id: 'p1',
  work_items: items.map((i, k) => ({ id: `i${k}`, too: 'Kroon', ...i })),
}) as unknown as Job
const jobs = [
  job('a', '2019-06-03', [{ restoration: 'crown', hambad: '21' }]),
  job('b', '2026-11-02', [{ restoration: 'implant_bridge', hambad: '12,11,21', pontics: '11', implantaadid: '12,21' }], false),
]
const patient = { id: 'p1', nimi: 'Anna Näidis' } as never
const row = (id: string, fields: Partial<Row>): Row => ({
  id, patient_id: 'p1', fdi: 21, happened_on: '2026-11-20', date_precision: 'day', source: 'note', state: null, material: null, body: '',
  amends: null, struck: false, created_at: '2026-11-20T10:00:00Z', created_by: 'u1', created_by_name: 'Dr Kask', ...fields,
})
const imported = row('h1', { happened_on: '2019-01-01', date_precision: 'year', source: 'imported', state: 'crown', material: 'metal-ceramic', created_at: '2026-11-01T09:00:00Z' })
const note = row('h2', { body: 'Sensitive to cold', created_at: '2026-11-20T10:00:00Z' })
const fixedNote = row('h3', { body: 'Sensitive to cold and heat', amends: 'h2', created_at: '2026-11-25T10:00:00Z' })
const wrong = row('h4', { happened_on: '2020-02-02', body: 'Root canal', fdi: 21, created_at: '2026-11-21T10:00:00Z' })
const struck = row('h5', { amends: 'h4', struck: true, happened_on: '2020-02-02', created_at: '2026-11-22T10:00:00Z' })
const rows = [imported, note, fixedNote, wrong, struck, row('h6', { fdi: 36, body: 'Other tooth' })]
const visit = (id: string, algus: string, teeth: number[]): Visit =>
  ({ id, patient_id: 'p1', patsient: 'Anna Näidis', arst: 'Dr. Luks', tyyp: 'Check-up', algus, kestus_min: 30, markus: null, staatus: 'toimunud', teeth, created_at: '', updated_at: '' })
const visits = [visit('v1', '2026-11-03T09:00:00Z', [21, 22])]
const file = (id: string, kind: PatientFile['kind'], teeth: number[], taken_on: string | null): PatientFile =>
  ({ id, patient_id: 'p1', kind, teeth, taken_on, file_name: `${kind}_${taken_on ?? '2026-12-01'}_${id}.jpg`, size: 1000, mime_type: 'image/jpeg', uploaded_at: '2026-12-01T10:00:00Z', uploaded_by: 'u1' })
const files = [file('pf1', 'opg', [], '2026-11-30'), file('pf2', 'xray', [21, 22], '2026-11-03'), file('pf3', 'consent', [], null)]

describe('the tooth history, folded (lib/toothHistory)', () => {
  it('a chain per first entry, its newest version current, newest first; corrections and struck ones kept', () => {
    const chains = toothChains(rows)
    expect(chains.map(c => c.id)).toEqual(['h6', 'h2', 'h4', 'h1'])
    const n = chains.find(c => c.id === 'h2')!
    expect(n).toMatchObject({ corrected: true, struck: false })
    expect(n.current.body).toBe('Sensitive to cold and heat')
    expect(n.versions.map(v => v.id)).toEqual(['h2', 'h3'])
    const s = chains.find(c => c.id === 'h4')!
    expect(s.struck).toBe(true)
    expect(shownVersion(s).body).toBe('Root canal')
    expect(chainsOnTooth(chains, 36).map(c => c.id)).toEqual(['h6'])
  })

  it('dates by their precision, stored as the first day', () => {
    expect(historyDate(imported)).toBe('2019')
    expect(historyDate({ happened_on: '2019-06-01', date_precision: 'month' })).toBe('06.2019')
    expect(historyDate(note)).toBe('20.11.2026')
    expect(storedDay({ day: '2019-06-15', precision: 'year' })).toBe('2019-01-01')
    expect(storedDay({ day: '2019-06-15', precision: 'month' })).toBe('2019-06-01')
    expect(storedDay({ day: '2019-06-15', precision: 'day' })).toBe('2019-06-15')
  })

  it('a timeline: jobs, visits and entries, newest first; on a past day only what had happened, entries as they stood then', () => {
    const m = mouthToday(jobs, [], new Map(), 'valmis')
    const chains = chainsOnTooth(toothChains(rows), 21)
    const all = toothTimeline({ entries: m.history.get(21)!, visits, chains })
    expect(all.map(i => i.kind === 'job' ? i.entry.job.id : i.kind === 'visit' ? i.visit.id : i.chain.id)).toEqual(['h2', 'v1', 'b', 'h4', 'a', 'h1'])
    const past = toothTimeline({ entries: m.history.get(21)!, visits, chains, day: '2026-11-22' })
    expect(past.map(i => i.kind === 'job' ? i.entry.job.id : i.kind === 'visit' ? i.visit.id : i.chain.id)).toEqual(['h2', 'v1', 'b', 'h4', 'a', 'h1'])
    const then = past.find(i => i.kind === 'history' && i.chain.id === 'h2')
    expect(then?.kind === 'history' && then.chain.current.body).toBe('Sensitive to cold')
    expect(chainAsOf(chains.find(c => c.id === 'h4')!, '2026-11-21').struck).toBe(false)
    expect(toothTimeline({ entries: [], visits, chains, day: '2019-12-31' }).map(i => i.kind === 'history' ? i.chain.id : i.kind)).toEqual(['h1'])
  })
})

describe("a tooth's card: the timeline, + Note, corrections", () => {
  const card = (more: Record<string, unknown> = {}) => {
    const m = mouthToday(jobs, [], new Map(), 'valmis', toothChains(rows))
    return renderToStaticMarkup(<ToothCard tooth={21} entries={m.history.get(21)!} kind="planned" mark={null} patientId="p1" orderRefs={new Map()}
      onJobClick={() => {}} onError={() => {}} visits={visits} chains={chainsOnTooth(toothChains(rows), 21)}
      onAddEntry={async () => {}} patientFiles={files.filter(f => f.teeth.includes(21))} onOpenPatientFile={() => {}} {...more} />)
  }

  it('one timeline with the jobs, the visit and the entries; imported, corrected and struck marked; who and when', () => {
    const html = card()
    expect(html).toContain('data-tooth-timeline')
    expect(html.match(/data-tooth-history-entry/g)).toHaveLength(3)
    expect(html).toContain('Sensitive to cold and heat')
    expect(html).toContain(t('patients.toothEntryCorrected'))
    expect(html).toContain(t('patients.toothEntryEarlier', { n: 1 }))
    expect(html).toContain(t('patients.importedTag'))
    expect(html).toContain(`${t('patients.kindCrown')} · metal-ceramic`)
    expect(html).toContain('>2019 · ')
    expect(html).toContain(t('patients.toothEntryStruck'))
    expect(html).toContain('line-through')
    expect(html).toContain('Dr Kask')
    expect(html).toContain('data-tooth-visit=')
  })

  it('"+ Note on 21", Correct and Entered in error only with patients.write and a database with sql/184', () => {
    const html = card()
    expect(html).toContain(t('patients.noteOnTooth', { n: 21 }))
    expect(html).toContain(`>${t('patients.toothEntryCorrect')}<`)
    expect(html).toContain(`>${t('patients.toothEntryStrike')}<`)
    canWrite = false
    const reader = card()
    canWrite = true
    expect(reader).not.toContain(t('patients.noteOnTooth', { n: 21 }))
    expect(reader).not.toContain(`>${t('patients.toothEntryCorrect')}<`)
    expect(reader).not.toContain(`>${t('patients.toothEntryStrike')}<`)
    expect(reader).toContain('Sensitive to cold and heat')
    const old = card({ chains: undefined, onAddEntry: undefined })
    expect(old).not.toContain('data-tooth-history-entry')
    expect(old).not.toContain(t('patients.noteOnTooth', { n: 21 }))
  })

  it("the tooth's files: its jobs' files and the patient's own that show it", () => {
    const html = card()
    expect(html).toContain('xray_21_nov.jpg')
    expect(html.match(/data-tooth-patient-file/g)).toHaveLength(1)
    expect(html).toContain(t('patients.fileKindXray'))
  })

  it('on a past day: no hand marks, no new job, visit or note; "Then"', () => {
    const html = card({ day: '2025-01-01', onNewJob: () => {}, onNewVisit: undefined, onAddEntry: undefined, kind: 'crown' })
    expect(html).toContain(t('patients.toothThen'))
    expect(html).not.toContain(t('patients.markByHand'))
    expect(html).not.toContain(t('patients.noteOnTooth', { n: 21 }))
    expect(html).not.toContain('data-tooth-patient-file')
  })

  it('the form: a note today, or the correction of what an entry says now; it must say something', () => {
    const chain = toothChains(rows).find(c => c.id === 'h2')!
    expect(draftFor(null, '2026-12-02')).toEqual({ day: '2026-12-02', precision: 'day', source: 'note', state: null, material: null, body: '' })
    expect(draftFor(chain)).toMatchObject({ body: 'Sensitive to cold and heat', amends: 'h2', day: '2026-11-20' })
    expect(draftReady(draftFor(null))).toBe(false)
    expect(draftReady({ ...draftFor(null), state: 'missing' })).toBe(true)
    expect(entryHeadline({ state: null, material: null, body: 'x' })).toBe(t('patients.toothEntryNote'))
    const html = renderToStaticMarkup(<ToothEntryForm tooth={21} correcting={chain} onSave={async () => {}} onCancel={() => {}} />)
    expect(html).toContain(t('patients.toothEntryCorrecting', { n: 21 }))
    expect(html).toContain('Sensitive to cold and heat')
    expect(html).toContain(t('patients.toothEntryHint'))
    const fresh = renderToStaticMarkup(<ToothEntryForm tooth={21} correcting={null} onSave={async () => {}} onCancel={() => {}} />)
    expect(fresh).toContain(t('patients.toothEntryNew', { n: 21 }))
    for (const s of lib.TOOTH_STATES) expect(fresh).toContain(`value="${s}"`)
  })
})

describe('the time slider on Mouth & history', () => {
  it('a stop per day something happened and Today; on a day the title says so and later work is not drawn', () => {
    const html = renderToStaticMarkup(<PatientMouthTab patient={patient} patientJobs={jobs} orderRefs={new Map()} onJobClick={() => {}} onError={() => {}}
      toothHistory={rows} today="2026-12-02" />)
    expect(html).toContain('data-time-slider')
    expect(html).toContain(t('patients.mouthToday'))
    expect(html).toContain(`max="`)
    const past = renderToStaticMarkup(<PatientMouthTab patient={patient} patientJobs={jobs} orderRefs={new Map()} onJobClick={() => {}} onError={() => {}}
      toothHistory={rows} today="2026-12-02" initialDay="2019-06-03" initialTooth={21} />)
    expect(past).toContain(t('patients.mouthOnHint'))
    expect(past).not.toContain(t('patients.kindPlanned'))
    expect(past).toContain(t('patients.toothThen'))
    expect(past).not.toContain(t('patients.markByHand'))
  })

  it('Today is pressed when no day is chosen; a day shows its date', () => {
    const today = renderToStaticMarkup(<TimeSlider days={['2019-06-03', '2026-11-02']} day={null} onDay={() => {}} />)
    expect(today).toMatch(/aria-pressed="true"[^>]*>[^<]*Today|aria-pressed="true"/)
    expect(today).toContain('value="2"')
    const on = renderToStaticMarkup(<TimeSlider days={['2019-06-03', '2026-11-02']} day="2019-06-03" onDay={() => {}} />)
    expect(on).toContain('value="0"')
    // A day between two stops sits on the last stop before it.
    expect(renderToStaticMarkup(<TimeSlider days={['2012-01-01', '2019-06-03', '2026-11-02']} day="2019-06-20" onDay={() => {}} />)).toContain('value="1"')
    expect(on).toContain('aria-pressed="false"')
  })

  it('"Show plan" and Today still work together: the plan button stays on a past day', () => {
    const src = readFileSync(join(__dirname, 'PatientMouthTab.tsx'), 'utf8')
    expect(src).toContain('const layer = showPlan && plan ? plan.layer : undefined')
    expect(src).toContain(': mouthToday(patientJobs, types, statusMarks, doneStageKey, chains)')
  })
})

describe("the patient's own files (sql/183)", () => {
  const panel = (more: Record<string, unknown> = {}) => renderToStaticMarkup(<PatientFilesPanel patientId="p1" jobs={jobs} orderRefs={new Map()} onJobClick={() => {}}
    own={{ supported: true, files }} canAdd onDelete={async () => {}} {...more} />)

  it('listed with what each is, its day and teeth, beside "+ N from jobs"; add and delete with patients.write', () => {
    const html = panel()
    expect(html).toContain(t('patients.files'))
    expect(html.match(/data-patient-file(?!s)/g)).toHaveLength(3)
    for (const k of ['patients.fileKindOpg', 'patients.fileKindXray', 'patients.fileKindConsent'] as const) expect(html).toContain(t(k))
    expect(html).toContain('21, 22')
    expect(html).toContain(t('patients.filesFromJobsMore', { n: 2 }))
    expect(html).not.toContain('data-files-from-jobs')
    expect(html).toContain('data-add-patient-file')
    expect(html).toContain(t('patients.fileDelete'))
    expect(html).toContain(t('patients.fileCleaningNote'))
  })

  it('patients.read only: listed and downloaded, no add, no delete', () => {
    const html = panel({ canAdd: false, onDelete: undefined })
    expect(html).not.toContain('data-add-patient-file')
    expect(html).not.toContain(t('patients.fileDelete'))
    expect(html).toContain(t('patients.fileDownload'))
  })

  it('a database without sql/183: only the files from jobs, as before', () => {
    const html = panel({ own: { supported: false, files: [] } })
    expect(html).toContain(t('patients.filesFromJobs'))
    expect(html).toContain('data-files-from-jobs')
    expect(html).not.toContain('data-add-patient-file')
  })

  it('typed teeth: FDI only, in chart order', () => {
    expect(typedTeeth('22, 21 19 x 48')).toEqual([21, 22, 48])
  })

  it('opened and saved only through file-link; never a storage link of the app\'s own', () => {
    const src = readFileSync(join(__dirname, 'PatientFilesPanel.tsx'), 'utf8')
    expect(src).toContain('savePatientFile(f.id, f.file_name)')
    expect(src).not.toMatch(/storage\.from|createSignedUrl/)
    const link = readFileSync(join(__dirname, '..', '..', 'lib', 'fileLink.ts'), 'utf8')
    expect(link).toContain("invokeFileLink<{ url?: unknown }>({ patientFileId: fileId })")
    const viewer = readFileSync(join(__dirname, '..', 'Files', 'FileViewer.tsx'), 'utf8')
    expect(viewer).toContain('patientFilePdfObjectUrl(file.id) : patientFileUrl(file.id)')
  })

  it('the card wires them: patients.write to add and delete; the tooth\'s card and the time slider get the history', () => {
    const src = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
    expect(src).toContain("const canWritePatient = perms.can('patients.write')")
    expect(src).toContain('own={filesQ.data} canAdd={canWritePatient && !!filesQ.data?.supported}')
    expect(src).toContain('onAddToothEntry={historyQ.data?.supported && canWritePatient ?')
  })
})
