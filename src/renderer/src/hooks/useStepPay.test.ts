/**
 * A step rate's save (sql/187): a rule of a bulk add or a copy carries the
 * x-wivo-batch header, which the database writes into its audit entry; a
 * single add or change sends none (and is logged just the same).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

type Call = { op: string; row?: Record<string, unknown>; headers: Record<string, string> }
const calls: Call[] = []

function builder(op: string, row?: Record<string, unknown>) {
  const call: Call = { op, row, headers: {} }
  calls.push(call)
  const b = {
    eq: () => b,
    setHeader: (name: string, value: string) => { call.headers[name] = value; return b },
    then: (ok: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok),
  }
  return b
}

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: (row: Record<string, unknown>) => builder('insert', row),
      update: (row: Record<string, unknown>) => builder('update', row),
    }),
  },
  getActiveClinicId: () => 'clinic-1',
}))

const { saveStepRate, PAY_BATCH_HEADER } = await import('./useStepPay')

const rule = { stageKey: 'disain', workType: 'Crown', profileId: 'anna', unit: 'tooth' as const, amount: 10 }

beforeEach(() => { calls.length = 0 })

describe('saveStepRate', () => {
  it('a rule of a batch sends its label in the header the database reads', async () => {
    await saveStepRate({ ...rule, batch: 'bulk:b1' })
    expect(PAY_BATCH_HEADER).toBe('x-wivo-batch')
    expect(calls).toEqual([{ op: 'insert', row: expect.objectContaining({ org_id: 'clinic-1', profile_id: 'anna', amount: 10 }), headers: { 'x-wivo-batch': 'bulk:b1' } }])
  })

  it('a single add, and a change of one rule, send no header', async () => {
    await saveStepRate(rule)
    await saveStepRate({ ...rule, id: 'r1', amount: 12 })
    expect(calls.map(c => [c.op, c.headers])).toEqual([['insert', {}], ['update', {}]])
  })

  it('the label never goes into the row itself', async () => {
    await saveStepRate({ ...rule, batch: 'copy:c1:anna' })
    expect(calls[0].row).not.toHaveProperty('batch')
  })
})
