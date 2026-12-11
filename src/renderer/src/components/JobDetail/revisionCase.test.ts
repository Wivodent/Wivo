/**
 * A remake's work on Edit job's case editor (2.5.0): "Add revision" and its
 * editor use the same mouth map and Case details as Add Job / Edit job, and
 * a remake saved unchanged keeps its work exactly as stored.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { updateItem, type CaseState } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'
import { wizardFieldsFromCase } from '@shared/wizard'
import type { Revision, WorkItem } from '@/types/job'
import { settleEdit } from '../NewJobWizard/case/useCaseEditor'
import { revisionStartCase, revisionWorkFromCase } from './revisionCase'

const TYPES = DEFAULT_WORK_TYPES as readonly WorkType[]
const commit = (prev: CaseState, next: CaseState): CaseState => settleEdit(prev, wizardFieldsFromCase(prev).designByType, next)
const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8')

const items: WorkItem[] = [
  { id: 'r1', too: 'Kroon', hambad: '11,21', materjal: 'Zirconia', hind: 123 } as WorkItem,
  { id: 'r2', too: 'Kroon', hambad: '36', materjal: 'Zirconia' } as WorkItem,
]
const rev: Revision = { id: 'rev', ts: '2026-12-10T10:00:00Z', note: 'chipped', work_items: items, hambad: '11,21,36', materjal: 'Zirconia', varv: 'A2' }

describe('a remake on the case editor', () => {
  it('a new remake opens as an empty case and saves no work', () => {
    const fresh: Revision = { id: 'n', ts: '2026-12-10T10:00:00Z', note: '' }
    const start = revisionStartCase(fresh, TYPES)
    expect(start.items).toEqual([])
    expect(revisionWorkFromCase(fresh, start, start)).toEqual({ work_items: undefined, hambad: undefined, materjal: undefined, varv: undefined })
  })

  it('opened and saved unchanged, its work is exactly as stored', () => {
    const start = revisionStartCase(rev, TYPES)
    expect(start.items.map(i => i.id)).toEqual(['r1', 'r2'])
    const out = revisionWorkFromCase(rev, commit(start, start), start)
    expect(out.work_items).toBe(rev.work_items)
    expect(out).toMatchObject({ hambad: '11,21,36', materjal: 'Zirconia', varv: 'A2' })
  })

  it('one item changed: that item changes, the other is stored as it was, the teeth follow the items', () => {
    const start = revisionStartCase(rev, TYPES)
    const changed = commit(start, updateItem(start, 'r2', { hambad: '36,37' }))
    const out = revisionWorkFromCase(rev, changed, start)
    expect(out.work_items?.[0]).toEqual(items[0])
    expect(out.work_items?.[1]).toMatchObject({ id: 'r2', hambad: '36,37' })
    expect(out.hambad).toBe('11,21,36,37')
    expect(out.materjal).toBe('Zirconia')
  })

  it('an old remake with loose teeth only keeps them when saved unchanged', () => {
    const old: Revision = { id: 'o', ts: '2026-01-10T10:00:00Z', note: 'old', hambad: '14,15', materjal: 'Emax' }
    const start = revisionStartCase(old, TYPES)
    expect(start.items.map(i => i.hambad)).toEqual(['14,15'])
    expect(revisionWorkFromCase(old, start, start)).toEqual({ work_items: undefined, hambad: '14,15', materjal: 'Emax', varv: undefined })
  })
})

describe('Add revision uses the same mouth map and Case details as Add Job / Edit job', () => {
  it('the revision editor is Edit job\'s case editor, not the old work items field', () => {
    const src = read('RevisionEditFullscreen.tsx')
    expect(src).toContain('<JobCaseEditor')
    expect(src).toContain('revisionWorkFromCase(')
    expect(src).not.toContain('WorkItemsField')
  })

  it('no revision screen keeps the old mouth map', () => {
    expect(read('RevisionBlock.tsx')).not.toContain('WorkItemsField')
  })
})
