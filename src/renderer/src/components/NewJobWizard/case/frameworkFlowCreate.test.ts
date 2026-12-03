/**
 * A new job with a shared framework: create_job's flow carries the bar's id in
 * the shared nodes' work_item_ids (docs/PLAN-FRAMEWORK.md §7.2), even from a
 * draft whose steps were saved before the bar was made.
 */
import '../../../lib/_domStub'
import { describe, it, expect } from 'vitest'
import type { FlowSteps } from '@shared/workflow/flow'
import type { CaseItem } from '@shared/case'
import { barsOfItems, flowForCreate, makingStage } from './useCaseFlow'

const ORDER = ['disain', 'freesimine', 'kihtimine', 'valmis']
const st = (keys: string[]) => keys.map(key => ({ key, people: ['p'] }))
const items: CaseItem[] = [
  { id: 'C', too: 'Kroon', hambad: '12,11', restoration: 'crown' },
  { id: 'D', too: 'Kroon', hambad: '24', restoration: 'crown' },
  { id: 'X', too: 'Titanium bar', hambad: '12,11', restoration: 'framework', framework: { on: ['C'] } },
]
const flowSteps: FlowSteps = {
  C: { type: 'c', steps: st(['disain', 'freesimine', 'kihtimine', 'valmis']) },
  D: { type: 'd', steps: st(['disain', 'freesimine', 'kihtimine', 'valmis']) },
  X: { type: 'x', steps: st(['freesimine']), base: st(['freesimine']) },
}

describe('create_job\'s flow with a bar', () => {
  it('the bar\'s own Milling, then Layering and Done shared by the crowns and the bar; the other crown on its own', () => {
    const flow = flowForCreate({ case: { items, missing: [] }, flowSteps }, ORDER)!
    expect(flow.map(n => `${n.stage_key}:${n.items.join('+')}`)).toEqual([
      'disain:C', 'disain:D', 'freesimine:C', 'freesimine:D', 'freesimine:X', 'kihtimine:C+X', 'kihtimine:D', 'valmis:C+X', 'valmis:D',
    ])
  })

  it('the bars of a case, and which steps make the work', () => {
    expect(barsOfItems(items)).toEqual([{ barId: 'X', memberIds: ['C'] }])
    const making = makingStage([{ key: 'freesimine', label: 'Freesimine', icon: 'milling' }, { key: 'disain', label: 'Disain', icon: 'design' }])
    expect([making('freesimine'), making('disain')]).toEqual([true, false])
  })
})
