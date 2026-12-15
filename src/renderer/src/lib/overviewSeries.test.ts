/**
 * Overview v2's series (lib/overviewSeries): real counts only, the board's
 * own way of counting cards per step, and nothing drawn where there is no data.
 */
import { describe, it, expect } from 'vitest'
import type { Job } from '../types/job'
import type { Visit } from '../types/visit'
import { weeklyJobs, weeklyOutstanding, productionPipeline, planSeries, planDays, hasSignal, planHour, placeLabels, plannedVisit } from './overviewSeries'

const NOW = new Date('2026-12-16T12:00:00') // a Wednesday
const job = (id: string, status: string, over: Partial<Job> = {}): Job => ({
  id, job_code: id, patsient: id, too: 'Crown', hambad: '11', status, kuupaev: '2026-12-15', valmis_aeg: null,
  revisions: [], work_items: [], extras: [], hind: null, makstud: false, ...over,
} as unknown as Job)
const STAGES = [
  { key: 'disain', label: 'Disain', hex: '#6366f1' },
  { key: 'print', label: 'Printimine', hex: '#f59e0b' },
  { key: 'puhasta', label: 'Puhastamine', hex: '#3b82f6' },
  { key: 'valmis', label: 'Valmis', hex: '#22c55e' },
]

describe('weeklyJobs', () => {
  it('counts the jobs that came in each week, Monday first, oldest week first', () => {
    const jobs = [
      job('a', 'disain', { kuupaev: '2026-12-14' }), job('b', 'disain', { kuupaev: '2026-12-16' }),
      job('c', 'disain', { kuupaev: '2026-12-13' }), job('d', 'disain', { kuupaev: '2026-01-01' }), job('e', 'disain', { kuupaev: undefined }),
    ]
    const w = weeklyJobs(jobs, NOW, 4)
    expect(w).toHaveLength(4)
    expect(w.map(p => p.value)).toEqual([0, 0, 1, 2])
    expect(w[3].start.getDay()).toBe(1)
  })
  it('an empty clinic has no signal to draw', () => {
    expect(hasSignal(weeklyJobs([], NOW))).toBe(false)
  })
})

describe('weeklyOutstanding', () => {
  it('what is still owed, by the week its job came in; paid jobs add nothing', () => {
    const jobs = [
      job('a', 'valmis', { kuupaev: '2026-12-14', hind: 100 } as Partial<Job>),
      job('b', 'valmis', { kuupaev: '2026-12-08', hind: 50, makstud: true } as Partial<Job>),
    ]
    const w = weeklyOutstanding(jobs, [], [], NOW, 2)
    expect(w.map(p => p.value)).toEqual([0, 100])
  })
})

describe('productionPipeline', () => {
  it('the open steps in the clinic\'s order, counted as the board shows them; done as one number', () => {
    const jobs = [
      job('a', 'disain'), job('b', 'disain'), job('c', 'print'),
      // Done, with a remake open in Printing: the remake's card, in its step; the job counts as done.
      job('d', 'valmis', { revisions: [{ id: 'r', ts: '', status: 'print' }] } as Partial<Job>),
      job('e', 'valmis'), job('f', 'valmis'),
    ]
    const p = productionPipeline(jobs, STAGES, 'valmis', NOW)
    expect(p.steps.map(s => [s.label, s.count])).toEqual([['Disain', 2], ['Printimine', 2], ['Puhastamine', 0]])
    expect(p.done).toBe(3)
    // A tie goes to the earlier step.
    expect(p.busiest).toBe('disain')
  })
  it('a job with an open remake is shown by the remake alone, in the remake\'s step', () => {
    const p = productionPipeline([job('a', 'disain', { revisions: [{ id: 'r', ts: '', status: 'puhasta' }] } as Partial<Job>)], STAGES, 'valmis', NOW)
    expect(p.steps.map(s => s.count)).toEqual([0, 0, 1])
  })
  it('overdue by the deadline\'s own step; nothing busiest when nothing is open', () => {
    const p = productionPipeline([
      job('a', 'print', { valmis_aeg: '2026-12-15T10:00:00' }),
      job('b', 'print', { valmis_aeg: '2026-12-20T10:00:00' }),
      job('c', 'valmis', { valmis_aeg: '2026-12-01T10:00:00' }),
    ], STAGES, 'valmis', NOW)
    expect(p.steps.map(s => s.overdue)).toEqual([0, 1, 0])
    expect(productionPipeline([job('x', 'valmis')], STAGES, 'valmis', NOW).busiest).toBeNull()
  })
})

describe('planSeries', () => {
  const visit = (algus: string, staatus = 'planeeritud'): Visit => ({ id: algus, algus, staatus, kestus_min: 30 } as unknown as Visit)
  it('a day: due dates and visits per hour of the rail, the edges folded in; cancelled visits left out', () => {
    const jobs = [
      job('a', 'disain', { valmis_aeg: '2026-12-16T09:15:00' }),
      job('b', 'valmis', { valmis_aeg: '2026-12-16T09:45:00' }),
      job('c', 'disain', { valmis_aeg: '2026-12-16T06:00:00' }),
      job('d', 'disain', { valmis_aeg: '2026-12-17T09:00:00' }),
    ]
    const b = planSeries(jobs, [visit('2026-12-16T10:30:00'), visit('2026-12-16T10:40:00', 'tuhistatud'), visit('2026-12-16T21:00:00')], 'day', NOW, 8, 12)
    expect(b.map(x => x.at.getHours())).toEqual([8, 9, 10, 11])
    expect(b.map(x => x.jobs)).toEqual([1, 2, 0, 0])
    expect(b.map(x => x.visits)).toEqual([0, 0, 1, 1])
  })
  it('a week: seven days from Monday; a month: every day of it', () => {
    expect(planDays('week', NOW).map(d => d.getDate())).toEqual([14, 15, 16, 17, 18, 19, 20])
    expect(planDays('month', NOW)).toHaveLength(31)
    const b = planSeries([job('a', 'disain', { valmis_aeg: '2026-12-18T09:00:00' })], [], 'week', NOW, 8, 18)
    expect(b.map(x => x.jobs)).toEqual([0, 0, 0, 0, 1, 0, 0])
  })
  it('no data: every bucket zero, nothing to draw', () => {
    expect(hasSignal(planSeries([], [], 'day', NOW, 8, 18).map(x => ({ value: x.jobs + x.visits })))).toBe(false)
  })
})

describe('the day plan: which hour, which labels', () => {
  it('an item falls in the hour planSeries counts it in, the day\'s edges held', () => {
    expect(planHour(9 * 60 + 59, 8, 18)).toBe(1)
    expect(planHour(10 * 60, 8, 18)).toBe(2)
    expect(planHour(6 * 60, 8, 18)).toBe(0)      // before the first hour: the first
    expect(planHour(20 * 60, 8, 18)).toBe(9)     // after the last: the last
  })

  it('a cancelled visit is not on the plan', () => {
    expect(plannedVisit({ staatus: 'tuhistatud' } as Visit)).toBe(false)
    expect(plannedVisit({ staatus: 'toimunud' } as Visit)).toBe(true)
  })

  it('a label where it does not touch the one before and stays inside the chart', () => {
    // 100 px apart: 80 px labels fit (4 px between); 120 px ones do not, every other one does.
    const at = (w: number) => [100, 200, 300, 400].map(x => ({ x, w }))
    expect(placeLabels(at(80), 500)).toEqual([true, true, true, true])
    expect(placeLabels(at(120), 500)).toEqual([true, false, true, false])
    // Past an edge: none. No text: none.
    expect(placeLabels([{ x: 20, w: 60 }, { x: 480, w: 60 }, { x: 250, w: 0 }], 500)).toEqual([false, false, false])
  })
})
