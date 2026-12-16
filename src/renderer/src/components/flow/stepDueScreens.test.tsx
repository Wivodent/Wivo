/**
 * A due date per step (sql/190) on screen: the flow on the job page (each
 * node's date, in red with "Overdue" once passed and not done, nothing on a
 * done or skipped step), the phone's list, the node editor's date (proposed
 * or set by hand, "Use the proposed date"), Add Job's step 3 opening the date
 * alone, the board card's current step date, and the estimate's line for the
 * steps past their due date.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { FlowNode, FlowSteps } from '@shared/workflow/flow'
import type { ReadyEstimate } from '@shared/schedule/readyEstimate'
import { t } from '@/lib/i18n'

vi.mock('@/context/PipelineContext', () => ({
  usePipeline: () => ({
    stages: [{ key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }, { key: 'valmis', label: 'Done' }],
    stageMap: { disain: { label: 'Design' }, freesimine: { label: 'Milling' }, valmis: { label: 'Done' } },
    doneStageKey: 'valmis',
  }),
}))
vi.mock('../../context/PipelineContext', () => ({
  usePipeline: () => ({
    stages: [{ key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }, { key: 'valmis', label: 'Done' }],
    stageMap: { disain: { label: 'Design' }, freesimine: { label: 'Milling' }, valmis: { label: 'Done' } },
    doneStageKey: 'valmis',
  }),
}))
vi.mock('../../stores/useSettings', () => ({ useWorkTypes: () => ({ hex: () => '#3366cc', types: [] }), useSettings: () => ({ settings: {} }) }))
vi.mock('../../hooks/useInvoices', () => ({ usePayments: () => ({ data: [] }), useInvoices: () => ({ data: [] }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => false, isOwner: true, isOrgAdmin: false }) }))
vi.mock('../../hooks/usePartners', () => ({ useOpenQuestions: () => ({ data: new Map() }) }))
vi.mock('../../hooks/useJobActivity', () => ({ useJobActivity: () => new Map() }))
vi.mock('../JobDetail/OptionDoers', () => ({ OptionDoers: () => null }))
vi.mock('./FreeSteps', () => ({ FreeStepsList: () => null, FreeStepsChip: () => null, FreeStepsModeButton: () => null }))
vi.mock('framer-motion', () => ({ motion: { div: ({ children, className }: { children: unknown; className?: string }) => <div className={className}>{children as never}</div> } }))

const { FlowGraph, FlowList } = await import('./FlowGraph')
const { FlowNodeEditor } = await import('./FlowNodeEditor')
const { StepDueChip, stepDueDate, stepDueShort } = await import('./StepDue')
const { JobCard, cardWarning } = await import('../Board/JobCard')
const { dueDay } = await import('../ui/DueLine')
const { ReadyEstimateText } = await import('../JobDetail/ReadyEstimate')

const NOW = new Date(2030, 0, 8, 12, 0)
const iso = (day: number, hour: number) => new Date(2030, 0, day, hour, 0).toISOString()
const labels = {
  stage: (k: string) => ({ label: ({ disain: 'Design', freesimine: 'Milling', valmis: 'Done' } as Record<string, string>)[k] ?? k, icon: null }),
  person: (id: string) => ({ name: id === 'mari' ? 'Mari' : 'Jaan', named: true }),
}
const items = [{ id: 'a', color: '#3366cc', label: 'Crown 11' }, { id: 'b', color: '#cc6633', label: 'Veneer 21' }]
const NODES: FlowNode[] = [
  { id: 'n1', stageKey: 'disain', itemIds: ['a'], people: ['mari'], skipped: false, position: 0, doneAt: iso(7, 10), dueAt: iso(7, 9) },
  { id: 'n2', stageKey: 'freesimine', itemIds: ['a'], people: ['jaan'], skipped: false, position: 1, dueAt: iso(8, 10) },
  { id: 'n3', stageKey: 'disain', itemIds: ['b'], people: ['mari'], skipped: false, position: 2, dueAt: iso(9, 15), dueManual: true },
  { id: 'n4', stageKey: 'valmis', itemIds: ['a', 'b'], people: [], skipped: false, position: 3, dueAt: iso(10, 17) },
]
const states = new Map([['n1', 'done'], ['n2', 'now'], ['n3', 'now'], ['n4', 'waiting']] as const)
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length

describe('the flow shows each step\'s due date', () => {
  it('the job page: overdue in red with the word, due plain, none on a done step', () => {
    const html = renderToStaticMarkup(<FlowGraph nodes={NODES} items={items} labels={labels} states={states} now={NOW} />)
    expect(count(html, /data-step-due="overdue"/g)).toBe(1)
    expect(count(html, /data-step-due="due"/g)).toBe(2)
    const s = text(html)
    expect(s).toContain(t('stepDue.overdue', { date: stepDueShort(iso(8, 10)) }))
    expect(s).toContain(t('stepDue.due', { date: stepDueShort(iso(9, 15)) }))
    expect(s).not.toContain(stepDueShort(iso(7, 9)))
    expect(html).toMatch(/data-step-due="overdue"[^>]*class="[^"]*text-red-700/)
    // The whole date on hover, and a date set by hand says so.
    expect(html).toContain(t('stepDue.due', { date: stepDueDate(iso(9, 15)) }))
    expect(html).toContain(t('stepDue.byHand').replace(/'/g, '&#x27;'))
  })

  it('no date anywhere: no date line (a node is as tall as what it holds: before it is measured, the usual height)', () => {
    const plain = NODES.map(n => ({ ...n, dueAt: null }))
    const html = renderToStaticMarkup(<FlowGraph nodes={plain} items={items} labels={labels} states={states} now={NOW} />)
    expect(html).not.toContain('data-step-due')
    expect(html).toContain('height:112px')
  })

  it('the phone\'s list: the same dates, thumb-sized', () => {
    const html = renderToStaticMarkup(<FlowList nodes={NODES} items={items} labels={labels} states={states} now={NOW} />)
    expect(count(html, /data-step-due="overdue"/g)).toBe(1)
    expect(count(html, /data-step-due="due"/g)).toBe(2)
    expect(text(html)).toContain(t('stepDue.overdue', { date: stepDueShort(iso(8, 10)) }))
  })
})

describe('the node editor\'s date', () => {
  const steps: FlowSteps = { a: { type: 'x', steps: [{ key: 'freesimine', people: [] }] }, b: { type: 'y', steps: [{ key: 'disain', people: [] }] } }
  const editor = (node: FlowNode, due: { proposed: string | null; only?: boolean }) => renderToStaticMarkup(
    <FlowNodeEditor node={node} nodes={NODES} steps={steps} items={items} labels={labels} people={[]} stageKeys={['disain', 'freesimine']}
      at={null} onChange={() => {}} onClose={() => {}} due={due} />)

  it('a proposed date: its fields, and that it moves with the job\'s due date', () => {
    const html = editor(NODES[1], { proposed: iso(8, 10) })
    expect(html).toContain('data-due-editor')
    expect(html).toContain('value="2030-01-08"')
    expect(html).toContain('value="10:00"')
    expect(text(html)).toContain(t('stepDue.proposed'))
    expect(text(html)).not.toContain(t('stepDue.useProposed', { date: stepDueDate(iso(8, 10)) }))
  })

  it('a date set by hand: says so, and offers the proposed one back', () => {
    const s = text(editor(NODES[2], { proposed: iso(9, 11) }))
    expect(s).toContain(t('stepDue.byHand'))
    expect(s).toContain(t('stepDue.useProposed', { date: stepDueDate(iso(9, 11)) }))
  })

  it('Add Job\'s step 3: the date alone, no doer or steps', () => {
    const html = editor(NODES[1], { proposed: iso(8, 10), only: true })
    expect(html).toContain('data-due-editor')
    expect(text(html)).not.toContain(t('flow.doer'))
    expect(text(html)).not.toContain(t('flow.addAfter'))
  })

  it('without a job due date: nothing proposed, a date may still be set by hand', () => {
    expect(text(editor({ ...NODES[1], dueAt: null }, { proposed: null }))).toContain(t('stepDue.noJobDue'))
  })
})

describe('the board card and the phone row', () => {
  it('the current step\'s date: plain, then red and "overdue" once passed', () => {
    const later = new Date(Date.now() + 2 * 86_400_000).toISOString()
    const earlier = new Date(Date.now() - 3_600_000).toISOString()
    const due = renderToStaticMarkup(<StepDueChip step="Milling" at={later} now={new Date()} />)
    expect(due).toContain('data-step-due="due"')
    expect(text(due)).toContain(t('stepDue.card', { step: 'Milling', date: stepDueDate(later) }))
    const over = renderToStaticMarkup(<StepDueChip step="Milling" at={earlier} now={new Date()} />)
    expect(over).toContain('data-step-due="overdue"')
    expect(over).toContain('text-red-700')
    expect(text(over)).toContain(t('stepDue.cardOverdue', { step: 'Milling', date: stepDueDate(earlier) }))
  })

  it('the job card carries it', () => {
    const job = { id: 'j1', patsient: 'P', job_code: 'RIG-1', status: 'freesimine', too: 'Kroon', hambad: '11', work_items: [], revisions: [],
      valmis_aeg: null, hind: null } as never
    const html = renderToStaticMarkup(<JobCard job={job} onClick={() => {}} stepDue={{ stageKey: 'freesimine', at: new Date(Date.now() - 3_600_000).toISOString() }} />)
    expect(html).toContain('data-step-due="overdue"')
    expect(text(html)).toContain('Milling')
    expect(renderToStaticMarkup(<JobCard job={job} onClick={() => {}} />)).not.toContain('data-step-due')
  })
})

describe('a job card shows one warning at most (2.6.1)', () => {
  const past = new Date(Date.now() - 3 * 86_400_000).toISOString()
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString()
  const card = (due: string | null, step: string | null, lateDays: number, status = 'freesimine') => renderToStaticMarkup(
    <JobCard job={{ id: 'j1', patsient: 'P', job_code: 'RIG-1', status, too: 'Kroon', hambad: '11', work_items: [], revisions: [], valmis_aeg: due, hind: null } as never}
      onClick={() => {}} lateDays={lateDays} stepDue={step ? { stageKey: 'freesimine', at: step } : null} />)
  const warnings = (html: string) => [
    ...(html.includes('data-due="overdue"') ? ['job'] : []),
    ...(html.includes('data-step-due="overdue"') ? ['step'] : []),
    ...(html.includes('data-ready-late') ? ['estimate'] : []),
  ]

  it('the job is overdue and so is its step: one line, naming the step', () => {
    const html = card(past, past, 2)
    expect(warnings(html)).toEqual(['job'])
    expect(html).not.toContain('data-step-due')
    expect(text(html)).toContain(t('jobCard.overdueStep', { date: dueDay(new Date(past)), step: 'Milling' }))
  })

  it('the job is overdue and no step is: the job\'s line alone, without a step', () => {
    const html = card(past, soon, 2)
    expect(warnings(html)).toEqual(['job'])
    expect(text(html)).toContain(t('jobCard.overdue', { date: dueDay(new Date(past)) }))
    expect(text(html)).not.toContain(t('jobCard.overdueStep', { date: dueDay(new Date(past)), step: 'Milling' }))
    // Its step's date is still on the card, not as a warning.
    expect(html).toContain('data-step-due="due"')
  })

  it('a step is overdue before the job is: the step, and no estimate', () => {
    expect(warnings(card(soon, past, 2))).toEqual(['step'])
    expect(warnings(card(null, past, 2))).toEqual(['step'])
  })

  it('nothing overdue yet: the estimate', () => {
    expect(warnings(card(soon, soon, 2))).toEqual(['estimate'])
    expect(warnings(card(soon, null, 2))).toEqual(['estimate'])
    expect(warnings(card(soon, soon, 0))).toEqual([])
  })

  it('a finished job: none', () => {
    expect(cardWarning({ isDone: true, jobDue: past, stepDueAt: past, lateDays: 2 }, new Date())).toBeNull()
    expect(warnings(card(past, null, 2, 'valmis'))).toEqual([])
  })
})

describe('the estimate', () => {
  const est = (o: Partial<ReadyEstimate>): ReadyEstimate => ({
    job_id: 'j', estimate_at: '2030-01-10T10:00:00', latest_at: null, due_at: '2030-01-09T16:00:00', open_steps: 2,
    from_work: 0, from_lead: 0, from_usual: 0, unknown_steps: 0, calendar_hours: false, from_due: 2, overdue_steps: 1, ...o,
  })
  it('says how many steps are past their due date, and what the date rests on', () => {
    const html = renderToStaticMarkup(<ReadyEstimateText estimate={est({})} />)
    expect(html).toContain('data-ready-overdue')
    expect(text(html)).toContain(t('readyEstimate.overdue', { n: 1 }))
    expect(text(html)).toContain(t('readyEstimate.fromDue', { n: 2 }))
    expect(html).toContain('data-ready-late')
    expect(renderToStaticMarkup(<ReadyEstimateText estimate={est({ overdue_steps: 0 })} />)).not.toContain('data-ready-overdue')
  })
})
