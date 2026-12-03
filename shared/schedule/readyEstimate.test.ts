import { describe, it, expect } from 'vitest'
import { estimateView, lateDaysOf, calendarDaysBetween, type ReadyEstimate } from './readyEstimate'

const est = (o: Partial<ReadyEstimate>): ReadyEstimate => ({
  job_id: 'j', estimate_at: '2026-12-04T10:00:00', latest_at: '2026-12-08T12:00:00', due_at: '2026-12-02T16:00:00',
  open_steps: 3, from_work: 2, from_lead: 0, from_usual: 1, unknown_steps: 0, calendar_hours: false, ...o,
})

describe('what the job page shows', () => {
  it('the date, "at the latest" when a later day, and the days after the due date', () => {
    const v = estimateView(est({}))
    expect(v.kind).toBe('date')
    if (v.kind !== 'date') return
    expect(v.date.getDate()).toBe(4)
    expect(v.latest?.getDate()).toBe(8)
    expect(v.lateDays).toBe(2)
    expect(v.basis).toEqual({ work: 2, lead: 0, usual: 1, due: 0 })
    expect(v.overdue).toBe(0)
  })

  it('no "at the latest" on the same day; not late before or on the due day', () => {
    const v = estimateView(est({ latest_at: '2026-12-04T15:00:00', due_at: '2026-12-04T08:00:00' }))
    expect(v).toMatchObject({ kind: 'date', latest: null, lateDays: 0 })
    expect(estimateView(est({ due_at: null }))).toMatchObject({ lateDays: 0 })
  })

  it('nothing when no step is open (ready) or there is no row; "not enough history" for a step with nothing to go on', () => {
    expect(estimateView(null)).toEqual({ kind: 'none' })
    expect(estimateView(est({ open_steps: 0, estimate_at: null }))).toEqual({ kind: 'none' })
    expect(estimateView(est({ unknown_steps: 1, estimate_at: null }))).toEqual({ kind: 'unknown', overdue: 0 })
  })

  it('sql/190: steps planned from their due dates, and the steps past their due date', () => {
    const v = estimateView(est({ from_due: 2, overdue_steps: 1 }))
    expect(v).toMatchObject({ kind: 'date', overdue: 1, basis: { work: 2, lead: 0, usual: 1, due: 2 } })
    expect(estimateView(est({ unknown_steps: 1, estimate_at: null, overdue_steps: 2 }))).toEqual({ kind: 'unknown', overdue: 2 })
  })

  it('the board\'s warning is the days late, or 0', () => {
    expect(lateDaysOf(est({}))).toBe(2)
    expect(lateDaysOf(est({ due_at: '2026-12-10T10:00:00' }))).toBe(0)
    expect(lateDaysOf(est({ unknown_steps: 1 }))).toBe(0)
    expect(lateDaysOf(undefined)).toBe(0)
  })

  it('calendar days, not 24-hour spans', () => {
    expect(calendarDaysBetween(new Date(2026, 11, 2, 23, 0), new Date(2026, 11, 3, 1, 0))).toBe(1)
    expect(calendarDaysBetween(new Date(2026, 11, 3, 1, 0), new Date(2026, 11, 3, 23, 0))).toBe(0)
  })
})
