/**
 * The pay card's layout (Kevin's "JobPayCard", 12 Dec): the data was right,
 * the layout follows the image. A line in two parts, short chip dates, the
 * footer on one line, the chips explained one line each.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { format, parseISO } from 'date-fns'
import { t, dateLocale } from '@/lib/i18n'
import { chipDay, chipPeriod, payLineChip, payLineParts } from './JobPayCard'

const label = (k: string) => ({ disain: 'Disain', glazing: 'Glazing' } as Record<string, string>)[k] ?? k

describe('a line of the pay card', () => {
  it('a step line: the step bold, what it is for muted; a rule line its description alone', () => {
    expect(payLineParts({ description: 'Disain · Kroon + Sild', stageKey: 'disain' }, label)).toEqual({ name: 'Disain', detail: 'Kroon + Sild' })
    expect(payLineParts({ description: 'Disain', stageKey: 'disain' }, label)).toEqual({ name: 'Disain', detail: '' })
    expect(payLineParts({ description: 'Kroon, 4 teeth', stageKey: null }, label)).toEqual({ name: 'Kroon, 4 teeth', detail: '' })
  })

  it('chips as in the image: "earned 12 Dec", "in payout · Dec", "expected"; another year says it (in the app\'s language)', () => {
    const today = '2026-12-12'
    const f = (d: string, p: string) => format(parseISO(d), p, { locale: dateLocale })
    expect(chipDay('2026-12-12', today)).toBe(f('2026-12-12', 'd MMM'))
    expect(chipDay('2025-12-12', today)).toBe(f('2025-12-12', 'd MMM yyyy'))
    expect(chipDay('2025-12-12', today)).toContain('2025')
    expect(chipPeriod('2026-12-01', '2026-12-31', today)).toBe(f('2026-12-01', 'LLL'))
    expect(chipPeriod('2026-11-16', '2026-11-30', today)).toBe(`${f('2026-11-16', 'd MMM')}–${f('2026-11-30', 'd MMM')}`)
    expect(payLineChip({ status: 'earned', earnedOn: '2026-12-12', payoutPeriod: null }, today)).toBe(t('jobPay.earnedOn', { date: f('2026-12-12', 'd MMM') }))
    expect(payLineChip({ status: 'payout', earnedOn: '2026-12-02', payoutPeriod: { start: '2026-12-01', end: '2026-12-31' } }, today)).toBe(t('jobPay.inPayout', { period: f('2026-12-01', 'LLL') }))
    expect(payLineChip({ status: 'expected', earnedOn: null, payoutPeriod: null }, today)).toBe(t('jobPay.expected'))
  })
})

describe('the card', () => {
  const src = readFileSync(join(__dirname, 'JobPayCard.tsx'), 'utf8')

  it('one grid: dot, step, items and teeth, the chip in its own column, the amount right-aligned', () => {
    expect(src).toContain("grid-cols-[auto_minmax(0,auto)_minmax(0,1fr)_auto_auto]")
    expect(src).toContain('text-right text-sm font-semibold tabular-nums')
    expect(src).toMatch(/role="rowheader"[^>]*>\{nameOf\(p\)\}/)
  })

  it('the footer on one line: Earned (green) · Expected on the left, Job total on the right; the chips explained below', () => {
    expect(src).toContain("<span className=\"font-semibold text-ok\">{t('jobPay.earnedTotal')} {euro(pay.earned)}</span>")
    expect(src).toContain("t('jobPay.jobTotal')")
    for (const k of ['legendEarned', 'legendPayout', 'legendExpected', 'legendUndo']) expect(src).toContain(`t('jobPay.${k}')`)
    expect(src).not.toContain("t('jobPay.note')")
  })
})
