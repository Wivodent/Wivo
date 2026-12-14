/**
 * The week strip's arithmetic (weekStrip.ts): every week a Monday, and a
 * week's scroll position turns back into the same week at any width. The
 * browser test (dev/calendarWeek.browser.test.ts) checks the drawn grid.
 */
import { describe, it, expect } from 'vitest'
import { addWeeks, format } from 'date-fns'
import { WEEKS_RANGE, stripWeeks, weekIndex, weekAtScroll } from './weekStrip'

const day = (d: Date) => format(d, 'yyyy-MM-dd')

describe('the visits week strip', () => {
  // Sunday 13 December 2026: the day the grid showed Su 13 … Sa 19.
  const sunday = new Date(2026, 11, 13, 15, 0)
  const weeks = stripWeeks(sunday)
  const base = weeks[WEEKS_RANGE]

  it('this week and 13 on each side, every one a Monday', () => {
    expect(weeks).toHaveLength(WEEKS_RANGE * 2 + 1)
    expect(weeks.every(w => w.getDay() === 1)).toBe(true)
    // A Sunday belongs to the week that began the Monday before.
    expect(day(base)).toBe('2026-12-07')
    expect(day(stripWeeks(new Date(2026, 11, 14))[WEEKS_RANGE])).toBe('2026-12-14')
  })

  it('a week\'s place turns back into the same week at any width, fractional ones too', () => {
    for (const width of [1031.5, 1092, 1671.25]) {
      for (const w of weeks) {
        expect(day(weekAtScroll(weekIndex(w, base) * width, width, base))).toBe(day(w))
      }
    }
  })

  it('half a week either way still reads as the nearest week', () => {
    const w = addWeeks(base, 2)
    const x = weekIndex(w, base) * 1000
    expect(day(weekAtScroll(x + 400, 1000, base))).toBe(day(w))
    expect(day(weekAtScroll(x - 400, 1000, base))).toBe(day(w))
  })

  it('outside the strip: its nearest end, never past it', () => {
    expect(weekIndex(addWeeks(base, 40), base)).toBe(WEEKS_RANGE * 2)
    expect(weekIndex(addWeeks(base, -40), base)).toBe(0)
    expect(day(weekAtScroll(1e9, 1000, base))).toBe(day(weeks[WEEKS_RANGE * 2]))
  })
})
