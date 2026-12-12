/**
 * S5 (Kevin, 2026-12-04): booking a plan's visit. Picking a time warns when
 * the slot is taken (the clinic's chairs), outside its hours or on another
 * visit of the plan; the clinic's week shows the calendar's visits in red
 * with their type and length only (never who the patient is: the patient may
 * be looking), and where the visit fits in green.
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { setVisit, ordered, type BusyBlock, type OpeningHours, type VisitBoard } from '@shared/plan'
import { PlanWeekCalendar } from './PlanWeekCalendar'
import { PlanVisits, slotProblemText, type PlanVisitsProps } from './PlanVisits'
import { busyBlockOf } from './PlanVisitsStep'
import { t } from '@/lib/i18n'

vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true, moduleOn: () => true }) }))
vi.mock('./planJobsAuto', () => ({ useMakePlanJobs: () => ({ mutateAsync: async () => ({ made: [], failed: [] }), isPending: false }) }))

const MON = '2026-12-07'
const HOURS: OpeningHours = { tooajad: { 1: [{ algus: '08:00', lopp: '16:00' }], 2: [{ algus: '08:00', lopp: '16:00' }] }, kohti: 1, samm: 30 }
const block = (day: string, h: number, minutes: number, type: string | null): BusyBlock => ({ day, start: h * 60, end: h * 60 + minutes, minutes, type })
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

describe('the clinic’s week', () => {
  const html = renderToStaticMarkup(
    <PlanWeekCalendar day={MON} visit={{ seq: 1, day: MON, time: '10:00', minutes: 30 }} loading={false} hours={HOURS}
      busy={[block(MON, 9, 30, 'Check'), block('2026-12-08', 11, 60, null)]} plan={[{ seq: 2, day: '2026-12-08', start: 14 * 60, minutes: 30 }]}
      onWeek={() => {}} onPick={() => {}} />,
  )
  it('red: each visit with its type and length only; green: the free times, each a button that picks it', () => {
    expect(text(html)).toContain(t('plan.weekBooked', { type: 'Check', min: 30 }))
    expect(text(html)).toContain(t('plan.weekBooked', { type: t('plan.weekVisit'), min: 60 }))
    expect(html.match(/data-plan-week-busy/g)).toHaveLength(2)
    expect(html).toContain('data-plan-week-free="2026-12-07 08:00"')
    expect(html).not.toContain('data-plan-week-free="2026-12-07 09:00"')
    expect(html).toContain('data-plan-week-free="2026-12-07 09:30"')
    // Tuesday's own plan visit at 14:00 is not offered; Wednesday has no hours.
    expect(html).not.toContain('data-plan-week-free="2026-12-08 14:00"')
    expect(html).not.toContain('data-plan-week-free="2026-12-09')
    expect(html).toContain('data-plan-week-own="2"')
    expect(html).toContain('data-plan-week-this')
    expect(text(html)).toContain(t('plan.weekClosed'))
  })
  it('the visits come without names: the calendar is asked for id, start, length, type and status only', () => {
    const src = readFileSync(join(__dirname, 'PlanVisitsStep.tsx'), 'utf8')
    expect(src).toContain(".from('visits').select('id, algus, kestus_min, tyyp, staatus')")
    expect(src).not.toMatch(/from\('visits'\)\.select\('[^']*(patsient|markus|patient_id|arst)/)
    expect(Object.keys(busyBlockOf({ id: 'v', start: '2026-12-07T09:00:00', minutes: 30, type: 'Check' })).sort()).toEqual(['day', 'end', 'minutes', 'start', 'type'])
    expect(busyBlockOf({ id: 'v', start: '2026-12-07T09:00:00', minutes: 30, type: 'Check' })).toMatchObject({ day: MON, start: 540, end: 570 })
  })
  it('no hours set: says so, and only the visits are checked', () => {
    const none = renderToStaticMarkup(<PlanWeekCalendar day={MON} visit={{ seq: 1, day: MON, time: null, minutes: 30 }} loading={false} hours={null}
      busy={[]} plan={[]} onWeek={() => {}} onPick={() => {}} />)
    expect(none).toContain('data-plan-hours-unknown')
  })
})

describe('the warning under the visit', () => {
  it('a taken time, outside the hours, on a closed day, or on another visit of the plan: in words', () => {
    expect(slotProblemText({ kind: 'full', taken: 2, chairs: 2 })).toBe(t('plan.slotFull', { taken: 2, chairs: 2 }))
    expect(slotProblemText({ kind: 'outside', open: '08:00–16:00' })).toBe(t('plan.slotOutside', { hours: '08:00–16:00' }))
    expect(slotProblemText({ kind: 'closed' })).toBe(t('plan.slotClosed'))
    expect(slotProblemText({ kind: 'ownPlan', seq: 3 })).toBe(t('plan.slotOwnPlan', { n: 3 }))
  })

  it('shown under a visit whose time is taken, and only then', () => {
    const p: PlanVisitsProps = {
      optionLabel: 'A', items: [], closed: [], schedule: { rows: [], total: 0, deposit: 0 }, payMode: 'per_visit', instalmentMonths: null, payAllPct: 0,
      allAtOnceTotal: 0, deposit: 0, depositMoved: false, readOnly: false, today: MON, newId: () => 'x',
      onBoard: () => {}, onAutoSplit: () => {}, onPayMode: () => {}, onDeposit: () => {},
      board: { visits: [{ id: 'v1', seq: 1, kind: 'treatment', day: MON, time: null, chairMin: 30, bookedId: null }], steps: [] },
    }
    const first = ordered(p.board).visits[0]
    const board: VisitBoard = setVisit(p.board, first.id, { day: MON, time: '09:00' })
    const calendar = { hours: HOURS, onWeek: () => {}, busyOn: (d: string) => ({ loading: false, busy: d === MON ? [block(MON, 9, 30, 'Check')] : [] }) }
    const taken = renderToStaticMarkup(<PlanVisits {...p} board={board} calendar={calendar} />)
    expect(taken).toContain('data-plan-slot-warning')
    expect(text(taken)).toContain(t('plan.slotFull', { taken: 1, chairs: 1 }))
    const free = renderToStaticMarkup(<PlanVisits {...p} board={setVisit(board, first.id, { time: '10:00' })} calendar={calendar} />)
    expect(free).not.toContain('data-plan-slot-warning')
    // Read only (an accepted plan): no calendar, no warning.
    expect(renderToStaticMarkup(<PlanVisits {...p} board={board} calendar={calendar} readOnly />)).not.toContain('data-plan-slot-warning')
  })
})
