/**
 * A job with a shared framework (bar), as Add Job sends it and as the quote
 * reads it (docs/PLAN-FRAMEWORK.md §6.2, §6.5): the job's flat `too` is the
 * first item that is not a bar; the quote prices the bar once by its type.
 */
import { describe, it, expect } from 'vitest'
import { createEmptyNewJobState } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { toJobInput } from './toJobInput'
import { wizardQuoteInput } from './workItems'

const ctx = { defaultStatus: 'disain', quote: { production: 0, unpriced: [] } as never, types: [] }
const TYPES = [{ nimi: 'Kroon', hex: '#1', hind: 100, hinnaTyyp: 'hammas' }, { nimi: 'Titanium bar', hex: '#2', raam: true, hind: 650 }] as WorkType[]

const kase = (items: { id: string; too: string; hambad: string; framework?: { on: string[] } }[]) =>
  ({ ...createEmptyNewJobState(), customer: 'c1', case: { items: items.map(i => ({ ...i, restoration: i.framework ? 'framework' as const : 'crown' as const })), missing: [] } })

describe('a job with a bar', () => {
  it('its flat `too` is the first item that is not a bar; a job of only a bar: the bar\'s', () => {
    const s = kase([{ id: 'bar', too: 'Titanium bar', hambad: '11', framework: { on: ['a'] } }, { id: 'a', too: 'Kroon', hambad: '11' }])
    expect(toJobInput(s, ctx).too).toBe('Kroon')
    expect(toJobInput(kase([{ id: 'bar', too: 'Titanium bar', hambad: '11', framework: { on: [] } }]), ctx).too).toBe('Titanium bar')
  })

  it('the wizard\'s quote marks the bar, so it is priced once by its type', () => {
    const s = kase([{ id: 'a', too: 'Kroon', hambad: '12,11' }, { id: 'bar', too: 'Titanium bar', hambad: '12,11', framework: { on: ['a'] } }])
    const q = wizardQuoteInput(s, TYPES)
    expect(q.items.map(i => i.framework ?? false)).toEqual([false, true])
  })
})
