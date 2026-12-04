/**
 * Treatment plans, release 3 (docs/PLAN-TREATMENT-PLAN.md 12, steps 7-8), on
 * screen (server-side, no browser): the Visits & payment board with the
 * board's Plan A (four visits, "paid at this visit" 678 / 0 / 988 / 798, the
 * deposit first in the schedule), the mark on work placed too early, the pay
 * modes; the Accept checklist in its states (with and without Edit payments,
 * the deposit moved, the problems, the agreement), the accepted result and the
 * visits left over; the accepted plan's "Invoice this visit"; the rows the
 * board is saved as; the PDF's visits and schedule in the plan's language; the
 * refusals in words.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { teethLabel } from '@shared/case'
import { emptyPublicService, type PublicService } from '@shared/portal/publicService'
import {
  PLAN_SETTINGS_DEFAULTS, boardFromSplit, moveStep, paymentSchedule, planMoney, setVisit, splitIntoVisits, splitOf, forbiddenWords,
  type VisitBoard,
} from '@shared/plan'
import { en } from '@shared/i18n/en'
import { et } from '@shared/i18n/et'
import { ru } from '@shared/i18n/ru'
import { t } from '@/lib/i18n'
import { newItem, withMaterial, type ItemDraft } from './planDraft'
import { PlanVisits, waitLabel, type PlanVisitsProps } from './PlanVisits'
import { PlanAccept, type PlanAcceptProps } from './PlanAccept'
import { boardFromRows, paymentRowsOf, rowsOfBoard, startOf, timeOf, type PlanPaymentRow, type PlanStepRow, type PlanVisitRow } from './planBoardRows'
import { planPdfHtml, scheduleHtml } from './planPdf'

vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true, moduleOn: () => true }) }))
// Making the jobs on Accept (T5) needs the settings store and the browser; these tests render no hook.
vi.mock('./planJobsAuto', () => ({ useMakePlanJobs: () => ({ mutateAsync: async () => ({ made: [], failed: [] }), isPending: false }) }))

const svc = (id: string, jarjekord: number, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, jarjekord), nimi: id, ...more })
const LIST: PublicService[] = [
  svc('Crown', 1, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('e.max crown', 2, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', materjalid: [
      { key: 'emax', nimi: 'e.max layered', hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('Implant', 3, { samm: [{ pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true }, { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', restoration: 'implant_crown', hind: 1150, materjalid: [] } }),
  svc('Bridge', 5, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'bridge', marks: 'restoration', restoration: 'bridge', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('Extraction', 6, { samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, materjalid: [] } }),
]
const byId = (id: string) => LIST.find(s => s.id === id)!
const ITEMS: ItemDraft[] = [
  newItem(byId('Extraction'), [47], null, 0),
  newItem(byId('Implant'), [36], null, 1),
  withMaterial(newItem(byId('Bridge'), [35, 36, 37], null, 2), byId('Bridge'), 'zr'),
  { ...withMaterial(newItem(byId('e.max crown'), [21, 22], null, 3), byId('e.max crown'), 'emax'), lab_note: 'contact light' },
  withMaterial(newItem(byId('Crown'), [17], null, 4), byId('Crown'), 'zr'),
]
const OPTION = { discount_pct: 5, discount_amount: null, items: ITEMS }
const SETTINGS = { ...PLAN_SETTINGS_DEFAULTS, planPayAllDiscountPct: 3 }
const CLOSED = ['2027-03-26', '2027-03-29']
let n = 0
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const BOARD: VisitBoard = boardFromSplit(splitIntoVisits(ITEMS, LIST, SETTINGS, '2026-12-14', CLOSED), newId)
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

const visitsProps = (over: Partial<PlanVisitsProps> = {}): PlanVisitsProps => {
  const board = over.board ?? BOARD
  const payMode = over.payMode ?? 'per_visit'
  return {
    optionLabel: 'A', board, items: ITEMS, closed: CLOSED, schedule: paymentSchedule(OPTION, splitOf(board), payMode, 500, SETTINGS),
    payMode, instalmentMonths: null, payAllPct: 3, allAtOnceTotal: 2875.08, deposit: 500, depositMoved: false, readOnly: false,
    today: '2026-12-11', newId, onBoard: () => {}, onAutoSplit: () => {}, onPayMode: () => {}, onDeposit: () => {}, ...over,
  }
}

describe('Visits & payment (step 3): the board\'s Plan A', () => {
  const html = renderToStaticMarkup(<PlanVisits {...visitsProps()} />)
  const words = text(html)

  it('four visits, each with its day, time, length and "paid at this visit" 678 / 0 / 988 / 798', () => {
    expect((html.match(/data-plan-visit="/g) ?? []).length).toBe(4)
    const paid = [...html.matchAll(/data-plan-paid-at="?[^>]*>([^<]+)</g)].map(m => m[1])
    expect(paid).toEqual([1, 2, 3, 4].map((_, i) => t('plan.paidAtVisit', { amount: ['678 €', '0 €', '988 €', '798 €'][i] })))
    expect((html.match(/data-plan-time/g) ?? []).length).toBe(4)
    expect(words).toContain(t('plan.afterDays', { n: 90 }))
    expect(words).toContain(t('plan.afterLabDays', { n: 9 }))
  })

  it('every piece of work is a draggable chip, Auto-split and + Visit are there, nothing is marked', () => {
    expect((html.match(/data-plan-chip=/g) ?? []).length).toBe(9)
    expect((html.match(/draggable="true"/g) ?? []).length).toBe(9)
    expect(html).toContain('data-plan-autosplit')
    expect(html).toContain('data-plan-add-visit')
    expect(html).not.toContain('data-plan-early')
    // The chips name the doctor's item and teeth, never a partner or a lab note.
    expect(words).toContain(`e.max crown · ${teethLabel([21, 22])}`)
    expect(words).not.toMatch(/Dentiks|contact light|org-dentiks/)
  })

  it('the schedule has the deposit first, then each visit, and adds up to 2 964', () => {
    const rows = html.slice(html.indexOf('data-plan-schedule'))
    expect(text(rows).indexOf(t('plan.depositRow'))).toBeLessThan(text(rows).indexOf(t('plan.visitN', { n: 1 })))
    expect(text(rows)).toContain(t('plan.onAccepting'))
    expect(text(rows)).toContain(t('plan.lessDeposit', { amount: '500 €' }))
    expect(html).toMatch(/data-plan-schedule-total[^>]*>2964 €</)
  })

  it('"How the patient pays": per visit, all at once with the clinic\'s discount; instalments only when the clinic has them on', () => {
    expect(words).toContain(t('plan.payPerVisit'))
    expect(words).toContain(t('plan.payAllAtOnceOff', { pct: 3, amount: '2875.08 €' }))
    expect(words).not.toContain(t('plan.payInstalmentsShort'))
    expect(html).not.toContain(t('plan.payInstalments', { months: 12, amount: '' }).slice(0, 6) + 'x')
    const on = text(renderToStaticMarkup(<PlanVisits {...visitsProps({ instalmentMonths: 12, payMode: 'instalments',
      schedule: paymentSchedule(OPTION, splitOf(BOARD), 'instalments', 500, { ...SETTINGS, planInstalments: 12 }) })} />))
    expect(on).toContain(t('plan.payInstalments', { months: 12, amount: '205.33 €' }))
  })

  it('a fit dragged before its scan is moved and marked, never refused', () => {
    const fit = BOARD.steps.find(s => s.title === 'Fit' && s.kind === 'fit' && s.chairMin === 45)!
    const moved = moveStep(BOARD, fit.id, BOARD.visits[0].id)
    const out = renderToStaticMarkup(<PlanVisits {...visitsProps({ board: moved })} />)
    expect((out.match(/data-plan-early(?!-)/g) ?? []).length).toBe(1)
    expect(out).toContain('data-plan-early-note')
    expect(text(out)).toContain(t('plan.earlyMark'))
  })

  it('read only (accepted): nothing moves; "Invoice this visit" for Edit payments where nothing is invoiced yet', () => {
    const timed = BOARD.visits.reduce((b, v) => setVisit(b, v.id, { time: '10:00' }), BOARD)
    const s = paymentSchedule(OPTION, splitOf(timed), 'per_visit', 500, SETTINGS)
    const payments: PlanPaymentRow[] = s.rows.map((r, i) => ({
      id: `pay-${i}`, org_id: 'org', plan_id: 'plan', seq: r.seq, kind: r.kind, plan_visit_id: null, due: r.due, amount: r.amount,
      deposit_applied: r.depositApplied, invoice_id: i === 0 ? 'inv-dep' : null,
    }))
    const out = renderToStaticMarkup(<PlanVisits {...visitsProps({ board: timed, readOnly: true, schedule: s,
      frozen: { payments, invoiceNo: id => (id === 'inv-dep' ? '2026-0007' : null), canInvoice: true, busyId: null, onInvoice: () => {} } })} />)
    expect(out).not.toContain('draggable="true"')
    expect(out).not.toContain('data-plan-autosplit')
    expect(text(out)).toContain(t('plan.invoicedNo', { number: '2026-0007' }))
    // Visits 1, 3 and 4 have something due; visit 2 has nothing.
    expect((out.match(/data-plan-invoice-visit/g) ?? []).length).toBe(3)
    const noMoney = renderToStaticMarkup(<PlanVisits {...visitsProps({ board: timed, readOnly: true, schedule: s,
      frozen: { payments, invoiceNo: () => null, canInvoice: false, busyId: null, onInvoice: () => {} } })} />)
    expect(noMoney).not.toContain('data-plan-invoice-visit')
  })
})

const acceptProps = (over: Partial<PlanAcceptProps> = {}): PlanAcceptProps => ({
  optionLabel: 'A', total: 2964, payModeLabel: t('plan.payPerVisit'), visits: 4, presented: true, deposit: 500, depositMoved: false,
  canPay: true, depositReceived: true, onDepositReceived: () => {}, method: 'kaart', onMethod: () => {}, agreed: false, onAgreed: () => {},
  problems: [], busy: false, error: null, onAccept: () => {}, ...over,
})
/** Whether the accept button is off (the attribute, not the class's disabled: style). */
const off = (html: string) => / disabled=""/.test(html.match(/<button[^>]*data-plan-accept-button[^>]*>/)![0])

describe('Accept (step 4): the checklist', () => {
  it('the PDF line is ticked by a presented snapshot; the button waits for the patient\'s agreement', () => {
    const html = renderToStaticMarkup(<PlanAccept {...acceptProps()} />)
    expect(text(html)).toContain(t('plan.checkPdf'))
    expect(text(html)).not.toContain(t('plan.checkPdfMissing'))
    expect(text(html)).toContain(t('plan.patientAgreed', { label: 'A' }))
    expect(off(html)).toBe(true)
    expect(text(html)).toContain(t('plan.acceptButton', { n: 4 }))
    const agreed = renderToStaticMarkup(<PlanAccept {...acceptProps({ agreed: true })} />)
    expect(off(agreed)).toBe(false)
    expect(text(renderToStaticMarkup(<PlanAccept {...acceptProps({ presented: false })} />))).toContain(t('plan.checkPdfMissing'))
  })

  it('with Edit payments: "received now" and the method; without: "Deposit invoiced; reception records the payment"', () => {
    const pay = renderToStaticMarkup(<PlanAccept {...acceptProps()} />)
    expect(text(pay)).toContain(t('plan.depositReceived', { amount: '500 €' }))
    expect(pay).toContain(`aria-label="${t('plan.depositMethod')}"`)
    const none = renderToStaticMarkup(<PlanAccept {...acceptProps({ canPay: false })} />)
    expect(text(none)).toContain(t('plan.depositReception', { amount: '500 €' }))
    expect(none).not.toContain(t('plan.depositMethod'))
    expect(text(renderToStaticMarkup(<PlanAccept {...acceptProps({ depositMoved: true })} />))).toContain(t('plan.depositMoved'))
    expect(text(renderToStaticMarkup(<PlanAccept {...acceptProps({ deposit: 0 })} />))).toContain(t('plan.noDeposit'))
  })

  it('a problem keeps the button off, even when agreed', () => {
    const html = renderToStaticMarkup(<PlanAccept {...acceptProps({ agreed: true, problems: [t('plan.untimed', { n: 2 })] })} />)
    expect(html).toContain('data-plan-problems')
    expect(off(html)).toBe(true)
  })

  it('accepted: booked, invoiced, the fingerprint; a new version\'s left-over visits listed to cancel or keep', () => {
    const result = { sha256: 'a'.repeat(64), visits_booked: 1, deposit_invoice: 'inv', deposit_number: '2026-0007', deposit_paid: false,
      deposit_moved: true, payment_plan: null, old_visits: [] }
    const html = renderToStaticMarkup(<PlanAccept {...acceptProps({ result, leftVisits: [{ id: 'v', algus: '2027-03-22T08:00:00Z' }], canCancelVisits: true })} />)
    expect(text(html)).toContain(t('plan.visitsBooked', { n: 1 }))
    expect(text(html)).toContain(t('plan.depositKept', { number: '2026-0007' }))
    expect(text(html)).toContain('a'.repeat(64))
    expect(html).toContain('data-plan-left-visits')
    expect(text(html)).toContain(t('plan.cancelThoseVisits'))
    const noRight = renderToStaticMarkup(<PlanAccept {...acceptProps({ result, leftVisits: [{ id: 'v', algus: '2027-03-22T08:00:00Z' }], canCancelVisits: false })} />)
    expect(text(noRight)).toContain(t('plan.askReceptionVisits'))
    expect(noRight).not.toContain(t('plan.cancelThoseVisits'))
  })
})

describe('the rows the board is saved as (sql/177)', () => {
  it('a day and a time on this computer\'s clock, and back', () => {
    const start = startOf('2026-12-14', '10:30')!
    expect(timeOf(start)).toBe('10:30')
    expect(startOf('2026-12-14', null)).toBeNull()
    expect(startOf('2026-12-14', '25:00')).toBeNull()
    expect(timeOf(null)).toBeNull()
  })

  it('visits, steps and the draft schedule, and the board again from them', () => {
    const timed = setVisit(BOARD, BOARD.visits[0].id, { time: '09:00' })
    const ids = { orgId: 'org', planId: 'plan', optionId: 'opt' }
    const { visits, steps } = rowsOfBoard(timed, ids, () => null)
    expect(visits.map(v => v.seq)).toEqual([1, 2, 3, 4])
    expect(visits[0].start).toBe(startOf(BOARD.visits[0].day, '09:00'))
    expect(visits[1].start).toBeNull()
    expect(steps).toHaveLength(9)
    const s = paymentSchedule(OPTION, splitOf(timed), 'per_visit', 500, SETTINGS)
    const pays = paymentRowsOf(s, timed, ids)
    expect(pays.map(p => [p.kind, p.amount, p.deposit_applied])).toEqual([['deposit', 500, 0], ['visit', 678, 500], ['visit', 0, 0], ['visit', 988, 0], ['visit', 798, 0]])
    expect(pays[1].plan_visit_id).toBe(timed.visits[0].id)

    const back = boardFromRows(visits.map(v => ({ ...v, visit_id: null })) as PlanVisitRow[],
      steps.map(x => ({ ...x, job_id: null })) as PlanStepRow[], 'opt', new Set(ITEMS.map(i => i.id)))
    expect(back.visits.map(v => [v.day, v.time])).toEqual(timed.visits.map(v => [v.day, v.time]))
    expect(back.steps.map(x => x.visitId).sort()).toEqual(timed.steps.map(x => x.visitId).sort())
  })
})

describe('the PDF\'s visits and schedule (8.6), in the plan\'s language', () => {
  const s = paymentSchedule(OPTION, splitOf(BOARD), 'per_visit', 500, SETTINGS)
  const schedule = { label: 'A', visits: BOARD.visits.map(v => ({ seq: v.seq, day: v.day, time: v.seq === 1 ? '10:00' : null })), rows: s.rows, total: s.total }

  it('in each of the four languages: the visits, the deposit first, the total; no partner, no lab note', () => {
    for (const lang of ['en', 'et', 'ru', 'lv'] as const) {
      const html = scheduleHtml(lang, schedule)
      expect(html, lang).toContain(planMoney(lang, 2964))
      expect(html, lang).toContain('10:00')
      expect(html).not.toMatch(/Dentiks|contact light|org-dentiks/)
    }
    expect(text(scheduleHtml('lv', schedule))).toContain('Vizīte 1')
    expect(text(scheduleHtml('lv', schedule))).toContain('Avanss, kad pieņemat plānu')
    expect(text(scheduleHtml('et', schedule))).toContain('Visiidil 3')
  })

  it('the PDF holds the section only once the plan is split', () => {
    const base = { lang: 'en' as const, clinicName: 'C', patientName: 'Anna', doctorName: 'Kask', today: '2026-12-11', version: 1, title: null, note: null,
      validUntil: null, deposit: 500, vat: 'included' as const, options: [], maps: [] }
    expect(planPdfHtml({ ...base, schedule })).toContain('class="sched"')
    expect(planPdfHtml(base)).not.toContain('class="sched"')
  })
})

describe('the words of release 3 (14)', () => {
  it('no plan key added here says "generated", "AI", "suggested", "best" in en, et or ru', () => {
    for (const dict of [en, et, ru] as Record<string, string>[]) {
      for (const [k, v] of Object.entries(dict)) {
        if (k.startsWith('plan.') || k.startsWith('planPrice.')) expect(forbiddenWords(v), `${k}: ${v}`).toEqual([])
      }
    }
  })
})

describe('the accepted plan\'s schedule and the refusals in words', async () => {
  const { frozenSchedule, acceptError } = await import('./PlanVisitsStep')

  it('the accepted schedule is the database\'s rows, in their order, with each visit\'s number', () => {
    const rows: PlanPaymentRow[] = [
      { id: 'b', org_id: 'o', plan_id: 'p', seq: 2, kind: 'visit', plan_visit_id: BOARD.visits[0].id, due: '2026-12-14', amount: '678.00', deposit_applied: '500.00', invoice_id: null },
      { id: 'a', org_id: 'o', plan_id: 'p', seq: 1, kind: 'deposit', plan_visit_id: null, due: '2026-12-11', amount: '500.00', deposit_applied: '0.00', invoice_id: 'inv' },
    ]
    const s = frozenSchedule(rows, BOARD)
    expect(s.rows.map(r => [r.kind, r.amount, r.visitSeq, r.due])).toEqual([['deposit', 500, null, null], ['visit', 678, 1, '2026-12-14']])
    expect(s.total).toBe(1178)
    expect(s.deposit).toBe(500)
  })

  it('each refusal of the database is said in words, never a migration or a code', () => {
    expect(acceptError({ hint: 'fresh_code_required', message: 'x' })).toBe(t('plan.errFreshCode'))
    expect(acceptError({ hint: 'prices_expired' })).toBe(t('plan.errPricesExpired'))
    expect(acceptError({ hint: 'visit_without_time' })).toBe(t('plan.errVisitTime'))
    expect(acceptError({ hint: 'step_without_visit' })).toBe(t('plan.errUnplaced'))
    expect(acceptError({ hint: 'not_agreed' })).toBe(t('plan.errNotAgreed'))
    expect(acceptError({ hint: 'plan_frozen' })).toBe(t('plan.errFrozen'))
    expect(acceptError(new Error('boom'))).toContain(t('plan.acceptFailed', { reason: '' }).trim().slice(0, 10))
  })
})

describe('test feedback D1, E1, E2, E3 on the board', () => {
  it('"Paid here" per treatment: a share per visit, and a sum that is not 100 is named', () => {
    const implant = BOARD.steps.filter(s => s.itemId === ITEMS[1].id)
    const ok = renderToStaticMarkup(<PlanVisits {...visitsProps()} />)
    expect(ok).toContain('data-plan-paid-here')
    expect(ok).not.toContain('data-plan-pay-problem')
    const off = { ...BOARD, steps: BOARD.steps.map(s => (s.id === implant[0].id ? { ...s, payPct: 30 } : s)) }
    const bad = renderToStaticMarkup(<PlanVisits {...visitsProps({ board: off })} />)
    expect(bad).toContain('data-plan-pay-problem')
    expect(text(bad)).toContain(t('plan.paidHereSum', { n: 30 }))
  })

  it("a wait says its unit, and a partner's wait waits for the partner", () => {
    expect(waitLabel({ days: 0, lab: false, unit: 'hours', n: 4 })).toBe(t('plan.afterHours', { n: 4 }))
    expect(waitLabel({ days: 90, lab: false, unit: 'months', n: 3 })).toBe(t('plan.afterMonths', { n: 3 }))
    expect(waitLabel({ days: 14, lab: false, unit: 'weeks', n: 2 })).toBe(t('plan.afterWeeks', { n: 2 }))
    expect(waitLabel({ days: 9, lab: true })).toBe(t('plan.afterLabDays', { n: 9 }))
    expect(waitLabel({ days: 0, lab: true, partner: true })).toBe(t('plan.waitPartner'))
  })

  it('the usual lab wait is a hint beside a lab wait only, never beside healing', () => {
    const html = renderToStaticMarkup(<PlanVisits {...visitsProps({ labHint: () => ({ days: 6, jobs: 12, source: 'steps' }) })} />)
    const hints = html.match(/data-plan-lab-hint/g) ?? []
    const labVisits = BOARD.visits.filter(v => BOARD.steps.some(s => s.visitId === v.id && s.waitLab))
    expect(hints).toHaveLength(labVisits.length)
    expect(text(html)).toContain(t('plan.labHintSteps', { n: 6 }))
  })
})

describe('D2 (sql/198): the online booking fee on the board and at Accept', () => {
  const fee = { amount: 60, paidAt: '2026-11-20T10:00:00Z' }
  it('the board says the fee is credited and that the deposit includes it', () => {
    const words = text(renderToStaticMarkup(<PlanVisits {...visitsProps({ bookingFee: fee })} />))
    expect(words).toContain(t('plan.inclBookingFee', { amount: '60 €' }))
    expect(renderToStaticMarkup(<PlanVisits {...visitsProps({ bookingFee: fee })} />)).toContain('data-plan-booking-fee')
    expect(renderToStaticMarkup(<PlanVisits {...visitsProps()} />)).not.toContain('data-plan-booking-fee')
  })
  it('Accept asks only for the rest of the deposit; a fee that covers it ticks the line', () => {
    const words = text(renderToStaticMarkup(<PlanAccept {...acceptProps({ bookingFee: fee })} />))
    expect(words).toContain(t('plan.depositReceived', { amount: '440 €' }))
    expect(words).toContain(t('plan.bookingFeeOnDeposit', { amount: '60 €' }))
    const covered = text(renderToStaticMarkup(<PlanAccept {...acceptProps({ deposit: 60, bookingFee: fee })} />))
    expect(covered).toContain(t('plan.depositByBookingFee', { amount: '60 €' }))
    const done = text(renderToStaticMarkup(<PlanAccept {...acceptProps({ result: { visits_booked: 4, sha256: 'abc', booking_fee: 60 } as never })} />))
    expect(done).toContain(t('plan.bookingFeeCredited', { amount: '60 €' }))
  })
  it('a visit item at the visit of a treatment is marked "already included"', () => {
    const first = BOARD.steps[0].itemId
    const html = renderToStaticMarkup(<PlanVisits {...visitsProps({ includedIn: new Map([[first, 'Crown']]) })} />)
    expect(text(html)).toContain(t('plan.alreadyIncluded', { service: 'Crown' }))
  })
})
