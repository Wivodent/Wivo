/**
 * "Make one bar" on an existing job (docs/PLAN-FRAMEWORK.md §10): offered
 * only with two items or more carrying the same option, a framework type that
 * stands for it, and one jaw; the bar proposed is one line where the option
 * was two; the price before and after is offered, never applied; on an
 * invoice the usual extra line or credit note; nothing is saved until Save;
 * and the repricer never converts.
 */
import '@/lib/_domStub'
import { describe, it, expect } from 'vitest'
import { barsOf, isFramework, setBarItems, updateItem, type CaseState } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'
import type { WorkOption } from '@shared/pricing/workOptions'
import type { PriceBook } from '@shared/pricing/priceBook'
import { quoteItemOf, quoteJob } from '@shared/pricing/quote'
import { newJobStateFrom, wizardFieldsFromCase } from '@shared/wizard'
import type { Job } from '@/types/job'
import { t } from '@/lib/i18n'
import { EDIT_JOBS } from '@/dev/previewEditJobs'
import { planReprice } from '@/lib/repriceJobs'
import type { WivoSettings } from '@/stores/useSettings'
import { settleEdit } from '../NewJobWizard/case/useCaseEditor'
import { formFromJob, jobEditChanges, startCaseOf, type EditStart } from './jobEdit'
import { barPriceChanges, differenceRevision, jobInvoice, priceDifference } from './frameworkEdit'
import { carriesOption, oneBarOffers, proposeOneBar } from './makeOneBar'

const OPTIONS: WorkOption[] = [{ id: 'metal-bar', nimi: 'Metal bar', lisahind: 450, kulu: 0, yhik: 'too' }]
const TYPES = [
  ...DEFAULT_WORK_TYPES.map(w => (w.nimi === 'Kroon' ? { ...w, hind: 200, hinnaTyyp: 'hammas' } : w.nimi === 'Implantaadisild' ? { ...w, hind: 400, hinnaTyyp: 'hammas' } : w)),
  { nimi: 'Titanium bar', hex: '#555', raam: true, raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas' },
  { nimi: 'PEEK bar', hex: '#666', raam: true, hind: 650 },
] as WorkType[]
const BOOK: PriceBook = { workTypes: TYPES, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, options: OPTIONS }
const JOB = EDIT_JOBS.oneBar

function open(job: Job = JOB): EditStart & { editing: CaseState } {
  const form = formFromJob(job, () => 'rev-legacy')
  const kase = startCaseOf(job, TYPES)
  return { row: job, form, kase, editing: newJobStateFrom({ case: kase }).case! }
}
const commit = (prev: CaseState, next: CaseState) => settleEdit(prev, wizardFieldsFromCase(prev).designByType, next)
const save = (s: EditStart, kase: CaseState) => jobEditChanges({ start: s, form: s.form, kase, doneStageKey: 'valmis', today: '2026-12-03' })
const quote = (k: CaseState, rush = false) => quoteJob({ items: k.items.map((i, _, all) => quoteItemOf(i, all)), kiirtoo: rush }, BOOK)

describe('when "Make one bar" is offered (§10)', () => {
  it('two items with Metal bar and a framework type standing for it: one offer, both items, the type', () => {
    expect(oneBarOffers(open().kase, TYPES, OPTIONS)).toEqual([
      { option: 'metal-bar', optionName: 'Metal bar', typeName: 'Titanium bar', itemIds: ['it-ob1', 'it-ob2'] },
    ])
  })
  it('not offered: one item with it; no framework type for it; a type standing for another option; the items on two jaws', () => {
    const s = open()
    expect(oneBarOffers(updateItem(s.kase, 'it-ob2', { valikud: undefined }), TYPES, OPTIONS)).toEqual([])
    expect(oneBarOffers(s.kase, DEFAULT_WORK_TYPES as WorkType[], OPTIONS)).toEqual([])
    expect(oneBarOffers(s.kase, TYPES.map(w => (w.raamValik ? { ...w, raamValik: 'peek-bar' } : w)), OPTIONS)).toEqual([])
    expect(oneBarOffers(s.kase, TYPES.map(w => (w.raamValik ? { ...w, arhiivis: true } : w)), OPTIONS)).toEqual([])
    expect(oneBarOffers(updateItem(s.kase, 'it-ob2', { hambad: '42,41' }), TYPES, OPTIONS)).toEqual([])
  })
  it('two on each jaw: one offer per jaw; an item already on a bar is not counted', () => {
    const s = open()
    const four: CaseState = { ...s.kase, items: [
      ...s.kase.items,
      { ...s.kase.items[1], id: 'it-ob3', hambad: '36' }, { ...s.kase.items[1], id: 'it-ob4', hambad: '46' },
    ] }
    expect(oneBarOffers(four, TYPES, OPTIONS).map(o => o.itemIds)).toEqual([['it-ob1', 'it-ob2'], ['it-ob3', 'it-ob4']])
    const made = proposeOneBar(s.kase, oneBarOffers(s.kase, TYPES, OPTIONS)[0]).state
    expect(oneBarOffers(made, TYPES, OPTIONS)).toEqual([])
  })
  it('without the library the option is named by its id', () => {
    expect(oneBarOffers(open().kase, TYPES)[0].optionName).toBe('metal-bar')
  })
})

describe('the bar proposed (makeBar, the option taken off)', () => {
  it('one bar item after its items, on both, its span their teeth; the items lose only the option', () => {
    const s = open()
    const { state, made } = proposeOneBar(s.editing, oneBarOffers(s.editing, TYPES, OPTIONS)[0])
    expect(made).toBeTruthy()
    expect(state.items.map(i => i.id)).toEqual(['it-ob1', 'it-ob2', made])
    expect(barsOf(state)).toEqual([expect.objectContaining({ too: 'Titanium bar', hambad: '15,14,13,12,11', restoration: 'framework', framework: { on: ['it-ob1', 'it-ob2'] } })])
    for (const id of ['it-ob1', 'it-ob2']) {
      const was = s.editing.items.find(i => i.id === id)!
      const now = state.items.find(i => i.id === id)!
      expect(carriesOption(now, 'metal-bar')).toBe(false)
      const { valikud: _a, ...restNow } = now
      const { valikud: _b, ...restWas } = was
      expect(restNow).toEqual(restWas)
    }
  })
  it('one line now: the job\'s quote has the bar once and no Metal bar line on the items', () => {
    const s = open()
    const before = quote(s.kase)
    const after = quote(proposeOneBar(s.kase, oneBarOffers(s.kase, TYPES, OPTIONS)[0]).state)
    expect(before.lines.filter(l => l.source === 'valik').map(l => l.amount)).toEqual([450, 450])
    expect(after.lines.filter(l => l.source === 'valik')).toEqual([])
    expect(after.lines.filter(l => l.label === 'Titanium bar')).toEqual([{ source: 'tüüp', label: 'Titanium bar', amount: 720 }])
  })
})

describe('the price before and after (§10, §8.3)', () => {
  it('"Now: Metal bar on 2 items, 900 €. As one bar: 720 €": the difference is the job\'s quote before and after', () => {
    const s = open()
    const next = proposeOneBar(s.editing, oneBarOffers(s.editing, TYPES, OPTIONS)[0]).state
    const c = barPriceChanges(s.kase, next, BOOK)
    expect(c).toEqual([expect.objectContaining({ label: 'Titanium bar 15–11', before: 900, after: 720, fromOption: { name: 'Metal bar', items: 2 } })])
    expect(priceDifference(c)).toBe(-180)
    expect(priceDifference(c)).toBe(quote(next).production - quote(s.kase).production)
    // The rush on both sides, as on the job.
    const rush = barPriceChanges(s.kase, next, BOOK, { rush: true })
    expect(priceDifference(rush)).toBe(quote(next, true).production - quote(s.kase, true).production)
  })
  it('an item taken off the new bar again: it lost the option too, so it still counts in "Now"', () => {
    const s = open()
    const { state, made } = proposeOneBar(s.editing, oneBarOffers(s.editing, TYPES, OPTIONS)[0])
    const off = commit(state, setBarItems(state, made!, ['it-ob1']))
    const c = barPriceChanges(s.kase, off, BOOK)
    expect(c[0]).toMatchObject({ before: 900, after: 432, fromOption: { items: 2 } })
  })
  it('a bar added without the option on its items is an ordinary new bar line', () => {
    const s = open()
    const plain: CaseState = { ...s.kase, items: s.kase.items.map(i => ({ ...i, valikud: undefined })) }
    const next = proposeOneBar(plain, { option: 'metal-bar', optionName: 'Metal bar', typeName: 'Titanium bar', itemIds: ['it-ob1', 'it-ob2'] }).state
    const c = barPriceChanges(plain, next, BOOK)
    expect(c[0].fromOption).toBeUndefined()
    expect(c[0]).toMatchObject({ before: null, after: 720 })
  })
})

describe('nothing is saved until Save', () => {
  it('opened and saved unchanged: nothing written; the offer is only an offer', () => {
    const s = open()
    expect(oneBarOffers(s.editing, TYPES, OPTIONS)).toHaveLength(1)
    expect(save(s, s.editing)).toEqual({})
  })
  it('proposed and saved: the bar and its items written, the items without the option; the price is not (only Use the new price sets it)', () => {
    const s = open()
    const next = proposeOneBar(s.editing, oneBarOffers(s.editing, TYPES, OPTIONS)[0]).state
    const changes = save(s, next)
    expect(changes).not.toHaveProperty('hind')
    expect(changes.work_items!.map(i => i.id)).toEqual(['it-ob1', 'it-ob2', next.items[2].id])
    const bar = changes.work_items!.find(i => isFramework(i as never))!
    expect(bar).toMatchObject({ too: 'Titanium bar', hambad: '15,14,13,12,11', restoration: 'framework', framework: { on: ['it-ob1', 'it-ob2'] } })
    for (const w of changes.work_items!.filter(i => i.id !== bar.id)) expect(w.valikud).toBeUndefined()
  })
})

describe('on an invoice: the usual extra or credit', () => {
  const inv = { number: '2026-041', status: 'saadetud', lines: [{ job_id: JOB.id, revision_id: null }] }
  it('lower (900 € → 720 €): the job is on the invoice, nothing to bill, a credit note is named', () => {
    const s = open()
    const c = barPriceChanges(s.kase, proposeOneBar(s.editing, oneBarOffers(s.editing, TYPES, OPTIONS)[0]).state, BOOK)
    expect(jobInvoice([inv], JOB.id)?.number).toBe('2026-041')
    expect(priceDifference(c)).toBeLessThan(0)
  })
  it('higher: [Bill the difference] is a line of its own naming the one bar', () => {
    const s = open()
    const dear = { ...BOOK, workTypes: TYPES.map(w => (w.nimi === 'Titanium bar' ? { ...w, hind: 1500, hinnaTyyp: 'too' as const } : w)) }
    const c = barPriceChanges(s.kase, proposeOneBar(s.editing, oneBarOffers(s.editing, TYPES, OPTIONS)[0]).state, dear)
    const rev = differenceRevision(c, { id: 'r1', ts: '2026-12-03T10:00:00Z', today: '2026-12-03', doneStageKey: 'valmis' })
    expect(rev).toMatchObject({ bill_to: 'client', client_price: 600, taspidev: false, status: 'valmis', note: t('framework.oneBarBillNote', { option: 'Metal bar', n: 2, bar: 'Titanium bar 15–11' }) })
  })
})

describe('the repricer never converts (§10, §15)', () => {
  const settings = {
    tooTuubid: TYPES, tooValikud: OPTIONS, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, muudatusHambaHind: 0,
  } as unknown as WivoSettings
  const opts = { includeBilled: true, billedJobIds: new Set<string>(), revisionMode: 'skip' as const }
  it('a job with Metal bar on two items is priced with the option on each, as before; its items are not touched', () => {
    const job = { ...JOB, hind: 1000 } as Job
    const copy = JSON.parse(JSON.stringify(job))
    const plan = planReprice([job], settings, opts)
    // 3 × 400 + 2 × 200 for the work, 450 for each item's Metal bar: never one bar of 720.
    expect(plan.changes).toEqual([expect.objectContaining({ oldPrice: 1000, newPrice: 1600 + 900 })])
    expect(job).toEqual(copy)
    expect(JSON.stringify(plan.changes[0].job.work_items)).not.toContain('framework":{')
  })
})
