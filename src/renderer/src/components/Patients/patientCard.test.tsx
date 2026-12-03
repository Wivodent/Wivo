/**
 * The patient card in two tabs (the boards PatientMouth and PatientInfo,
 * Kevin 2026-12-01): the mouth today with its legend, a tooth's history with
 * its hand mark, files and "New job on 21", and the tabs themselves; Add Job
 * opened from it starts with the patient and the tooth.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createEmptyNewJobState } from '@shared/wizard'
import { t } from '@/lib/i18n'
import type { Job } from '../../types/job'

let canWrite = true
vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }), useToothChart: () => 28 }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis', stageMap: {}, stages: [] }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: (p: string) => p === 'patients.write' ? canWrite : true }) }))
vi.mock('../../hooks/usePatientTeeth', () => ({
  usePatientTeeth: () => ({ data: [{ patient_id: 'p1', fdi: 46, staatus: 'ravi', markus: 'Filling elsewhere', updated_at: '' }] }),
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

const { PatientMouthTab, ToothCard } = await import('./PatientMouthTab')
const { PatientTabs } = await import('./PatientTabs')
const { mouthToday } = await import('./mouthToday')

const job = (id: string, kuupaev: string, items: Record<string, unknown>[], done = true) => ({
  id, kuupaev, created_at: kuupaev, status: done ? 'valmis' : 'disain', delivery_status: done ? 'yle_antud' : 'labor', fitted_at: null,
  too: 'Kroon', hambad: null, case_meta: null, work_items: items.map((i, k) => ({ id: `i${k}`, too: 'Kroon', ...i })),
}) as unknown as Job
const jobs = [
  job('a', '2019-06-03', [{ restoration: 'crown', hambad: '21' }]),
  job('b', '2026-12-01', [{ restoration: 'implant_bridge', hambad: '12,11,21', pontics: '11', implantaadid: '12,21', materjal: 'Zirconia' }], false),
]
const patient = { id: 'p1', nimi: 'Anna Näidis' } as never
const refs = new Map([['b', 'AN-2026-01']])

describe('Mouth & history', () => {
  it('the mouth today on the mouth map, with a legend of what it shows, and every job below', () => {
    const html = renderToStaticMarkup(<PatientMouthTab patient={patient} patientJobs={jobs} orderRefs={refs} onJobClick={() => {}} onError={() => {}} />)
    expect(html).toContain('data-patient-mouth')
    expect(html).toContain('data-chart="mouth-map"')
    expect(html).toContain(t('patients.kindPlanned'))
    expect(html).toContain(t('patients.kindTreated'))
    expect(html).not.toContain(t('patients.kindDenture'))
    expect(html).toContain(t('patients.mouthHint'))
    expect(html).toContain(t('patients.toothPick'))
    expect(html).toContain('data-all-jobs')
  })

  it("a tooth: today's work, its jobs newest first, the hand mark, the jobs' files, New job on it", () => {
    const m = mouthToday(jobs, [], new Map(), 'valmis')
    const html = renderToStaticMarkup(<ToothCard tooth={21} entries={m.history.get(21)!} kind="planned" mark={{ staatus: 'ravi', markus: 'Old filling' }}
      patientId="p1" orderRefs={refs} onJobClick={() => {}} onNewJob={() => {}} onError={() => {}} />)
    expect(html).toContain(t('patients.toothTitle', { n: 21 }))
    expect(html.indexOf('AN-2026-01')).toBeGreaterThan(0)
    expect(html.indexOf('AN-2026-01')).toBeLessThan(html.indexOf('2019'))
    expect(html).toContain(t('patients.jobInProduction'))
    expect(html).toContain(t('patients.jobFinished'))
    expect(html).toContain('Old filling')
    expect(html).toContain(t('patients.toothFiles', { n: 21 }))
    expect(html).toContain('xray_21_nov.jpg')
    expect(html).toContain(t('patients.newJobOnTooth', { n: 21 }))
    expect(html).toContain(t('patients.markByHand'))
  })

  it('no hand marks without patients.write, and no New job without a way to open Add Job', () => {
    canWrite = false
    const html = renderToStaticMarkup(<ToothCard tooth={21} entries={[]} kind={null} mark={null}
      patientId="p1" orderRefs={refs} onJobClick={() => {}} onError={() => {}} />)
    canWrite = true
    expect(html).toContain(t('patients.toothNothing'))
    expect(html).not.toContain(t('patients.markByHand'))
    expect(html).not.toContain(t('patients.newJobOnTooth', { n: 21 }))
  })
})

describe('the tabs', () => {
  it('Mouth & history and Details & visits, the chosen one marked', () => {
    const html = renderToStaticMarkup(<PatientTabs tab="details" onTab={() => {}} />)
    expect(html).toContain('role="tablist"')
    expect(html).toMatch(new RegExp(`aria-selected="false"[^>]*>${t('patients.tabMouth').replace('&', '&amp;')}<`))
    expect(html).toMatch(new RegExp(`aria-selected="true"[^>]*>${t('patients.tabDetails').replace('&', '&amp;')}<`))
  })

  it('Details & visits holds health, visits, notes, money, files and the last change; the old tooth chart is gone', () => {
    const src = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
    const details = src.slice(src.indexOf('id="patient-tab-details"'))
    for (const panel of ['<RavikaartPanel', '<VisitsPanel', '<NotesPanel', '<InvoicesPanel', '<PatientFilesPanel', '<LastModifiedPanel']) expect(details).toContain(panel)
    expect(src).not.toContain('ToothStatusPanel')
    expect(src.slice(src.indexOf('id="patient-tab-mouth"'), src.indexOf('id="patient-tab-details"'))).toContain('<PatientMouthTab')
  })
})

describe('Add Job from the patient card', () => {
  it('starts with the patient linked and the tooth to select', () => {
    const s = createEmptyNewJobState({ patient: { name: 'Anna Näidis', patientId: 'p1' }, teeth: [21] })
    expect(s.patient).toEqual({ name: 'Anna Näidis', patientId: 'p1' })
    expect(s.selectTeeth).toEqual([21])
    expect(createEmptyNewJobState({}).selectTeeth).toBeUndefined()
  })

  it('a draft of another patient is not overwritten; the seed is not user data; the case step reads it once', () => {
    const wiz = readFileSync(join(__dirname, '../NewJobWizard/state/useNewJobWizard.ts'), 'utf8')
    // 2.4.2: only a draft of the same patient takes the seed; one with no patient yet is not merged into.
    // A treatment plan's job (seeded) never changes a restored draft.
    expect(wiz).toContain('if (!seeded && init.patient && merged.patient?.patientId && merged.patient.patientId === init.patient.patientId) {')
    // The patient's history marks recorded missing teeth on step 2 (historySeed): not user data either.
    expect(wiz).toContain('const { currentStep: _step, status: _status, selectTeeth: _select, historySeed: seed, ...data } = s')
    const editor = readFileSync(join(__dirname, '../NewJobWizard/case/useCaseEditor.ts'), 'utf8')
    expect(editor).toContain('useState<number[]>(() => state.selectTeeth ?? [])')
    expect(editor).toContain('if (state.selectTeeth) patch({ selectTeeth: undefined })')
    const app = readFileSync(join(__dirname, '../../App.tsx'), 'utf8')
    expect(app).toContain("onNewJob={can('jobs.write') ? openNewForPatient : undefined}")
  })
})

describe("a tooth's entry", () => {
  it('the kind, and the work type only when it says something else', async () => {
    const { entryTitle } = await import('./PatientMouthTab')
    const { restorationLabel } = await import('@shared/case')
    const kind = restorationLabel('implant_bridge')
    expect(entryTitle({ item: { id: 'i', too: kind, hambad: '21', restoration: 'implant_bridge' } })).toBe(kind)
    expect(entryTitle({ item: { id: 'i', too: 'Zirconia bridge', hambad: '21', restoration: 'implant_bridge' } })).toBe(`${kind} · Zirconia bridge`)
    expect(entryTitle({ item: { id: 'i', too: '', hambad: '21' } })).toBe(restorationLabel('other'))
  })
})

describe('visits on the Details tab', () => {
  it('seen with visits.read, booked or changed with visits.write only', () => {
    const src = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
    expect(src).toContain("const canVisits = perms.can('visits.read')")
    expect(src).toContain("const canBook = perms.can('visits.write')")
    expect(src).toMatch(/\{canVisits && \(\s*<VisitsPanel/)
    expect(src).toContain('onAddVisit={canBook ? () => setVisitForm({ visit: null }) : undefined}')
  })
})

describe('small fixes (2026-12-01)', () => {
  it('only the work legend on the patient mouth map, not the tooth-type legend', () => {
    const html = renderToStaticMarkup(<PatientMouthTab patient={patient} patientJobs={jobs} orderRefs={refs} onJobClick={() => {}} onError={() => {}} />)
    expect(html).not.toContain(t('mouthMap.incisors'))
    expect(html).not.toContain(t('mouthMap.legend'))
    expect(html).toContain(t('patients.kindPlanned'))
  })

  it('"Teeth with work": each tooth once, whatever the jobs and revisions', async () => {
    const { patientStats } = await import('./derive')
    const a = { ...jobs[0], hambad: '21,22', revisions: [{ id: 'r', ts: '', note: '', hambad: '21' }] } as Job
    const b = { ...jobs[1], hambad: '12,11,21', revisions: [] } as Job
    expect(patientStats([a, b]).teethWithWork).toBe(4)
    const strip = readFileSync(join(__dirname, 'PatientStatStrip.tsx'), 'utf8')
    expect(strip).toContain("<StatCard label={t('patients.teethWithWork')} value={String(stats.teethWithWork)} />")
    expect(strip).not.toContain('originalRevisionRevisions')
  })
})
