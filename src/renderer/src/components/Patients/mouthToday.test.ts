/** The patient's mouth today from every job (the board PatientMouth, Kevin 2026-12-01). */
import { describe, expect, it } from 'vitest'
import { teethOf } from '@shared/case'
import type { Job } from '../../types/job'
import type { ManualToothStatus } from '../../types/teeth'
import { MARKED_TREATED, MOUTH_COLOR, jobFinished, kindOf, mouthToday } from './mouthToday'

let n = 0
const job = (kuupaev: string, items: Record<string, unknown>[], extra: Partial<Job> = {}): Job => ({
  id: `j${++n}`, kuupaev, created_at: `${kuupaev}T10:00:00Z`, status: 'valmis', delivery_status: 'yle_antud', fitted_at: null,
  too: null, hambad: null, work_items: items.map((i, k) => ({ id: `i${k}`, too: 'Work', ...i })), case_meta: null,
  ...extra,
}) as unknown as Job

const toothOf = (m: ReturnType<typeof mouthToday>, t: number) => m.kase.items.find(i => teethOf(i).includes(t))
const none = new Map<number, ManualToothStatus>()

describe('mouthToday', () => {
  it('the latest job wins a tooth; older work keeps the teeth no later job took', () => {
    const old = job('2019-06-03', [{ restoration: 'crown', hambad: '21,22' }])
    const bridge = job('2026-12-01', [{ restoration: 'implant_bridge', hambad: '12,11,21', pontics: '11', implantaadid: '12,21' }], { status: 'disain', delivery_status: 'labor' })
    const m = mouthToday([bridge, old], [], none, 'valmis')
    expect(toothOf(m, 21)?.id).toBe(`${bridge.id}:i0`)
    expect(toothOf(m, 22)?.id).toBe(`${old.id}:i0`)
    expect(toothOf(m, 22)?.hambad).toBe('22')
    // The bridge is not finished: in production, in the planned colour; the crown is a crown.
    expect(m.kinds.get(`${bridge.id}:i0`)).toBe('planned')
    expect(m.colors.get(`${bridge.id}:i0`)).toBe(MOUTH_COLOR.planned)
    expect(m.kinds.get(`${old.id}:i0`)).toBe('crown')
    expect(toothOf(m, 11)?.pontics).toBe('11')
    // 21's history: the bridge (today) above the 2019 crown.
    const h = m.history.get(21)!
    expect(h.map(e => [e.job.id, e.current, e.done])).toEqual([[bridge.id, true, false], [old.id, false, true]])
  })

  it('an appliance takes no tooth; it is still in the tooth\'s history', () => {
    const crown = job('2025-01-05', [{ restoration: 'crown', hambad: '16' }])
    const guard = job('2026-02-01', [{ restoration: 'night_guard', hambad: '16,15,14' }])
    const m = mouthToday([crown, guard], [], none, 'valmis')
    expect(toothOf(m, 16)?.id).toBe(`${crown.id}:i0`)
    expect(toothOf(m, 15)).toBeUndefined()
    expect(m.history.get(16)!.map(e => e.job.id)).toEqual([guard.id, crown.id])
  })

  it('a tooth missing in a case stays missing until later work is made on it', () => {
    const a = job('2024-01-01', [{ restoration: 'crown', hambad: '46' }], { case_meta: { missing: [36, 26] } as never })
    const implant = job('2025-03-18', [{ restoration: 'implant_crown', hambad: '26', implantaadid: '26' }])
    const m = mouthToday([a, implant], [], none, 'valmis')
    expect(m.kase.missing).toEqual([36])
    expect(m.kinds.get(`${implant.id}:i0`)).toBe('implant')
    expect(m.shown.has('missing')).toBe(true)
  })

  it('a hand mark wins: missing, healthy (cleared), treated', () => {
    const a = job('2024-01-01', [{ restoration: 'crown', hambad: '16,46' }], { case_meta: { missing: [36] } as never })
    const marks = new Map<number, ManualToothStatus>([[16, 'puudub'], [36, 'terve'], [46, 'ravi'], [47, 'ravi']])
    const m = mouthToday([a], [], marks, 'valmis')
    expect(m.kase.missing).toEqual([16])
    expect(toothOf(m, 36)).toBeUndefined()
    const treated = m.kase.items.find(i => i.id === MARKED_TREATED)!
    expect(teethOf(treated)).toEqual([47, 46])
    expect(m.kinds.get(MARKED_TREATED)).toBe('treated')
    expect(m.kase.items.find(i => i.id === `${a.id}:i0`)).toBeUndefined()
  })

  it('finished: the last step, handed over or fitted', () => {
    expect(jobFinished({ status: 'valmis', delivery_status: 'labor', fitted_at: null } as never, 'valmis')).toBe(true)
    expect(jobFinished({ status: 'disain', delivery_status: 'yle_antud', fitted_at: null } as never, 'valmis')).toBe(true)
    expect(jobFinished({ status: 'disain', delivery_status: 'labor', fitted_at: '2026-01-01' } as never, 'valmis')).toBe(true)
    expect(jobFinished({ status: 'disain', delivery_status: 'labor', fitted_at: null } as never, 'valmis')).toBe(false)
  })

  it('kinds for the legend', () => {
    expect([kindOf('veneer'), kindOf('onlay'), kindOf('implant_crown'), kindOf('bridge'), kindOf('denture_full'), kindOf('crown'), kindOf(undefined)])
      .toEqual(['veneer', 'inlay', 'implant', 'bridge', 'denture', 'crown', 'crown'])
  })

  it('an old job with only its flat teeth still counts', () => {
    const legacy = { ...job('2020-05-05', []), work_items: [], too: 'Kroon', hambad: '11' } as unknown as Job
    const m = mouthToday([legacy], [], none, 'valmis')
    expect(toothOf(m, 11)).toBeDefined()
    expect(m.history.get(11)).toHaveLength(1)
  })
})
