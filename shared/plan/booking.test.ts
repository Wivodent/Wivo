/**
 * S5 (Kevin, 2026-12-04): picking a plan visit's time warns when the slot is
 * taken (the clinic's chairs), outside the clinic's hours or on a closed day,
 * or on another visit of the same plan; the week shows where the visit fits.
 */
import { describe, expect, it } from 'vitest'
import { slotProblems, weekGrid, weekOf, isoWeekday, takenDuring, type BusyBlock, type OpeningHours } from './booking'

const HOURS: OpeningHours = {
  tooajad: { 1: [{ algus: '08:00', lopp: '16:00' }], 2: [{ algus: '10:00', lopp: '18:00' }], 3: [{ algus: '08:00', lopp: '16:00' }] },
  pausid: [{ algus: '12:00', lopp: '12:30' }], puhkused: ['2026-12-09'], kohti: 2, samm: 15,
}
// 2026-12-07 is a Monday.
const MON = '2026-12-07'
const busy = (day: string, from: string, minutes: number, type: string | null = 'Check'): BusyBlock => {
  const [h, m] = from.split(':').map(Number)
  return { day, start: h * 60 + m, end: h * 60 + m + minutes, minutes, type }
}

describe('the week and its days', () => {
  it('a week is Monday to Sunday', () => {
    expect(isoWeekday(MON)).toBe(1)
    expect(weekOf('2026-12-10')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(weekOf('2026-12-13')[0]).toBe(MON)
  })
})

describe('is this time free', () => {
  it('free: inside the hours, a chair free', () => {
    expect(slotProblems({ day: MON, time: '09:00', minutes: 30, busy: [busy(MON, '09:00', 30)], hours: HOURS })).toEqual([])
  })

  it('taken: as many visits at that time as the clinic has chairs; back to back is not a clash', () => {
    const two = [busy(MON, '09:00', 60), busy(MON, '09:30', 30)]
    expect(slotProblems({ day: MON, time: '09:15', minutes: 30, busy: two, hours: HOURS })).toEqual([{ kind: 'full', taken: 2, chairs: 2 }])
    expect(slotProblems({ day: MON, time: '10:00', minutes: 30, busy: two, hours: HOURS })).toEqual([])
    expect(takenDuring(two, MON, 8 * 60 + 30, 30)).toBe(0)
    // Two that follow each other inside the time are one chair at a time.
    expect(takenDuring([busy(MON, '09:00', 30), busy(MON, '09:30', 30)], MON, 9 * 60, 60)).toBe(1)
    expect(slotProblems({ day: MON, time: '09:00', minutes: 60, busy: [busy(MON, '09:00', 30), busy(MON, '09:30', 30)], hours: HOURS })).toEqual([])
    // No hours set: one chair.
    expect(slotProblems({ day: MON, time: '09:00', minutes: 30, busy: [busy(MON, '09:00', 30)], hours: null })).toEqual([{ kind: 'full', taken: 1, chairs: 1 }])
  })

  it('outside the hours (or over the lunch break), and a closed day or date', () => {
    expect(slotProblems({ day: MON, time: '15:45', minutes: 30, busy: [], hours: HOURS })).toEqual([{ kind: 'outside', open: '08:00–12:00, 12:30–16:00' }])
    expect(slotProblems({ day: MON, time: '11:45', minutes: 30, busy: [], hours: HOURS })[0]).toMatchObject({ kind: 'outside' })
    expect(slotProblems({ day: '2026-12-11', time: '10:00', minutes: 30, busy: [], hours: HOURS })).toEqual([{ kind: 'closed' }])
    expect(slotProblems({ day: '2026-12-09', time: '10:00', minutes: 30, busy: [], hours: HOURS })).toEqual([{ kind: 'closed' }])
  })

  it('no hours set: the hours are not checked, only the visits', () => {
    expect(slotProblems({ day: '2026-12-13', time: '22:00', minutes: 30, busy: [], hours: null })).toEqual([])
    expect(slotProblems({ day: '2026-12-13', time: '22:00', minutes: 30, busy: [], hours: { kohti: 3 } })).toEqual([])
  })

  it('another visit of the same plan at that time', () => {
    expect(slotProblems({ day: MON, time: '09:00', minutes: 45, busy: [], hours: HOURS, plan: [{ seq: 2, day: MON, start: 9 * 60 + 30, minutes: 30 }] }))
      .toEqual([{ kind: 'ownPlan', seq: 2 }])
  })

  it('no time yet: nothing to say', () => {
    expect(slotProblems({ day: MON, time: null, minutes: 30, busy: [busy(MON, '09:00', 30)], hours: null })).toEqual([])
  })
})

describe('the clinic’s week', () => {
  it('each day: its hours, its visits (type and length), the times this visit fits', () => {
    const g = weekGrid({ day: '2026-12-08', minutes: 60, hours: HOURS, busy: [busy(MON, '08:00', 60), busy(MON, '08:30', 60), busy('2026-12-08', '10:00', 30)] })
    expect(g.days.map(d => d.day)[0]).toBe(MON)
    expect(g.step).toBe(15)
    const mon = g.days[0]
    // 08:30-09:00 has two visits at once (two chairs): a 60-minute visit cannot start before 09:00.
    expect(mon.free).not.toContain(8 * 60)
    expect(mon.free).not.toContain(8 * 60 + 15)
    expect(mon.free).toContain(9 * 60)
    // Not over the lunch break, not past closing.
    expect(mon.free).not.toContain(11 * 60 + 30)
    expect(mon.free).toContain(12 * 60 + 30)
    expect(mon.free).toContain(15 * 60)
    expect(mon.free).not.toContain(15 * 60 + 15)
    // Tuesday: one visit and two chairs: still free.
    expect(g.days[1].free).toContain(10 * 60)
    // Wednesday 9 Dec is a closed date, Thursday to Sunday have no hours.
    expect(g.days[2]).toMatchObject({ closed: true, free: [] })
    expect(g.days[3]).toMatchObject({ closed: true, free: [] })
    expect(g.from).toBe(8 * 60)
    expect(g.to).toBe(18 * 60)
    // A visit carries its type and length, nothing about the patient.
    expect(Object.keys(mon.busy[0]).sort()).toEqual(['day', 'end', 'minutes', 'start', 'type'])
  })

  it('no hours set: 08:00-18:00 shown every day, free where no visit is', () => {
    const g = weekGrid({ day: MON, minutes: 30, hours: null, busy: [busy(MON, '07:00', 30)] })
    expect(g.from).toBe(7 * 60)
    expect(g.days.every(d => !d.closed)).toBe(true)
    expect(g.days[6].free[0]).toBe(8 * 60)
  })

  it('the plan’s own other visits are not offered', () => {
    const g = weekGrid({ day: MON, minutes: 30, hours: HOURS, busy: [], plan: [{ seq: 2, day: MON, start: 9 * 60, minutes: 60 }] })
    expect(g.days[0].free).not.toContain(9 * 60 + 15)
    expect(g.days[0].free).toContain(10 * 60)
  })
})
