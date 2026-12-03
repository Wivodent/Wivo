/**
 * Edit job on Add Job's case editor (Kevin, 2026-12-02): the round trip.
 *
 * Every kind of job, as stored (dev/previewEditJobs): opened in Edit job and
 * saved with nothing changed sends NOTHING. A change to one item changes that
 * item only; the rest is written exactly as it was stored (its price, its
 * implants and their codes, its options, its bridge, its designer). The flow
 * is never in what is sent, and a flow job's status never is.
 */
import { describe, it, expect } from 'vitest'
import {
  setSharedField, updateItem, resolveItem, normaliseCatalog, markMissing, applyRestoration, togglePontic,
  type CaseState,
} from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'
import { newJobStateFrom, wizardFieldsFromCase } from '@shared/wizard'
import type { Job } from '@/types/job'
import { EDIT_JOBS, type EditJobKind } from '@/dev/previewEditJobs'
import { settleEdit } from '../NewJobWizard/case/useCaseEditor'
import {
  cleanForm, formFromJob, jobEditChanges, startCaseOf, rebaseCase, newJobInput, itemsToStore, CASE_COLUMNS, type EditStart,
} from './jobEdit'

const TYPES = DEFAULT_WORK_TYPES as readonly WorkType[]
const catalog = normaliseCatalog(undefined)
const DONE = 'valmis'
const TODAY = '2026-12-02'

/** Edit pressed: the form and the case as Edit job opens them. */
function open(job: Job): EditStart & { editing: CaseState } {
  const form = formFromJob(job, () => 'rev-legacy')
  const kase = startCaseOf(job, TYPES)
  // The case editor holds a copy, inside a wizard state (JobDetailPanel openCase).
  const editing = newJobStateFrom({ case: kase }).case ?? { items: [], missing: [] }
  return { row: job, form, kase, editing }
}

/** What the case editor does with every change: settled (useCaseEditor commit). */
const commit = (prev: CaseState, next: CaseState): CaseState => settleEdit(prev, wizardFieldsFromCase(prev).designByType, next)

const save = (s: EditStart, kase: CaseState, form = s.form) =>
  jobEditChanges({ start: s, form, kase, doneStageKey: DONE, today: TODAY })

const KINDS = Object.keys(EDIT_JOBS) as EditJobKind[]

describe('Edit job: opened and saved with nothing changed writes nothing', () => {
  it.each(KINDS)('%s', kind => {
    const s = open(EDIT_JOBS[kind])
    expect(save(s, s.editing)).toEqual({})
  })

  it.each(KINDS)('%s: a change of the case that changes nothing (the editor settling it) writes nothing', kind => {
    const s = open(EDIT_JOBS[kind])
    expect(save(s, commit(s.editing, s.editing))).toEqual({})
  })

  it.each(KINDS)('%s: a change made and undone writes nothing', kind => {
    const s = open(EDIT_JOBS[kind])
    const first = s.editing.items[0]
    const changed = commit(s.editing, updateItem(s.editing, first.id, { note: 'temp' }))
    expect(Object.keys(save(s, changed))).toContain('work_items')
    // Undo puts back the case the change was made on.
    expect(save(s, s.editing)).toEqual({})
  })

  it('the case Edit job opens shows what the job says: the material, machine and shade on items that had them only on the job', () => {
    const old = startCaseOf(EDIT_JOBS.oldItems, TYPES)
    expect(old.items.map(i => [i.id, i.restoration, i.materjal, i.masina, i.shade?.base])).toEqual([
      ['old-1', 'crown', 'Zirconia', 'SprintRay Pro 95', 'A3.5'],
      ['old-2', 'implant_bridge', 'Zirconia', 'SprintRay Pro 95', 'A3.5'],
    ])
    // Before 2.3.2 an implant bridge's pontics were its teeth not on an implant.
    expect(old.items[1].pontics).toBe('45')
    const pre = startCaseOf(EDIT_JOBS.preItems, TYPES)
    expect(pre.items).toEqual([expect.objectContaining({ id: 'legacy', too: 'Sild', hambad: '24,25,26', restoration: 'bridge', materjal: 'Zirconia', shade: { base: 'A2' } })])
    const bridge = startCaseOf(EDIT_JOBS.bridge, TYPES)
    expect(bridge.missing).toEqual([15, 46])
  })
})

describe('Edit job: one change changes that only', () => {
  it('a bridge and a crown: the bridge\'s material changed; the crown is written exactly as stored, its price, shade and own setting kept', () => {
    const job = EDIT_JOBS.bridge
    const s = open(job)
    let next = setSharedField(s.editing, 'it-b1', 'material', { materialId: 'zirkonzahn-prettau' }).state
    next = updateItem(next, 'it-b1', resolveItem(next.items[0], catalog, TYPES, true))
    const changes = save(s, commit(s.editing, next))
    expect(Object.keys(changes).sort()).toEqual(['materjal', 'work_items'])
    expect(changes.materjal).toBe('Zirkonzahn Prettau')
    const stored = cleanForm(s.form, job).work_items
    expect(changes.work_items![1]).toEqual(stored[1])
    // The bridge: only its material is different; its pontic, connector, shade, price and type are as they were.
    const { materialId, materjal, ...rest } = changes.work_items![0]
    const { materialId: _m, materjal: _l, ...was } = stored[0]
    expect([materialId, materjal]).toEqual(['zirkonzahn-prettau', 'Zirkonzahn Prettau'])
    expect(rest).toEqual(was)
    expect(rest).toMatchObject({ too: 'Sild', pontics: '15', hind: 750, connector: 'anatomic', bridge: true })
  })

  it('two crowns of different materials made before "Same for all items": changing one changes that one only', () => {
    const job = { ...EDIT_JOBS.single, work_items: [
      { id: 'c1', too: 'Kroon', hambad: '11', restoration: 'crown', materjal: 'Ivoclar IPS e.max CAD', materialId: 'ivoclar-emax-cad', shade: { base: 'A2' } },
      { id: 'c2', too: 'Kroon', hambad: '36', restoration: 'crown', materjal: 'Kuraray Noritake KATANA Zirconia HT', materialId: 'kuraray-katana-ht', shade: { base: 'A2' } },
    ] } as unknown as Job
    const s = open(job)
    expect(s.kase.items.map(i => i.own)).toEqual([['material'], ['material']])
    const next = setSharedField(s.editing, 'c1', 'material', { materialId: 'vita-enamic', materjal: 'VITA ENAMIC' }).state
    const items = save(s, commit(s.editing, next)).work_items!
    expect(items[1]).toEqual(cleanForm(s.form, job).work_items[1])
    expect(items[0].materjal).toBe('VITA ENAMIC')
  })

  it('an implant bridge: a pontic made an implant keeps the other implants, their systems and codes', () => {
    const job = EDIT_JOBS.implantBridge
    const s = open(job)
    const changes = save(s, commit(s.editing, togglePontic(s.editing, 36)))
    expect(Object.keys(changes)).toEqual(['work_items'])
    const item = changes.work_items![0]
    expect(item.pontics).toBe('35')
    expect(item.implantaadid).toBe('34,36,37')
    const specs = job.work_items[0].implantSpecs!
    expect(item.implantSpecs).toMatchObject({ '34': specs['34'], '37': specs['37'] })
    expect(item.kruvid).toMatchObject({ '34': 'Straumann BLX RB', '37': 'Straumann BLX WB' })
    expect(item.valikuTegijad).toEqual({ kontakt: 'p2' })
    expect(item.hind).toBe(2400)
  })

  it('an old job\'s items: the crown\'s shade changed; the implant bridge is written as stored (no restoration added, its abutment codes and designer kept); the job\'s shade follows', () => {
    const job = EDIT_JOBS.oldItems
    const s = open(job)
    const next = updateItem(s.editing, 'old-1', { shade: { base: 'B2' }, own: ['shade'] })
    const changes = save(s, commit(s.editing, next))
    expect(Object.keys(changes).sort()).toEqual(['varv', 'work_items'])
    expect(changes.varv).toBe('B2')
    const stored = cleanForm(s.form, job).work_items
    expect(changes.work_items![1]).toEqual(stored[1])
    expect(changes.work_items![1]).not.toHaveProperty('restoration')
    expect(changes.work_items![1]).toMatchObject({ kruvi: 'MIS C1', kruvid: { '46': 'Straumann BL' }, designed_by: 'p2', implantaadid: '44,46' })
    // The crown keeps its designer's teeth and its designer.
    expect(changes.work_items![0]).toMatchObject({ disain_hambad: '11', designed_by: 'p1', materjal: 'Zirconia', shade: { base: 'B2' } })
  })

  it('a job from before work items: a change writes its one item (with the job\'s material and shade) and moves the old revision into the list', () => {
    const job = EDIT_JOBS.preItems
    const s = open(job)
    const next = markMissing(s.editing, [27])
    const changes = save(s, commit(s.editing, next))
    expect(changes.work_items).toEqual([expect.objectContaining({ id: 'legacy', too: 'Sild', hambad: '24,25,26', materjal: 'Zirconia', shade: { base: 'A2' } })])
    expect(changes.case_meta).toEqual({ missing: [27] })
    expect(changes).toMatchObject({ muudatused: null, rev_hambad: null, revisions: [expect.objectContaining({ note: 'Shorter pontic', hambad: '25' })] })
    expect(changes).not.toHaveProperty('too')
    expect(changes).not.toHaveProperty('hambad')
    expect(changes).not.toHaveProperty('materjal')
    expect(changes).not.toHaveProperty('varv')
  })

  it('an All-on-4 with rush, a model, extras and cost overrides: a new crown added writes the items and the teeth, nothing else', () => {
    const job = EDIT_JOBS.allOn4
    const s = open(job)
    const r = applyRestoration(s.editing, [36], { restoration: 'crown', too: 'Kroon', materjal: 'Ivoclar IPS e.max CAD' })
    const changes = save(s, commit(s.editing, r.state))
    expect(Object.keys(changes).sort()).toEqual(['hambad', 'work_items'])
    expect(changes.hambad).toBe(`${job.hambad},36`)
    // The bar as stored; with two items now, each names its designer (the job's), as the old page did.
    expect(changes.work_items![0]).toEqual({ ...job.work_items[0], designed_by: 'p1' })
    expect(changes.work_items).toHaveLength(2)
  })

  it('a flow job: an item changed sends the items only, never the status or the template; nothing here writes the flow', () => {
    const job = EDIT_JOBS.flow
    const s = open(job)
    const next = setSharedField(s.editing, 'it-f1', 'shade', { shade: { base: 'A2' } }).state
    const changes = save(s, commit(s.editing, next))
    expect(changes).not.toHaveProperty('status')
    expect(changes).not.toHaveProperty('template_id')
    expect(Object.keys(changes).sort()).toEqual(['varv', 'work_items'])
    // Both items keep their ids: the flow's steps name them (job_stage.work_item_ids).
    expect(changes.work_items!.map(i => i.id)).toEqual(['it-f1', 'it-f2'])
  })

  it('a field beside the case: only that field', () => {
    const s = open(EDIT_JOBS.allOn4)
    expect(save(s, s.editing, { ...s.form, kiirtoo: false })).toEqual({ kiirtoo: false })
    expect(save(s, s.editing, { ...s.form, hind: 5300 })).toEqual({ hind: 5300 })
    expect(save(s, s.editing, { ...s.form, kondivarv: 'ND5' })).toEqual({ kondivarv: 'ND5' })
    const single = open(EDIT_JOBS.single)
    expect(save(single, single.editing, { ...single.form, designed_by: 'p2' })).toEqual({ designed_by: 'p2' })
  })
})

describe('Edit job: the status', () => {
  it('a job already done is not stamped done again; one moved into done here is', () => {
    const done = { ...EDIT_JOBS.preItems, valmis_kuupaev: null } as Job
    const s = open(done)
    expect(save(s, s.editing)).toEqual({})
    const fresh = open(EDIT_JOBS.single)
    expect(save(fresh, fresh.editing, { ...fresh.form, status: DONE })).toEqual({ status: DONE, valmis_kuupaev: TODAY })
  })
})

describe('the pieces', () => {
  it('itemsToStore: an item as it opened is the stored one; a changed one the case\'s', () => {
    const s = open(EDIT_JOBS.oldItems)
    const out = itemsToStore(s.editing, s.kase, EDIT_JOBS.oldItems.work_items)
    expect(out).toEqual(EDIT_JOBS.oldItems.work_items)
  })

  it("itemsToStore keeps a bar's `framework` on an unchanged and on a changed item (docs/PLAN-FRAMEWORK.md §9.2)", () => {
    const job = EDIT_JOBS.framework
    const s = open(job)
    expect(itemsToStore(s.editing, s.kase, job.work_items)).toEqual(job.work_items)
    const bar = s.editing.items.find(i => i.framework)!
    const changed = updateItem(s.editing, bar.id, { note: 'Shorter cantilever' })
    const out = itemsToStore(changed, s.kase, job.work_items)
    expect(out.find(i => i.id === bar.id)).toEqual({ ...job.work_items!.find(i => i.id === bar.id), note: 'Shorter cantilever' })
    // A crown on it changed: the bar is written as stored.
    const crown = updateItem(s.editing, 'it-fw2', { note: 'x' })
    expect(itemsToStore(crown, s.kase, job.work_items).find(i => i.id === bar.id)).toEqual(job.work_items!.find(i => i.id === bar.id))
  })

  it("an older build's item editor (WorkItemsField: `{ ...item, ...patch }`, restoration rewritten from its type) keeps the bar", () => {
    const job = EDIT_JOBS.framework
    const old = job.work_items!.map(i => (i.framework ? { ...i, restoration: 'bar' as const, note: 'old build' } : i))
    const s = open({ ...job, work_items: old } as Job)
    const bar = s.kase.items.find(i => i.id === 'it-fw3')!
    expect(bar.restoration).toBe('framework')
    expect(bar.framework).toEqual({ on: ['it-fw1', 'it-fw2'] })
  })

  it('the case columns are never copied from the form by hand after a conflict', () => {
    expect([...CASE_COLUMNS]).toEqual(expect.arrayContaining(['work_items', 'too', 'hambad', 'materjal', 'masina', 'varv', 'case_meta']))
  })

  it('rebaseCase: my changed item stays mine, an item I did not touch takes the stored version, theirs added is kept', () => {
    const s = open(EDIT_JOBS.bridge)
    const mine = updateItem(s.editing, 'it-b1', { note: 'mine' })
    const latest = { ...s.kase, items: [s.kase.items[0], { ...s.kase.items[1], note: 'theirs' }, { id: 'new', too: 'Kroon', hambad: '11', restoration: 'crown' as const }] }
    const out = rebaseCase(mine, s.kase, latest)
    expect(out.items.map(i => [i.id, i.note])).toEqual([['it-b1', 'mine'], ['it-b2', 'theirs'], ['new', undefined]])
  })

  it('Duplicate: the new job carries every item as stored and the missing teeth', () => {
    const job = EDIT_JOBS.bridge
    const s = open(job)
    const input = newJobInput({ form: { ...s.form, case_meta: job.case_meta } as never, kase: s.editing, start: s.kase, stored: job.work_items, doneStageKey: DONE, today: TODAY, job })
    expect(input.work_items).toEqual(cleanForm(s.form, job).work_items)
    expect(input.case_meta).toEqual({ missing: [15, 46] })
  })
})
