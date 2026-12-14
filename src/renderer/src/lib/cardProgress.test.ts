import { describe, expect, it } from 'vitest'
import { cardProgress, initialsOf } from './cardProgress'
import type { FlowRow } from '@shared/workflow/flow'

const STAGES = ['disain', 'print', 'puhasta', 'poleeri', 'varvi', 'glaze', 'valmis'].map(key => ({ key }))
const row = (id: string, stageKey: string, position: number, more: Partial<FlowRow> = {}): FlowRow => ({
  id, stageKey, position, itemIds: ['a'], people: [], skipped: false, doneAt: null, ...more,
})

describe('a job card\'s foot: who, and "3 of 7"', () => {
  it('a stage job: the stages before its own are done; in the last stage, all of them', () => {
    expect(cardProgress(STAGES, { status: 'disain' })).toMatchObject({ done: 0, total: 7 })
    expect(cardProgress(STAGES, { status: 'poleeri' })).toMatchObject({ done: 3, total: 7 })
    expect(cardProgress(STAGES, { status: 'valmis' })).toMatchObject({ done: 7, total: 7 })
  })

  it('a stage switched off on the job is not counted', () => {
    expect(cardProgress(STAGES, { status: 'poleeri' }, new Set(['print', 'glaze']))).toMatchObject({ done: 2, total: 5 })
  })

  it('an unknown stage: nothing done, the person it is assigned to', () => {
    expect(cardProgress(STAGES, { status: 'gone', assigned_to: 'p1' })).toEqual({ done: 0, total: 7, people: ['p1'] })
  })

  it('a flow job: its rows, skipped left out; the person holding the steps running now', () => {
    const flow = [
      row('1', 'disain', 0, { doneAt: '2026-12-10', people: ['p1'] }),
      row('2', 'print', 1, { doneAt: '2026-12-11', people: ['p1'] }),
      row('3', 'puhasta', 2, { people: ['p2'] }),
      row('4', 'poleeri', 3, { skipped: true }),
      row('5', 'valmis', 4),
    ]
    expect(cardProgress(STAGES, { status: 'puhasta', assigned_to: 'p9' }, undefined, flow)).toEqual({ done: 2, total: 4, people: ['p2'] })
  })

  it('a flow job whose running step has nobody: the person it is assigned to', () => {
    const flow = [row('1', 'disain', 0)]
    expect(cardProgress(STAGES, { status: 'disain', assigned_to: 'p9' }, undefined, flow).people).toEqual(['p9'])
  })

  it('initials', () => {
    expect(initialsOf('Martin Kask')).toBe('MK')
    expect(initialsOf('testkasutaja')).toBe('TE')
    expect(initialsOf('  ')).toBe('?')
    expect(initialsOf(null)).toBe('?')
  })
})
