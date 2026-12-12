/**
 * A shared framework changed on an existing job, in Edit job
 * (docs/PLAN-FRAMEWORK.md §8, §9.3): which bars an edit changes, the warning
 * when the bar's own steps are done and its two answers, the price line
 * (offered, never applied) and the invoiced cases, the older-build damage and
 * [Fix the bar], and the round trip (a job with a bar opened and saved
 * unchanged writes nothing; untick writes the bar and nothing else).
 */
import { describe, it, expect } from 'vitest'
import { removeBar, setBarItems, settleFrameworks, updateItem, type CaseState } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'
import type { PriceBook } from '@shared/pricing/priceBook'
import type { FlowNode } from '@shared/workflow/flow'
import { newJobStateFrom, wizardFieldsFromCase } from '@shared/wizard'
import type { Job } from '@/types/job'
import { t } from '@/lib/i18n'
import { EDIT_JOBS } from '@/dev/previewEditJobs'
import { unbilledCandidates } from '@/lib/invoiceCandidates'
import { settleEdit } from '../NewJobWizard/case/useCaseEditor'
import { formFromJob, jobEditChanges, startCaseOf, type EditStart } from './jobEdit'
import {
  barChanges, barOwnNodes, barPrice, barPriceChanges, differenceRevision, doneBarAsk, jobInvoice, newBarInstead, oldBuildProblems, oldBuildText,
  priceDifference,
} from './frameworkEdit'

const TYPES = [
  ...DEFAULT_WORK_TYPES,
  { nimi: 'Titanium bar', hex: '#555', raam: true, raamValik: 'metal-bar', hind: 120, hinnaTyyp: 'hammas' },
  { nimi: 'PEEK bar', hex: '#666', raam: true, hind: 650 },
] as WorkType[]
const BOOK: PriceBook = { workTypes: TYPES, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, options: [] }
const JOB = EDIT_JOBS.framework

function open(job: Job = JOB): EditStart & { editing: CaseState } {
  const form = formFromJob(job, () => 'rev-legacy')
  const kase = startCaseOf(job, TYPES)
  return { row: job, form, kase, editing: newJobStateFrom({ case: kase }).case! }
}
const commit = (prev: CaseState, next: CaseState) => settleEdit(prev, wizardFieldsFromCase(prev).designByType, next)
const save = (s: EditStart, kase: CaseState) => jobEditChanges({ start: s, form: s.form, kase, doneStageKey: 'valmis', today: '2026-12-03' })

/** The job's steps: the bar's design and milling (its own), then layering shared with its items. */
const node = (id: string, stageKey: string, itemIds: string[], position: number, done?: { at: string; by: string }): FlowNode => ({
  id, rowId: id, group: id, stageKey, itemIds, people: ['p1'], skipped: false, position,
  ...(done ? { doneAt: done.at, doneBy: done.by } : {}),
})
const NODES = [
  node('n1', 'disain', ['it-fw1'], 0, { at: '2026-12-01T10:00:00Z', by: 'p1' }),
  node('n2', 'disain', ['it-fw2'], 1, { at: '2026-12-01T10:00:00Z', by: 'p1' }),
  node('n3', 'disain', ['it-fw3'], 2, { at: '2026-12-01T11:00:00Z', by: 'p1' }),
  node('n4', 'freesimine', ['it-fw3'], 3, { at: '2026-12-02T09:00:00Z', by: 'p3' }),
  node('n5', 'kihtimine', ['it-fw1', 'it-fw2', 'it-fw3'], 4),
  node('n6', 'valmis', ['it-fw1', 'it-fw2', 'it-fw3'], 5),
]

describe('which bars an edit changes (§8.1)', () => {
  it('nothing changed, or an item\'s note: none', () => {
    const s = open()
    expect(barChanges(s.kase, s.editing)).toEqual([])
    expect(barChanges(s.kase, updateItem(s.editing, 'it-fw2', { note: 'x' }))).toEqual([])
  })
  it('untick, a tooth added to an item on it, its type, the bar removed', () => {
    const s = open()
    expect(barChanges(s.kase, commit(s.editing, setBarItems(s.editing, 'it-fw3', ['it-fw1'])))[0]).toMatchObject({ barId: 'it-fw3', kind: 'changed' })
    expect(barChanges(s.kase, commit(s.editing, updateItem(s.editing, 'it-fw2', { hambad: '12,11,21' }))).map(c => c.kind)).toEqual(['changed'])
    expect(barChanges(s.kase, updateItem(s.editing, 'it-fw3', { too: 'PEEK bar' })).map(c => c.kind)).toEqual(['changed'])
    expect(barChanges(s.kase, removeBar(s.editing, 'it-fw3'))).toMatchObject([{ kind: 'removed', after: null }])
  })
})

describe('the bar is already milled (§8.2)', () => {
  it('its own steps are the nodes with the bar and none of its items', () => {
    expect(barOwnNodes(NODES, 'it-fw3', ['it-fw1', 'it-fw2']).map(n => n.id)).toEqual(['n3', 'n4'])
  })
  it('a change of a bar whose own steps are done asks, naming the last done one (Milling, by whom)', () => {
    const s = open()
    const next = commit(s.editing, setBarItems(s.editing, 'it-fw3', ['it-fw1']))
    const ask = doneBarAsk(s.kase, next, NODES)
    expect(ask?.change.barId).toBe('it-fw3')
    expect(ask?.node).toMatchObject({ id: 'n4', stageKey: 'freesimine', doneBy: 'p3' })
  })
  it('not asked: nothing changed about the bar; its own steps not done yet; already answered in this edit; a job without its own nodes', () => {
    const s = open()
    expect(doneBarAsk(s.kase, updateItem(s.editing, 'it-fw2', { note: 'x' }), NODES)).toBeNull()
    const next = commit(s.editing, setBarItems(s.editing, 'it-fw3', ['it-fw1']))
    const notDone = NODES.map(n => ({ ...n, doneAt: null, doneBy: null }))
    expect(doneBarAsk(s.kase, next, notDone)).toBeNull()
    expect(doneBarAsk(s.kase, next, NODES, new Set(['it-fw3']))).toBeNull()
    // A job made before the flow: its steps cover every item, so the bar has no steps of its own.
    const line = NODES.map(n => ({ ...n, itemIds: ['it-fw1', 'it-fw2', 'it-fw3'] }))
    expect(doneBarAsk(s.kase, next, line)).toBeNull()
  })
  it('the bar removed when it is done: asked too (its answer is Remove the bar)', () => {
    const s = open()
    expect(doneBarAsk(s.kase, removeBar(s.editing, 'it-fw3'), NODES)?.change.kind).toBe('removed')
  })
  it('"Make a new bar": a new bar item on the items it is on now, right after the old one; the old one as it was made, on no item', () => {
    const s = open()
    const next = commit(s.editing, setBarItems(s.editing, 'it-fw3', ['it-fw1']))
    const r = newBarInstead(s.kase, next, 'it-fw3', () => 'new-bar')
    expect(r.newId).toBe('new-bar')
    expect(r.state.items.map(i => i.id)).toEqual(['it-fw1', 'it-fw2', 'it-fw3', 'new-bar'])
    const old = r.state.items.find(i => i.id === 'it-fw3')!
    const made = r.state.items.find(i => i.id === 'new-bar')!
    expect(old).toMatchObject({ hambad: '15,14,13,12,11', framework: { on: [] }, too: 'Titanium bar', note: 'Passive fit' })
    expect(made).toMatchObject({ hambad: '15,14,13', framework: { on: ['it-fw1'] }, too: 'Titanium bar', restoration: 'framework' })
    // The editor's settling keeps both (the old one on no item, for "Remove it too?").
    expect(settleFrameworks(r.state)).toBe(r.state)
  })
})

describe('the bar\'s price (§8.3)', () => {
  it('a bar priced per unit: once, by its type, the rush on it', () => {
    const bar = open().kase.items.find(i => i.id === 'it-fw3')!
    expect(barPrice(bar, BOOK)).toBe(600)
    expect(barPrice(bar, BOOK, { rush: true })).toBe(1200)
  })
  it('a tooth more: "600 € → 720 € (5 → 6 units)"; nothing changed: no line', () => {
    const s = open()
    expect(barPriceChanges(s.kase, s.editing, BOOK)).toEqual([])
    const next = commit(s.editing, updateItem(s.editing, 'it-fw2', { hambad: '12,11,21' }))
    const c = barPriceChanges(s.kase, next, BOOK)
    expect(c).toEqual([expect.objectContaining({ barId: 'it-fw3', before: 600, after: 720, unitsBefore: 5, unitsAfter: 6, spanBefore: '15–11', spanAfter: '15–21' })])
    expect(priceDifference(c)).toBe(120)
  })
  it('a price per job: a change of span leaves the line as it is; a new type changes it', () => {
    const s = open()
    const peek = updateItem(s.editing, 'it-fw3', { too: 'PEEK bar' })
    expect(priceDifference(barPriceChanges(s.kase, peek, BOOK))).toBe(50)
  })
  it('the price is never applied here: what Save writes has no `hind` unless the person chose it', () => {
    const s = open()
    const next = commit(s.editing, updateItem(s.editing, 'it-fw2', { hambad: '12,11,21' }))
    expect(save(s, next)).not.toHaveProperty('hind')
  })
  it('invoiced and higher: [Bill the difference] is a remake line of its own with the difference, done, paying nobody', () => {
    const s = open()
    const next = commit(s.editing, updateItem(s.editing, 'it-fw2', { hambad: '12,11,21' }))
    const rev = differenceRevision(barPriceChanges(s.kase, next, BOOK), { id: 'r1', ts: '2026-12-03T10:00:00Z', today: '2026-12-03', doneStageKey: 'valmis' })
    expect(rev).toEqual({ id: 'r1', ts: '2026-12-03T10:00:00Z', note: t('framework.billNote', { from: '15–11', to: '15–21' }), bill_to: 'client', client_price: 120, status: 'valmis', valmis_kuupaev: '2026-12-03', taspidev: false })
    // The invoice offers it as its own line, the job itself already billed.
    const billed = new Set([`${JOB.id}:`])
    const out = unbilledCandidates([{ ...JOB, customer_id: 'cust-oz', revisions: [rev] } as Job], { billTo: 'customer', customerId: 'cust-oz', patientId: null, patientName: '' }, billed, BOOK, [])
    expect(out.map(c => [c.revision_id, c.total])).toEqual([['r1', 120]])
  })
  it('the invoice the job is on: not a cancelled one, not a remake\'s line', () => {
    const inv = (number: string, status: string, revision_id: string | null = null) => ({ number, status, lines: [{ job_id: JOB.id, revision_id }] })
    expect(jobInvoice([inv('2026-040', 'tuhistatud'), inv('2026-041', 'saadetud')], JOB.id)?.number).toBe('2026-041')
    expect(jobInvoice([inv('2026-042', 'saadetud', 'r1')], JOB.id)).toBeNull()
  })
})

describe('changed in an older version of Wivo (§9.3)', () => {
  // An older build deleted crown 11 from crowns 12, 11 and left the bar's teeth as they were.
  const damaged = {
    ...JOB, work_items: JOB.work_items!.map(i => (i.id === 'it-fw2' ? { ...i, hambad: '12' } : i)),
  } as Job

  it('shown, not rewritten: opened and saved unchanged writes nothing', () => {
    const s = open(damaged)
    expect(oldBuildProblems(s.editing)).toEqual([{ code: 'span_stale', barId: 'it-fw3', stored: [15, 14, 13, 12, 11], span: [15, 14, 13, 12] }])
    expect(oldBuildText(s.editing, oldBuildProblems(s.editing)[0])).toBe(t('framework.oldSpan', { stored: '15–11', span: '15–12' }))
    expect(save(s, s.editing)).toEqual({})
  })
  it('[Fix the bar]: the bar\'s teeth follow its items, and only the bar is written (the job\'s teeth follow; its price line too)', () => {
    const s = open(damaged)
    const fixed = settleFrameworks(s.editing)
    expect(oldBuildProblems(fixed)).toEqual([])
    const changes = save(s, fixed)
    expect(Object.keys(changes).sort()).toEqual(['hambad', 'work_items'])
    expect(changes.hambad).toBe('15,14,13,12')
    const stored = damaged.work_items!
    expect(changes.work_items!.find(i => i.id === 'it-fw3')).toMatchObject({ hambad: '15,14,13,12', framework: { on: ['it-fw1', 'it-fw2'] } })
    expect(changes.work_items!.find(i => i.id === 'it-fw1')).toMatchObject(stored[0])
    expect(changes.work_items!.find(i => i.id === 'it-fw2')).toMatchObject(stored[1])
    expect(priceDifference(barPriceChanges(s.kase, fixed, BOOK))).toBe(-120)
  })
  it('an item on the bar that is gone: named; a bar on no item (a choice) is not', () => {
    const gone = { ...JOB, work_items: JOB.work_items!.filter(i => i.id !== 'it-fw2') } as Job
    expect(oldBuildProblems(open(gone).editing).map(p => p.code)).toEqual(['unknown_item', 'span_stale'])
    const kept = { ...JOB, work_items: JOB.work_items!.map(i => (i.framework ? { ...i, framework: { on: [] } } : i)) } as Job
    expect(oldBuildProblems(open(kept).editing)).toEqual([])
  })
})

describe('the round trip with a bar', () => {
  it('opened and saved unchanged: nothing', () => {
    const s = open()
    expect(save(s, s.editing)).toEqual({})
  })
  it('untick crowns 12, 11: the bar\'s teeth and items are written, every other item as stored, no other column', () => {
    const s = open()
    const next = commit(s.editing, setBarItems(s.editing, 'it-fw3', ['it-fw1']))
    const changes = save(s, next)
    expect(Object.keys(changes)).toEqual(['work_items'])
    const bar = changes.work_items!.find(i => i.id === 'it-fw3')!
    const stored = JOB.work_items!.find(i => i.id === 'it-fw3')!
    const { hambad: _h, framework: _f, ...rest } = bar
    const { hambad: _sh, framework: _sf, ...storedRest } = stored
    expect({ hambad: bar.hambad, framework: bar.framework }).toEqual({ hambad: '15,14,13', framework: { on: ['it-fw1'] } })
    expect(rest).toMatchObject(storedRest)
    expect(changes.work_items!.filter(i => i.id !== 'it-fw3')).toEqual(JOB.work_items!.filter(i => i.id !== 'it-fw3').map(i => ({ ...i, designed_by: 'p1' })))
  })
})
