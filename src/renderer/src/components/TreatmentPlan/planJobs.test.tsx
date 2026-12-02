/**
 * Treatment plans, release 4 (docs/PLAN-TREATMENT-PLAN.md 12, steps 9-10), on
 * screen (server-side, no browser): "Make jobs" on the accepted plan's scan
 * visit and "-> Job ..." once made; the list of jobs (the board's three, the
 * maker, the deadline, "Decide later" to choose in Add Job, split and join);
 * the partner pre-filled for lab work only; the link after Add Job made the
 * job (only the plan's own job); "Show plan" on the patient card and "Plan
 * on 21" on a tooth's card, only for someone who may make plans.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { emptyPublicService, type PublicService } from '@shared/portal/publicService'
import { PLAN_SETTINGS_DEFAULTS, boardFromSplit, paymentSchedule, setVisit, splitIntoVisits, splitOf, forbiddenWords, type VisitBoard } from '@shared/plan'
import { en } from '@shared/i18n/en'
import { et } from '@shared/i18n/et'
import { ru } from '@shared/i18n/ru'
import { t } from '@/lib/i18n'
import type { Job } from '../../types/job'

vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true, moduleOn: () => true }) }))
vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }), useToothChart: () => 28, useSettings: () => ({ settings: {} }) }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis', stageMap: {}, stages: [] }) }))
vi.mock('../../hooks/usePatientTeeth', () => ({
  usePatientTeeth: () => ({ data: [] }), useSetToothStatus: () => ({ mutate: vi.fn() }), useClearToothStatus: () => ({ mutate: vi.fn() }),
}))
vi.mock('../Patients/JobHistoryPanel', () => ({ JobHistoryPanel: () => <section data-all-jobs /> }))
vi.mock('@tanstack/react-query', async orig => ({
  ...(await orig() as object),
  useQueries: ({ queries }: { queries: unknown[] }) => queries.map(() => ({ data: [], isLoading: false })),
}))

const { newItem, withMaterial, draftFromRows } = await import('./planDraft')
const { PlanVisits } = await import('./PlanVisits')
const { PlanJobsList, linkAfterCreate, shareFor } = await import('./PlanJobs')
const { jobItemsOf, jobsByVisit, linkedJobs, visitsToMakeJobs } = await import('./planJobRows')
const { planToShow, shownPlanOf } = await import('./shownPlan')
const { PatientMouthTab, ToothCard } = await import('../Patients/PatientMouthTab')

const svc = (id: string, jarjekord: number, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, jarjekord), nimi: id, ...more })
const LIST: PublicService[] = [
  svc('Crown', 1, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', workType: 'Kroon', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('e.max crown', 2, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', workType: 'Kroon', materjalid: [
      { key: 'emax', nimi: 'e.max layered', hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('Implant', 3, { samm: [{ pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true }, { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', restoration: 'implant_crown', hind: 1150, materjalid: [] } }),
  svc('Bridge', 5, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'bridge', marks: 'restoration', restoration: 'bridge', workType: 'Sild', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('Extraction', 6, { samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, materjalid: [] } }),
]
const byId = (id: string) => LIST.find(s => s.id === id)!
const ITEMS = [
  newItem(byId('Extraction'), [47], null, 0),
  newItem(byId('Implant'), [36], null, 1),
  { ...withMaterial(newItem(byId('Bridge'), [35, 36, 37], null, 2), byId('Bridge'), 'zr'), shade: 'A2' },
  { ...withMaterial(newItem(byId('e.max crown'), [21, 22], null, 3), byId('e.max crown'), 'emax'), shade: 'A2', lab_note: 'contact light' },
  { ...withMaterial(newItem(byId('Crown'), [17], null, 4), byId('Crown'), 'zr'), shade_later: true },
]
const SETTINGS = { ...PLAN_SETTINGS_DEFAULTS, planPayAllDiscountPct: 3 }
const CLOSED = ['2027-03-26', '2027-03-29']
let n = 0
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const BOARD: VisitBoard = (() => {
  const b = boardFromSplit(splitIntoVisits(ITEMS, LIST, SETTINGS, '2026-12-14', CLOSED), newId)
  return b.visits.reduce((x, v) => setVisit(x, v.id, { time: '10:00' }), b)
})()
const JOB_ITEMS = jobItemsOf(ITEMS, LIST)
const SCAN = BOARD.visits.find(v => v.kind === 'scan')!
const idOf = (name: string) => ITEMS.find(i => i.names.nimi === name)!.id
const rowsWith = (jobs: Record<string, string>) => BOARD.steps.map(s => ({
  id: s.id, org_id: 'org', plan_id: 'plan-1', item_id: s.itemId, step_no: s.stepNo, title: s.title, kind: s.kind, chair_min: s.chairMin,
  wait_days: s.waitDays, wait_lab: s.waitLab, plan_visit_id: s.visitId, bills: s.bills, job_id: jobs[s.itemId] ?? null,
}))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

const visitsHtml = (jobs: Parameters<typeof PlanVisits>[0]['jobs']) => {
  const option = { discount_pct: 5, discount_amount: null, items: ITEMS }
  return renderToStaticMarkup(<PlanVisits optionLabel="A" board={BOARD} items={ITEMS} closed={CLOSED}
    schedule={paymentSchedule(option, splitOf(BOARD), 'per_visit', 500, SETTINGS)} payMode="per_visit" instalmentMonths={null} payAllPct={3}
    allAtOnceTotal={2875.08} deposit={500} depositMoved={false} readOnly today="2026-12-11" newId={newId}
    onBoard={() => {}} onAutoSplit={() => {}} onPayMode={() => {}} onDeposit={() => {}} jobs={jobs} />)
}

describe('"Make jobs" on the accepted plan (step 9)', () => {
  it('offered at the scan visit only, while its lab work has no job', () => {
    const rows = rowsWith({})
    expect([...visitsToMakeJobs(BOARD, rows, JOB_ITEMS)]).toEqual([SCAN.id])
    const html = visitsHtml({ made: jobsByVisit(BOARD, rows, JOB_ITEMS) as Map<string, string[]>, makeAt: visitsToMakeJobs(BOARD, rows, JOB_ITEMS), onMake: () => {} })
    expect((html.match(/data-plan-make-jobs/g) ?? []).length).toBe(1)
    const scan = html.slice(html.indexOf(`data-plan-visit="${SCAN.seq}"`))
    expect(scan.indexOf('data-plan-make-jobs')).toBeLessThan(scan.indexOf('data-plan-visit="', 5))
    expect(html).not.toContain('data-plan-to-job')
  })

  it('once made, the visit shows "-> Job ..."; with every job made, no "Make jobs"', () => {
    const all = Object.fromEntries(JOB_ITEMS.filter(i => i.case_item).map(i => [i.id, i.made_by === 'partner' ? 'job-2' : 'job-1']))
    const rows = rowsWith(all)
    expect(visitsToMakeJobs(BOARD, rows, JOB_ITEMS).size).toBe(0)
    const made = jobsByVisit(BOARD, rows, JOB_ITEMS)
    expect(made.get(SCAN.id)?.sort()).toEqual(['job-1', 'job-2'])
    const codes = new Map([['job-1', '2026-0141'], ['job-2', '2026-0142']])
    const html = visitsHtml({ made: new Map([...made].map(([v, ids]) => [v, ids.map(id => codes.get(id) ?? '')])), makeAt: new Set(), onMake: () => {} })
    expect(text(html)).toContain(t('plan.toJob', { code: '2026-0141' }))
    expect(text(html)).toContain(t('plan.toJob', { code: '2026-0142' }))
    expect(html).not.toContain('data-plan-make-jobs')
    // Only the lab items with a job count; the extraction never has one.
    expect(linkedJobs(BOARD, rows, JOB_ITEMS, SCAN.id).has(idOf('Extraction'))).toBe(false)
  })

  it('the PlanVisitsStep offers it only for an accepted plan, to someone who may make plans and jobs', () => {
    const src = readFileSync(join(__dirname, 'PlanVisitsStep.tsx'), 'utf8')
    expect(src).toContain("const canMakeJobs = canWrite && draft.status === 'accepted' && perms.can('jobs.write')")
    expect(src).toContain('makeAt: canMakeJobs ? visitsToMakeJobs(board, stepRows, jobItems) : new Set<string>()')
  })
})

describe('the list of jobs at the scan visit', () => {
  const props = {
    visitSeq: 2, made: [], otherDraft: false, checked: new Set<number>(), canJoin: false,
    onCheck: () => {}, onJoin: () => {}, onSplit: () => {}, onOpen: () => {}, onClose: () => {},
    groups: [
      { lines: [{ name: 'Implant', teeth: [36], material: null, shade: null, shadeLater: false }, { name: 'Bridge', teeth: [35, 36, 37], material: 'Zirconia', shade: 'A2', shadeLater: false }],
        maker: t('plan.inHouse'), deadline: '2027-03-19', time: '17:00', note: null },
      { lines: [{ name: 'e.max crown', teeth: [21, 22], material: 'e.max layered', shade: 'A2', shadeLater: false }],
        maker: t('plan.partnerNamed', { name: 'Dentiks' }), deadline: '2027-03-25', time: '17:00', note: 'contact light' },
      { lines: [{ name: 'Crown', teeth: [17], material: 'Zirconia', shade: null, shadeLater: true }], maker: t('plan.inHouse'), deadline: '2027-03-19', time: '17:00', note: null },
    ],
  }

  it('the board\'s three jobs, each with its maker, its deadline and "Open in Add Job"; "Decide later" is chosen there', () => {
    const html = renderToStaticMarkup(<PlanJobsList {...props} />)
    const words = text(html)
    expect((html.match(/data-plan-job-group=/g) ?? []).length).toBe(3)
    expect((html.match(/data-plan-job-open/g) ?? []).length).toBe(3)
    expect((html.match(/data-plan-job-split/g) ?? []).length).toBe(1)
    expect((html.match(/data-plan-job-shade-later/g) ?? []).length).toBe(1)
    expect(words).toContain(t('plan.partnerNamed', { name: 'Dentiks' }))
    expect(words).toContain(t('plan.labNoteIs', { note: 'contact light' }))
    expect(words).toContain('17:00')
    expect(html).not.toContain('data-plan-jobs-other-draft')
    // Nothing about money in the list.
    expect(words).not.toMatch(/€/)
  })

  it('join needs two picked jobs of one maker; another job\'s draft in Add Job is said first', () => {
    expect(renderToStaticMarkup(<PlanJobsList {...props} />)).toMatch(/<button[^>]*disabled=""[^>]*data-plan-jobs-join/)
    const mixed = renderToStaticMarkup(<PlanJobsList {...props} checked={new Set([0, 1])} canJoin={false} />)
    expect(mixed).toContain('data-plan-jobs-cannot-join')
    const ok = renderToStaticMarkup(<PlanJobsList {...props} checked={new Set([0, 2])} canJoin />)
    expect(ok).not.toMatch(/<button[^>]*disabled=""[^>]*data-plan-jobs-join/)
    expect(renderToStaticMarkup(<PlanJobsList {...props} otherDraft />)).toContain('data-plan-jobs-other-draft')
  })

  it('the jobs made from the visit, with their numbers', () => {
    const html = renderToStaticMarkup(<PlanJobsList {...props} groups={[]} made={[{ code: '2026-0142', lines: props.groups[1].lines }]} />)
    expect(text(html)).toContain(t('plan.toJob', { code: '2026-0142' }))
    expect(html).toContain('data-plan-jobs-made')
  })
})

describe('the partner and the link (step 9)', () => {
  it('the partner pre-filled as lab work, partial as always, the stages and the partner\'s price left to the doctor', () => {
    const partners = [{ org_id: 'org-dentiks', status: 'active', roles: ['design' as const] }, { org_id: 'org-old', status: 'ended', roles: [] }]
    expect(shareFor('org-dentiks', partners)).toEqual({ partnerOrg: 'org-dentiks', caseType: 'lab_work', role: 'design', stages: [], consent: false, partnerPrice: null })
    expect(shareFor('org-old', partners)).toBeUndefined()
    expect(shareFor(null, partners)).toBeUndefined()
  })

  it('after Add Job made the plan\'s job: its id to the group\'s steps; another draft\'s job is not linked; a failure is said', async () => {
    const seed = { key: 'plan:plan-1:v2:e21', stepIds: ['e21:0', 'e21:1'] }
    const link = vi.fn(async () => {})
    expect(await linkAfterCreate({ seed, jobId: 'job-2', seedKey: seed.key, link })).toBeNull()
    expect(link).toHaveBeenCalledWith(['e21:0', 'e21:1'])
    link.mockClear()
    expect(await linkAfterCreate({ seed, jobId: 'job-3', seedKey: undefined, link })).toBe(t('plan.jobNotFromPlan'))
    expect(await linkAfterCreate({ seed, jobId: 'job-3', seedKey: 'plan:plan-1:v2:c17', link })).toBe(t('plan.jobNotFromPlan'))
    expect(link).not.toHaveBeenCalled()
    const fail = await linkAfterCreate({ seed, jobId: 'job-2', seedKey: seed.key, link: async () => { throw new Error('nope') } })
    expect(fail).toMatch(/nope/)
  })

  it('Add Job is opened with the plan\'s seed and the patient, never silently made', () => {
    const src = readFileSync(join(__dirname, 'PlanJobs.tsx'), 'utf8')
    for (const prop of ['initialCase={open.case}', 'requireShade={open.requireShade}', 'seedKey={open.key}', 'initialShare={shareFor(open.partnerOrg, partners)}',
      'initialPatient={{ name: patient.nimi, patientId: patient.id }}', 'afterCreate={afterCreate}']) expect(src).toContain(prop)
    expect(src).not.toMatch(/useCreateWorkflowJob|\.rpc\(|shareJob\(/)
  })
})

describe('the patient card (step 10)', () => {
  const plan = (id: string, status: string, created: string, more: Record<string, unknown> = {}) => ({
    id, org_id: 'org', patient_id: 'p1', version: 1, previous_id: null, status, title: null, doctor_id: null, language: 'en',
    prices_valid_until: null, chosen_option_id: null, deposit: null, deposit_invoice_id: null, created_at: created, updated_at: created, ...more,
  }) as never
  const option = (id: string, planId: string, label: string) => ({ id, org_id: 'org', plan_id: planId, label, title: null, subtitle: null,
    doctor_recommends: false, discount_pct: null, discount_amount: null, sort: label.charCodeAt(0) })
  const rowOf = (i: typeof ITEMS[number], optionId: string, planId: string) => ({ ...i, org_id: 'org', plan_id: planId, option_id: optionId }) as never

  it('"Show plan" picks the accepted plan\'s chosen option, else the latest open plan; never a cancelled or replaced one', () => {
    const data = {
      plans: [plan('new', 'draft', '2026-12-02'), plan('acc', 'accepted', '2026-11-01', { chosen_option_id: 'acc-B' }), plan('old', 'replaced', '2026-10-01')],
      options: [option('acc-A', 'acc', 'A'), option('acc-B', 'acc', 'B'), option('new-A', 'new', 'A'), option('old-A', 'old', 'A')],
      items: [rowOf(ITEMS[0], 'acc-A', 'acc'), rowOf(ITEMS[3], 'acc-B', 'acc'), rowOf(ITEMS[4], 'new-A', 'new'), rowOf(ITEMS[2], 'old-A', 'old')],
    }
    expect(planToShow(data)?.option.id).toBe('acc-B')
    const noAccepted = { ...data, plans: data.plans.filter((p: { id: string }) => p.id !== 'acc') }
    expect(planToShow(noAccepted)?.plan.id).toBe('new')
    expect(planToShow({ ...data, plans: [plan('c', 'cancelled', '2026-12-01')], options: [option('c-A', 'c', 'A')], items: [rowOf(ITEMS[0], 'c-A', 'c')] })).toBeNull()
    expect(planToShow(undefined)).toBeNull()
  })

  const shown = shownPlanOf({
    plans: [plan('acc', 'accepted', '2026-11-01', { chosen_option_id: 'acc-A' })],
    options: [option('acc-A', 'acc', 'A')],
    items: ITEMS.map(i => rowOf(i, 'acc-A', 'acc')),
  }, LIST)!
  const patient = { id: 'p1', nimi: 'Anna Tamm' } as never
  const mouth = (more: Record<string, unknown>) => renderToStaticMarkup(
    <PatientMouthTab patient={patient} patientJobs={[] as Job[]} orderRefs={new Map()} onJobClick={() => {}} onError={() => {}} {...more} />)

  it('Mouth & history: "Show plan" draws the plan dashed over today, with the extraction cross; off, the map is today\'s alone', () => {
    const on = mouth({ plan: shown, initialShowPlan: true })
    expect(on).toContain('data-show-plan')
    expect(on).toContain('data-plan-mark="extraction"')
    expect(on).toContain('data-plan-mark="implant"')
    expect(text(on)).toContain(t('plan.shownPlan', { n: 1, label: 'A', status: t('plan.statusAccepted') }))
    const off = mouth({ plan: shown })
    expect(off).toContain('data-show-plan')
    expect(off).not.toContain('data-plan-mark')
    // Without treatment plans (or without a plan): no button, the map as before.
    const none = mouth({})
    expect(none).not.toContain('data-show-plan')
    expect(none).toBe(mouth({ plan: null }))
  })

  it('"Plan on 21" on a tooth\'s card only when given (treatment_plans.write, the module, the clinical side)', () => {
    const card = (onPlanTooth?: (t: number[]) => void) => renderToStaticMarkup(<ToothCard tooth={21} entries={[]} kind={null} mark={null}
      patientId="p1" orderRefs={new Map()} onJobClick={() => {}} onError={() => {}} onPlanTooth={onPlanTooth} />)
    expect(card(() => {})).toContain('data-plan-on-tooth')
    expect(text(card(() => {}))).toContain(t('plan.planOnTooth', { n: 21 }))
    expect(card()).not.toContain('data-plan-on-tooth')
    const profile = readFileSync(join(__dirname, '../Patients/PatientProfile.tsx'), 'utf8')
    expect(profile).toContain('onPlanTooth={plans.write ? teeth => setBuilder({ planId: null, teeth }) : undefined}')
    expect(profile).toContain('plan={plans.on ? shownPlan : null}')
    expect(profile).toContain('const shownPlan = useShownPlan(patient.id, plans.on)')
  })

  it('the builder opens with the tooth picked, waiting for the doctor\'s treatment: nothing is chosen for them', () => {
    const src = readFileSync(join(__dirname, 'PlanBuilder.tsx'), 'utf8')
    expect(src).toContain("const [picked, setPicked] = useState<number[]>(() => (planId ? [] : [...(initialTeeth ?? [])]))")
    expect(src).toContain('selection={item?.teeth ?? picked}')
  })

  it('the draft rows of a saved plan are read the same way as the builder reads them', () => {
    const d = draftFromRows(plan('acc', 'accepted', '2026-11-01') as never, [option('acc-A', 'acc', 'A')], ITEMS.map(i => rowOf(i, 'acc-A', 'acc')))
    expect(d.options[0].items.map(i => i.id)).toEqual(shown.option.items.map(i => i.id))
  })
})

describe('the words (14) of release 4', () => {
  it('no new plan text says what Wivo must never say', () => {
    for (const cat of [en, et, ru] as Record<string, unknown>[]) {
      for (const [k, v] of Object.entries(cat)) {
        if (!k.startsWith('plan.') || typeof v !== 'string') continue
        expect(forbiddenWords(v), `${k}: ${v}`).toEqual([])
      }
    }
  })
})
