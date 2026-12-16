import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  freeStepLine, freeStepOf, givableBack, isAlreadyTaken, freeStepColumns, filterFreeSteps, freeStepCounts, freeStepView, stepBoxActions, takeLabel,
  type FreeStep,
} from './freeSteps'
import type { Job } from '../types/job'
import { describeError } from '../components/Patients/errors'
import { t } from './i18n'
import type { FlowNode } from '@shared/workflow/flow'

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('free steps (sql/213)', () => {
  it('reads a row of free_job_steps', () => {
    expect(freeStepOf({
      stage_id: 's', job_id: 'j', job_code: 'FUL-1', stage_key: 'printimine', teeth: 4, ready: true,
      my_pay: '40.00', requested_by: null, to_answer: false, stage_position: 3, item_ids: ['a'],
    })).toEqual({
      stageId: 's', jobId: 'j', jobCode: 'FUL-1', stageKey: 'printimine', position: 3, itemIds: ['a'], teeth: 4, ready: true,
      myPay: 40, requestedBy: null, toAnswer: false,
    })
    expect(freeStepOf({ stage_id: 's', job_id: 'j', job_code: null, stage_key: 'k', teeth: null, ready: false, my_pay: null, requested_by: 'p', to_answer: true }))
      .toMatchObject({ teeth: 0, myPay: null, requestedBy: 'p', toAnswer: true })
  })

  it('shows my pay before I take it: the step, its teeth, my pay', () => {
    const line = freeStepLine({ teeth: 4, myPay: 40 }, 'Printimine')
    expect(line.startsWith(`Printimine · ${t('freeSteps.teeth', { n: 4 })} · `)).toBe(true)
    expect(line).toMatch(/40/)
    expect(freeStepLine({ teeth: 1, myPay: null }, 'Disain')).toBe(`Disain · ${t('freeSteps.oneTooth')}`)
    expect(freeStepLine({ teeth: 0, myPay: null }, 'QC')).toBe('QC')
  })

  it('gives back only my own step, alone on it, not started', () => {
    const n = (over: Partial<FlowNode>): FlowNode => ({ id: 'x', stageKey: 'k', itemIds: [], people: ['me'], skipped: false, position: 0, ...over })
    const nodes = [
      n({ id: 'a' }),
      n({ id: 'b', startedAt: '2026-12-11T10:00:00Z' }),
      n({ id: 'c', doneAt: '2026-12-11T10:00:00Z' }),
      n({ id: 'd', people: ['me', 'other'] }),
      n({ id: 'e', people: ['other'] }),
      n({ id: 'f', skipped: true }),
    ]
    expect(givableBack(nodes, 'me').map(x => x.id)).toEqual(['a'])
    expect(givableBack(nodes, '')).toEqual([])
  })

  it('the job page\'s step boxes: Take on a free step, Give back on mine, never on the final Done step, once per step row', () => {
    const n = (over: Partial<FlowNode>): FlowNode => ({ id: 'x', stageKey: 'k', itemIds: [], people: [], skipped: false, position: 0, ...over })
    const free = (stageId: string, stageKey: string): FreeStep => ({
      stageId, jobId: 'j', jobCode: 'FUL-1', stageKey, position: 0, itemIds: [], teeth: 1, ready: true, myPay: 40, requestedBy: null, toAnswer: false,
    })
    const nodes = [
      n({ id: 'a', rowId: 'ra', stageKey: 'disain' }),
      n({ id: 'a2', rowId: 'ra', stageKey: 'disain' }),
      n({ id: 'b', rowId: 'rb', stageKey: 'glasuur', people: ['me'] }),
      n({ id: 'c', rowId: 'rc', stageKey: 'valmis', people: ['me'] }),
      n({ id: 'd', rowId: 'rd', stageKey: 'valmis' }),
      n({ id: 'e', rowId: 're', stageKey: 'freesimine', people: ['other'] }),
    ]
    const got = stepBoxActions(nodes, [free('ra', 'disain'), free('rd', 'valmis')], 'me', 'valmis')
    expect([...got.keys()]).toEqual(['a', 'b'])
    expect(got.get('a')).toMatchObject({ kind: 'free', step: { stageId: 'ra' } })
    expect(got.get('b')).toEqual({ kind: 'held' })
    expect(stepBoxActions(nodes, [], '', 'valmis').size).toBe(0)
  })

  it('someone faster: "already taken", as a plain sentence', () => {
    const e = { code: 'WV005', message: 'This step is already taken' }
    expect(isAlreadyTaken(e)).toBe(true)
    expect(isAlreadyTaken({ code: '42501' })).toBe(false)
    expect(describeError(e)).toBe(t('freeSteps.alreadyTaken'))
  })

  it('is offered on the board (its own mode), a board card (a chip, no take button), the phone\'s Today and Free steps and the job page', () => {
    const board = src('components/Board/Board.tsx')
    // The 2026 look: a view of the Jobs page, with its count (JobsHeader).
    expect(board).toContain("const freeMode = mode === 'free'")
    expect(src('components/Board/JobsHeader.tsx')).toContain("key === 'free' ? { count: free, data: 'free-steps' }")
    expect(board).toContain('<FreeStepsBoard ')
    expect(board).toContain('<FreeStepsOpen.Provider value={openFree}>')
    const card = src('components/Board/JobCard.tsx')
    expect(card).toContain('<FreeStepsChip jobId={job.id} />')
    expect(card).not.toContain('FreeStepsList')
    expect(src('mobile/MobileFreeSteps.tsx')).toContain('<FreeStepsList jobs={jobs} onOpenJob={onOpen}')
    expect(src('mobile/MobileToday.tsx')).toContain('data-phone-free')
    // The job page: in the step boxes, no row of cards above the drawing (Kevin, 12 Dec).
    const steps = src('components/JobDetail/JobSteps.tsx')
    expect(steps).toContain('useJobStepActions({')
    expect(steps.match(/extra=\{editing \? undefined : take\.extra\}/g)).toHaveLength(2)
    expect(steps).not.toContain('JobFreeSteps')
    expect(src('components/flow/FreeSteps.tsx')).not.toMatch(/HeldStepCard|JobFreeStepCard|export function JobFreeSteps/)
    expect(src('components/SettingsPage.tsx')).toContain('<StepTakingCard canEdit={canEditClinic} />')
    // A board card's chip opens no realtime channel of its own.
    expect(src('components/flow/FreeSteps.tsx')).toContain('useFreeSteps({ live: false })')
  })

  it('the bell names the three new notices', () => {
    const bell = src('components/NotificationBell.tsx')
    for (const k of ['step_free', 'step_take_request', 'step_take_answer']) expect(bell).toContain(`n.kind === '${k}'`)
  })
})

// Kevin's hand test, 12 Dec: in Free steps a job card listed all its free
// steps, each with a full "Take this step" button; unreadable. Now: one card
// per step, in its step's column.
describe('the Free steps board', () => {
  const step = (o: Partial<FreeStep>): FreeStep => ({
    stageId: 's', jobId: 'j1', jobCode: 'FUL-26-0140', stageKey: 'printimine', position: 2, itemIds: null, teeth: 4,
    ready: true, myPay: 8, requestedBy: null, toAnswer: false, ...o,
  })
  const STEPS = [
    step({ stageId: 'a', stageKey: 'glasuur', ready: false, myPay: null }),
    step({ stageId: 'b', stageKey: 'printimine' }),
    step({ stageId: 'c', stageKey: 'disain', jobId: 'j2', myPay: 0 }),
    step({ stageId: 'd', stageKey: 'printimine', jobId: 'j2', ready: false }),
    step({ stageId: 'e', stageKey: 'muu' }),
  ]

  it('a column per kind of step, in the clinic\'s order; each free step its own card in its own column', () => {
    expect(freeStepColumns(STEPS, ['disain', 'printimine', 'glasuur', 'valmis']).map(c => [c.stageKey, c.steps.map(s => s.stageId)])).toEqual([
      ['disain', ['c']], ['printimine', ['b', 'd']], ['glasuur', ['a']], ['muu', ['e']],
    ])
  })

  it('filters: all, ready now, later; only the steps that pay me; one job (its card\'s chip)', () => {
    expect(freeStepCounts(STEPS, { onlyMyRate: false })).toEqual({ all: 5, ready: 3, later: 2 })
    expect(filterFreeSteps(STEPS, { filter: 'later', onlyMyRate: false }).map(s => s.stageId)).toEqual(['a', 'd'])
    // No rate, or a rate of 0: not "with my rate".
    expect(freeStepCounts(STEPS, { onlyMyRate: true })).toEqual({ all: 3, ready: 2, later: 1 })
    expect(filterFreeSteps(STEPS, { filter: 'all', onlyMyRate: false, jobId: 'j2' }).map(s => s.stageId)).toEqual(['c', 'd'])
  })

  const job = (o: Partial<Job> = {}): Job => ({
    id: 'j1', job_code: 'FUL-26-0140', status: 'disain', patsient: 'Mari Maasikas', valmis_aeg: '2026-12-20T12:00:00',
    work_items: [{ id: 'a', too: 'Kroon', hambad: '11,21' }, { id: 'b', too: 'Sild', hambad: '13, 14,15' }],
    revisions: [], ...o,
  } as Job)
  const label = (k: string) => ({ disain: 'Disain', printimine: 'Printimine', glasuur: 'Glasuur' } as Record<string, string>)[k] ?? k
  const opts = { doneStageKey: 'valmis', stageLabel: label, today: '2026-12-12' }

  it('the card: patient, my pay, code, work type and teeth of the step\'s items, ready now, due date', () => {
    expect(freeStepView(step({ itemIds: ['b'] }), job(), undefined, opts)).toEqual({
      patient: 'Mari Maasikas', code: 'FUL-26-0140', revision: null, workType: 'Sild', teeth: ['13', '14', '15'],
      pay: expect.stringMatching(/8/), ready: true, after: null, due: '2026-12-20', overdue: false,
    })
  })

  it('later: after the step before it on its items (not one on other items, not a done one); its own due date, overdue', () => {
    const rows = [
      { id: 'r1', stageKey: 'disain', position: 1, itemIds: ['a', 'b'], people: [], skipped: false, doneAt: null },
      { id: 'r2', stageKey: 'printimine', position: 2, itemIds: ['b'], people: [], skipped: false, doneAt: '2026-12-11T09:00:00Z' },
      { id: 'r3', stageKey: 'freesimine', position: 3, itemIds: ['a'], people: [], skipped: false, doneAt: null },
      { id: 's', stageKey: 'glasuur', position: 4, itemIds: ['b'], people: [], skipped: false, doneAt: null, dueAt: '2026-12-10T15:00:00Z' },
    ]
    const v = freeStepView(step({ stageKey: 'glasuur', position: 4, itemIds: ['b'], ready: false }), job(), rows, opts)
    expect([v.after, v.due, v.overdue]).toEqual(['Disain', '2026-12-10', true])
    // Without the rows: the step the job is at now.
    expect(freeStepView(step({ ready: false }), job({ status: 'disain' }), undefined, opts).after).toBe('Disain')
  })

  it('a remake\'s step: "Revision #n"; no rate: no pay; a job I may not read: its code only, never a patient', () => {
    const rev = { id: 'r', ts: '', note: '', status: 'printimine', redo_steps: ['printimine', 'glasuur'] }
    const done = { id: 'r0', ts: '', note: '', status: 'valmis' }
    const v = freeStepView(step({ myPay: null }), job({ revisions: [done, rev] as Job['revisions'] }), undefined, opts)
    expect([v.revision, v.pay]).toEqual([2, null])
    expect(freeStepView(step({ stageKey: 'disain' }), job({ revisions: [done, rev] as Job['revisions'] }), undefined, opts).revision).toBeNull()
    const unknown = freeStepView(step({}), undefined, undefined, opts)
    expect([unknown.patient, unknown.code, unknown.teeth, unknown.workType]).toEqual([null, 'FUL-26-0140', [], ''])
  })

  it('the hand button says what it does; with the owner\'s OK, that it asks', () => {
    expect(takeLabel('Printimine', 'FUL-26-0140', false)).toBe(t('freeSteps.takeOn', { step: 'Printimine', code: 'FUL-26-0140' }))
    expect(takeLabel('Printimine', 'FUL-26-0140', true)).toBe(t('freeSteps.askOn', { step: 'Printimine', code: 'FUL-26-0140' }))
  })
})
