/**
 * The Network client's phone screens (the canvas boards NetworkPhone and
 * NetworkClient, 2026-11-30): the status bar, the order's events in the
 * conversation, the list's search and tabs, the short title, "Order again"
 * and each item's price. The screens themselves: NetworkApp.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { againDraft, itemEstimates, listTabOf, orderEvents, orderMatches, orderTimeline, orderTitle, withEvents } from './clientOrderView'
import { caseOrder } from './orderView'
import { isIosSafari, runsInstalled } from './installPrompt'
import type { CatalogueItem, WivoOrderV2 } from '@shared/network/order'

const at = (d: string) => `2026-11-${d}T10:00:00Z`
const states = (steps: { key: string; state: string }[]) => steps.map(s => `${s.key}:${s.state}`)

describe('the status bar', () => {
  it('six steps on a wide screen; each done step with its date where Wivo has one', () => {
    const steps = orderTimeline({ status: 'in_progress', created_at: at('27'), notices: [{ kind: 'accepted', order_id: 'o', created_at: at('28') }] })
    expect(states(steps)).toEqual(['sent:done', 'accepted:done', 'production:current', 'shipped:todo', 'received:todo', 'fitted:todo'])
    expect(steps.map(s => s.at)).toEqual([at('27'), at('28'), null, null, null, null])
  })
  it('five on the phone: Received folded into Shipped, a delivery problem shown there', () => {
    expect(states(orderTimeline({ status: 'received', created_at: at('27') }, true))).toEqual(['sent:done', 'accepted:current', 'production:todo', 'shipped:todo', 'fitted:todo'])
    expect(states(orderTimeline({ status: 'ready', created_at: at('27') }, true))).toEqual(['sent:done', 'accepted:done', 'production:done', 'shipped:current', 'fitted:todo'])
    expect(states(orderTimeline({ status: 'problem', created_at: at('27') }, true))).toEqual(['sent:done', 'accepted:done', 'production:done', 'shipped:problem', 'fitted:todo'])
    expect(states(orderTimeline({ status: 'arrived', created_at: at('27'), received_at: at('30') }, true))).toEqual(['sent:done', 'accepted:done', 'production:done', 'shipped:done', 'fitted:current'])
  })
  it('all done once the client said Fitted; Needs adjustment leaves Fitted open', () => {
    const fitted = orderTimeline({ status: 'arrived', created_at: at('27'), fit: { decision: 'fitted', created_at: at('30') } })
    expect(fitted.every(s => s.state === 'done')).toBe(true)
    expect(fitted.at(-1)!.at).toBe(at('30'))
    expect(orderTimeline({ status: 'arrived', created_at: at('27'), fit: { decision: 'adjust', created_at: at('30') } }).at(-1)!.state).toBe('current')
  })
  it('a rejected or cancelled order has no steps (the screen says why)', () => {
    expect(orderTimeline({ status: 'rejected', created_at: at('27') })).toEqual([])
    expect(orderTimeline({ status: 'cancelled', created_at: at('27') })).toEqual([])
  })
})

describe('the order\'s events in its conversation', () => {
  const notices = [
    { kind: 'message', order_id: 'o', created_at: at('28'), reason: null },
    { kind: 'sent', order_id: 'o', created_at: at('29'), reason: null },
    { kind: 'accepted', order_id: 'o', created_at: at('27'), reason: null },
    { kind: 'accepted', order_id: 'other', created_at: at('27'), reason: null },
    { kind: 'connected', order_id: null, created_at: at('26'), reason: null },
    { kind: 'quoted', order_id: 'o', created_at: at('28'), reason: '75 €' },
  ]
  it('its sending and the changes of state, oldest first; never a message, a reminder or another order\'s', () => {
    expect(orderEvents('o', at('26'), notices).map(e => e.kind)).toEqual(['sent', 'accepted', 'quoted', 'shipped'])
    expect(orderEvents('o', at('26'), notices).find(e => e.kind === 'quoted')!.reason).toBe('75 €')
  })
  it('between the messages by time; an event first when they are at the same moment', () => {
    const rows = withEvents([{ id: 'm1', created_at: at('27') }, { id: 'm2', created_at: at('30') }], orderEvents('o', at('26'), notices))
    expect(rows.map(r => (r.type === 'event' ? r.event.kind : r.message.id))).toEqual(['sent', 'accepted', 'm1', 'quoted', 'shipped', 'm2'])
  })
})

describe('the order list', () => {
  it('Open while the clinic or the post has it, or something is wrong; Done once received, rejected or cancelled', () => {
    expect((['received', 'in_progress', 'ready', 'sent', 'problem'] as const).map(listTabOf)).toEqual(['open', 'open', 'open', 'open', 'open'])
    expect((['arrived', 'rejected', 'cancelled'] as const).map(listTabOf)).toEqual(['done', 'done', 'done'])
  })
  it('search: the reference, the work or the clinic, any case, every word', () => {
    const o = { patient_ref: 'TF-DE-261127-004', work_type: 'Zirconia crown' }
    expect(orderMatches(o, 'Dentiks', '')).toBe(true)
    expect(orderMatches(o, 'Dentiks', '261127')).toBe(true)
    expect(orderMatches(o, 'Dentiks', 'zirc dent')).toBe(true)
    expect(orderMatches(o, 'Dentiks', 'veneer')).toBe(false)
  })
  it('a short title from the items: a count of teeth, the one tooth, or the name alone', () => {
    const items = [
      { work_type: 'Laminaat', teeth: '13,12,11', options: {}, implants: '', abutment: null, restoration: 'veneer' },
      { work_type: 'Kroon', teeth: '21', options: {}, implants: '', abutment: null },
      { work_type: 'Night guard', teeth: '', options: {}, implants: '', abutment: null },
    ]
    expect(orderTitle(items, it => (it.restoration === 'veneer' ? 'Veneer' : it.work_type))).toBe('Veneer ×3 · Kroon 21 · Night guard')
  })
})

describe('Order again', () => {
  it('a case order: the same items for a new patient; never the reference, due date, notes or files', () => {
    const kase = { items: [
      { id: 'a', too: 'Implant crown', hambad: '36', restoration: 'implant_crown' as const, implantaadid: '36', kruvi: 'NB-RP', shade: { base: 'A2' }, materjal: 'Zirconia', note: 'Screw-retained' },
      { id: 'b', too: 'Bridge', hambad: '24,25,26', restoration: 'bridge' as const, bridge: true, pontics: '25' },
    ], missing: [] }
    const sent = caseOrder(kase, { shade: 'A1', due: '2026-12-04', patient_ref: 'P-0142', notes: 'Mrs smile line' })
    const d = againDraft(sent)
    expect(d.again).toBe(true)
    expect(d.order).toMatchObject({ patient_ref: '', due: null, notes: null, shade: 'A1' })
    expect(d.files).toBeUndefined()
    // Sent again as it was: the same items, word for word.
    expect(caseOrder(d.kase, { shade: 'A1', due: null, patient_ref: 'P-0200', notes: null }).items).toEqual(sent.items)
  })
  it('a one-work order (v2): its work, teeth, options, implants and abutment; a custom request keeps what it asks', () => {
    const v2: WivoOrderV2 = { format: 'wivo-order', version: 2, work_type: 'Implant crown', teeth: '36,46', options: { extra: ['glaze'] }, shade: null, due: '2026-12-01',
      patient_ref: 'R1', notes: 'old', implants: '36,46', abutment: { all: 'NB', teeth: { 46: 'RP' } } }
    const d = againDraft(v2)
    expect(d.order).toMatchObject({ work_type: 'Implant crown', teeth: '36,46', options: { extra: ['glaze'] }, patient_ref: '', due: null, notes: null })
    expect([d.implants, d.abutmentAll, d.abutmentTeeth, d.custom]).toEqual([[36, 46], 'NB', { 46: 'RP' }, false])
    // As one item of a case too, for a clinic on the case form now.
    expect(d.kase.items).toHaveLength(1)
    expect(d.kase.items[0]).toMatchObject({ too: 'Implant crown', hambad: '36,46', implantaadid: '36,46', kruvi: 'NB', kruvid: { 46: 'RP' } })
    const custom = againDraft({ ...v2, custom: true, work_type: 'Mouthguard', teeth: '', implants: '', abutment: null, notes: 'Red, 4 mm' })
    expect([custom.custom, custom.order.notes]).toEqual([true, 'Red, 4 mm'])
  })
})

describe('each item\'s price', () => {
  const cat = (name: string, price: number | null, form: CatalogueItem['price_form'] = 'exact'): CatalogueItem =>
    ({ name, teeth: 'tooth', groups: [], price, unit: 'hammas', price_form: form })
  const catalog = [cat('Laminaat', 220), cat('Kroon', 180), cat('Bar', 400, 'from')]
  const items = [
    { work_type: 'Laminaat', teeth: '13,12,11', options: {}, implants: '', abutment: null },
    { work_type: 'Kroon', teeth: '21', options: {}, implants: '', abutment: null },
  ]
  it('the catalogue\'s, only when they add up to the order\'s price', () => {
    expect(itemEstimates(catalog, items, 840)).toEqual([660, 180])
    expect(itemEstimates(catalog, items, 798)).toBeNull()
    expect(itemEstimates(catalog, items, null)).toBeNull()
  })
  it('none when an item is "from" a price or has none', () => {
    expect(itemEstimates(catalog, [...items, { work_type: 'Bar', teeth: '14', options: {}, implants: '', abutment: null }], 1240)).toBeNull()
    expect(itemEstimates([cat('Laminaat', null)], items.slice(0, 1), 660)).toBeNull()
  })
})

describe('installing the app (a PWA)', () => {
  it('knows when it runs installed, and Safari on an iPhone or iPad (which has no prompt)', () => {
    expect(runsInstalled({ matchMedia: () => ({ matches: true }) })).toBe(true)
    expect(runsInstalled({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } })).toBe(true)
    expect(runsInstalled({ matchMedia: () => ({ matches: false }), navigator: {} })).toBe(false)
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 5)).toBe(true)
    expect(isIosSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 5)).toBe(true)
    expect(isIosSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 0)).toBe(false)
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1', 5)).toBe(false)
  })
})

describe('the screens (read from the source)', () => {
  const app = readFileSync(join(__dirname, '../mobile/network/NetworkApp.tsx'), 'utf8')
  it('the tabs at the bottom, New order in the middle; the orders of every clinic in one list', () => {
    expect(readFileSync(join(__dirname, '../mobile/network/NetworkFrame.tsx'), 'utf8')).toContain('<BottomNav nav={nav} />')
    expect(app).toContain('<OrderList rows={rows} loading={loadingOrders} withClinic ')
  })
  it('New order in three steps; Order again fills it from the earlier order; changing the clinic keeps what was filled in', () => {
    expect(app).toContain("const [step, setStep] = useState<FormStep>('start')")
    expect(app).toContain('onAgain(againDraft(p))')
    expect(app).toContain('const changeClinic = onChangeClinic ? () => onChangeClinic(draftNow()) : undefined')
  })
  it('the order page: the five-step timeline on a phone, the conversation as its own screen with the events in it', () => {
    expect(app).toContain('<StatusTimeline steps={orderTimeline(timeline, !wide)} compact={!wide}')
    expect(app).toContain('const rows = withEvents(items, events)')
    expect(app).toContain('<OrderMessages api={api}')
  })
  it('the order form\'s mouth map: a finger holds a tooth before it sweeps, so a swipe scrolls the page', () => {
    expect(readFileSync(join(__dirname, '../mobile/network/NetworkCaseBuilder.tsx'), 'utf8')).toContain('onMenu={(tooth, x, y) => setMenu({ tooth, x, y })} holdToSelect ')
    const input = readFileSync(join(__dirname, '../components/NewJobWizard/case/useChartInput.ts'), 'utf8')
    expect(input).toContain("const touchAction: 'none' | 'pan-x pan-y' = disabled || holdToSelect ? 'pan-x pan-y' : 'none'")
    expect(input).toContain("window.addEventListener('touchmove', touchMove, { passive: false })")
  })
})
