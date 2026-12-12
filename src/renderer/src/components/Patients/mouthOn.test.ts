/**
 * The time slider (docs/PLAN-PATIENT-CARD.md 8): mouthOn(day, …) is the
 * mouth as it was at the end of a day, from the dated jobs, the hand marks
 * and the tooth history entries (sql/184); mouthToday also draws the
 * history entries. Pure, no database.
 */
import { describe, expect, it } from 'vitest'
import { teethOf } from '@shared/case'
import type { Job } from '../../types/job'
import type { ManualToothStatus } from '../../types/teeth'
import { toothChains, type ToothHistoryRow } from '../../lib/toothHistory'
import { MOUTH_COLOR, finishedDay, jobFinishedOn, mouthDays, mouthOn, mouthToday, type DatedMark } from './mouthToday'

let n = 0
const job = (kuupaev: string, items: Record<string, unknown>[], extra: Partial<Job> = {}): Job => ({
  id: `j${++n}`, kuupaev, created_at: `${kuupaev}T10:00:00Z`, status: 'valmis', delivery_status: 'yle_antud', fitted_at: null,
  valmis_kuupaev: null, delivered_at: null,
  too: null, hambad: null, work_items: items.map((i, k) => ({ id: `i${k}`, too: 'Work', ...i })), case_meta: null,
  ...extra,
}) as unknown as Job

let h = 0
const entry = (fdi: number, happened_on: string, fields: Partial<ToothHistoryRow> = {}): ToothHistoryRow => ({
  id: `h${++h}`, patient_id: 'p1', fdi, happened_on, date_precision: 'day', source: 'note', state: null, material: null, body: '',
  amends: null, struck: false, created_at: `2026-12-0${Math.min(9, h % 9 + 1)}T10:00:${String(h).padStart(2, '0')}Z`, created_by: 'u1', created_by_name: 'Dr Kask',
  ...fields,
})

const toothOf = (m: ReturnType<typeof mouthToday>, t: number) => m.kase.items.find(i => teethOf(i).includes(t))
const noMarks = new Map<number, DatedMark>()
const none = new Map<number, ManualToothStatus>()

const crown2019 = job('2019-06-03', [{ restoration: 'crown', hambad: '21' }], { valmis_kuupaev: '2019-06-20' })
const bridge2026 = job('2026-11-02', [{ restoration: 'implant_bridge', hambad: '12,11,21', pontics: '11', implantaadid: '12,21' }],
  { status: 'disain', delivery_status: 'labor' })
const veneer = job('2026-10-14', [{ restoration: 'veneer', hambad: '13' }], { valmis_kuupaev: '2026-10-30' })

describe('mouthOn: the map on a day', () => {
  it('only the jobs received by then; the later job has not taken the tooth yet', () => {
    const m = mouthOn('2025-01-01', [crown2019, bridge2026, veneer], [], noMarks, 'valmis')
    expect(toothOf(m, 21)?.id).toBe(`${crown2019.id}:i0`)
    expect(m.kinds.get(`${crown2019.id}:i0`)).toBe('crown')
    expect(toothOf(m, 11)).toBeUndefined()
    expect(toothOf(m, 13)).toBeUndefined()
    expect(m.history.get(21)!.map(e => e.job.id)).toEqual([crown2019.id])
    // Today the bridge has it.
    expect(toothOf(mouthToday([crown2019, bridge2026, veneer], [], none, 'valmis'), 21)?.id).toBe(`${bridge2026.id}:i0`)
  })

  it('a job received but not finished by then is in production then, finished after', () => {
    expect(mouthOn('2026-10-20', [veneer], [], noMarks, 'valmis').kinds.get(`${veneer.id}:i0`)).toBe('planned')
    expect(mouthOn('2026-10-30', [veneer], [], noMarks, 'valmis').kinds.get(`${veneer.id}:i0`)).toBe('veneer')
    expect(mouthOn('2019-06-10', [crown2019], [], noMarks, 'valmis').colors.get(`${crown2019.id}:i0`)).toBe(MOUTH_COLOR.planned)
  })

  it('finished: by its done date, fitted or handed over; a finished job with no day counts from the day it came in', () => {
    expect(finishedDay(crown2019)).toBe('2019-06-20')
    expect(finishedDay(job('2020-01-01', [], { fitted_at: '2020-02-03T09:00:00Z' }))).toBe('2020-02-03')
    const undated = job('2021-05-05', [{ restoration: 'crown', hambad: '36' }])
    expect(jobFinishedOn(undated, 'valmis', '2021-05-05')).toBe(true)
    expect(jobFinishedOn(bridge2026, 'valmis', '2027-01-01')).toBe(false)
  })

  it('hand marks only once they were set; today every mark wins', () => {
    const marks = new Map<number, DatedMark>([[21, { staatus: 'puudub', updated_at: '2026-11-12T10:00:00Z' }]])
    expect(mouthOn('2025-01-01', [crown2019], [], marks, 'valmis').kase.missing).toEqual([])
    expect(mouthOn('2026-11-12', [crown2019], [], marks, 'valmis').kase.missing).toEqual([21])
    expect(mouthToday([crown2019], [], new Map([[21, 'puudub' as const]]), 'valmis').kase.missing).toEqual([21])
  })

  it('the same as today on today (nothing after it)', () => {
    const jobs = [crown2019, veneer]
    const today = mouthToday(jobs, [], none, 'valmis')
    const on = mouthOn('2099-01-01', jobs, [], noMarks, 'valmis')
    expect(on.kase).toEqual(today.kase)
    expect([...on.kinds]).toEqual([...today.kinds])
  })
})

describe('tooth history entries on the map (sql/184)', () => {
  it('"Crown, metal-ceramic . 2019 . imported" takes the tooth from its day; a later job wins it back', () => {
    const imported = entry(46, '2019-01-01', { source: 'imported', date_precision: 'year', state: 'crown', material: 'metal-ceramic' })
    const chains = toothChains([imported])
    const m = mouthToday([], [], none, 'valmis', chains)
    expect(toothOf(m, 46)).toMatchObject({ id: `hist:${imported.id}`, too: 'metal-ceramic' })
    expect(m.kinds.get(`hist:${imported.id}`)).toBe('crown')
    expect(m.shown.has('crown')).toBe(true)
    expect(toothOf(mouthOn('2018-12-31', [], [], noMarks, 'valmis', chains), 46)).toBeUndefined()
    const later = job('2024-03-01', [{ restoration: 'implant_crown', hambad: '46', implantaadid: '46' }], { valmis_kuupaev: '2024-03-20' })
    expect(toothOf(mouthToday([later], [], none, 'valmis', chains), 46)?.id).toBe(`${later.id}:i0`)
    expect(toothOf(mouthOn('2023-01-01', [later], [], noMarks, 'valmis', chains), 46)?.id).toBe(`hist:${imported.id}`)
  })

  it('missing and healthy: a missing tooth from its day; healthy clears an older job', () => {
    const lost = entry(36, '2015-04-01', { state: 'missing', source: 'imported' })
    expect(mouthToday([], [], none, 'valmis', toothChains([lost])).kase.missing).toEqual([36])
    const old = job('2010-01-01', [{ restoration: 'crown', hambad: '36' }])
    const removed = entry(36, '2012-01-01', { state: 'healthy' })
    expect(toothOf(mouthToday([old], [], none, 'valmis', toothChains([removed])), 36)).toBeUndefined()
    expect(toothOf(mouthOn('2011-01-01', [old], [], noMarks, 'valmis', toothChains([removed])), 36)).toBeDefined()
  })

  it('the newest correction counts; a struck entry counts for nothing; a plain note draws nothing', () => {
    const first = entry(16, '2018-01-01', { state: 'crown', material: 'gold' })
    const fix = entry(16, '2018-01-01', { state: 'inlay', material: 'gold', amends: first.id, created_at: '2026-12-09T10:00:00Z' })
    const m = mouthToday([], [], none, 'valmis', toothChains([first, fix]))
    expect(m.kinds.get(`hist:${first.id}`)).toBe('inlay')
    const struck = entry(16, '2018-01-01', { amends: first.id, struck: true, created_at: '2026-12-09T11:00:00Z' })
    expect(toothOf(mouthToday([], [], none, 'valmis', toothChains([first, fix, struck])), 16)).toBeUndefined()
    const note = entry(17, '2026-11-01', { body: 'Sensitive to cold' })
    expect(toothOf(mouthToday([], [], none, 'valmis', toothChains([note])), 17)).toBeUndefined()
  })
})

describe('mouthDays: the slider\'s stops', () => {
  it('every day before today something happened: jobs in and finished, history, marks, visits on teeth; sorted, once each', () => {
    const marks = new Map<number, DatedMark>([[47, { staatus: 'puudub', updated_at: '2026-11-12T10:00:00Z' }]])
    const days = mouthDays({
      jobs: [crown2019, veneer, bridge2026], marks, today: '2026-12-02',
      chains: toothChains([entry(46, '2019-01-01', { state: 'crown' })]),
      visits: [{ algus: '2026-11-20T10:30:00Z', teeth: [21] }, { algus: '2026-11-21T10:30:00Z', teeth: [] }, { algus: '2026-12-15T09:00:00Z', teeth: [21] }],
    })
    expect(days).toEqual(['2019-01-01', '2019-06-03', '2019-06-20', '2026-10-14', '2026-10-30', '2026-11-02', '2026-11-12', '2026-11-20'])
  })
})
