import { describe, it, expect, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))
vi.mock('../hooks/useRealtimeInvalidate', () => ({ useRealtimeInvalidate: () => {} }))

const { flowCardSteps, jobNodes, flowRowsOf, groupedChips } = await import('./jobFlow')
import type { FlowRow } from '@shared/workflow/flow'
import type { JobStage } from './jobStages'

const row = (id: string, stageKey: string, position: number, itemIds: string[] | null, doneAt: string | null = null, skipped = false): FlowRow =>
  ({ id, stageKey, position, itemIds, people: [], skipped, doneAt })

describe('the board card of a flow job', () => {
  it('names the current steps, with done / total where a step has several nodes', () => {
    const rows = [
      row('d1', 'disain', 0, ['V'], '2026-11-30'), row('d2', 'disain', 1, ['C']),
      row('p', 'print', 2, ['V', 'C']),
    ]
    expect(flowCardSteps(rows)).toEqual([{ stageKey: 'disain', done: 1, total: 2 }])
  })

  it('parallel branches: both named, each with its own count', () => {
    const rows = [
      row('p', 'print', 0, ['V', 'C'], 'x'), row('l', 'kihtimine', 1, ['V']), row('m', 'freesimine', 2, ['C']),
      row('g', 'glasuur', 3, ['V', 'C']),
    ]
    expect(flowCardSteps(rows)).toEqual([
      { stageKey: 'kihtimine', done: 0, total: 1 }, { stageKey: 'freesimine', done: 0, total: 1 },
    ])
  })

  it('chips grouped by kind: "Laminaat ×2 · Kroon", a bridge its own kind', () => {
    expect(groupedChips([{ too: 'Laminaat' }, { too: 'Kroon' }, { too: 'Laminaat' }, { too: 'Sild', bridge: true }], ' (bridge)'))
      .toEqual([{ label: 'Laminaat', too: 'Laminaat', n: 2 }, { label: 'Kroon', too: 'Kroon', n: 1 }, { label: 'Sild (bridge)', too: 'Sild', n: 1 }])
  })
})

describe('the job page', () => {
  const stage = (id: string, stageKey: string, position: number, extra: Partial<JobStage> = {}): JobStage => ({
    id, stageKey, position, task: null, skipped: false, startedAt: null, startedBy: null, doneAt: null, doneBy: null, people: [], ...extra,
  })

  it('a job made before the flow: its steps before the current one count as done, without a mark', () => {
    const stages = [stage('a', 'disain', 0), stage('b', 'freesimine', 1), stage('c', 'valmis', 2)]
    const nodes = jobNodes(stages, ['X'], 'freesimine', false)
    expect(nodes.map(n => [n.stageKey, !!n.doneAt, n.itemIds])).toEqual([
      ['disain', true, ['X']], ['freesimine', false, ['X']], ['valmis', false, ['X']],
    ])
  })

  it('a flow job: only the marks count', () => {
    const stages = [stage('a', 'disain', 0, { itemIds: ['X'] }), stage('b', 'valmis', 1, { itemIds: ['X'] })]
    expect(flowRowsOf(stages)[0].itemIds).toEqual(['X'])
    expect(jobNodes(stages, ['X'], 'valmis', true).map(n => !!n.doneAt)).toEqual([false, false])
  })
})
