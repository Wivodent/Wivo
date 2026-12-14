/**
 * The Done column's card views (Kevin, 2026-12-10): Full (the default, as
 * before), Compact (one line) and Custom (ticked fields, fixed order), kept
 * per person on this device; a click opens the job in every view.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Job } from '../../types/job'
import { t } from '@/lib/i18n'
import {
  DEFAULT_CHOICE, DEFAULT_CUSTOM, DONE_FIELDS, compactLine, customLines, doneCardKey, doneMatches, inOrder, parseChoice, toggleField,
  type DoneValues,
} from './doneCardView'

let money = true
let userId: string | null = 'u1'
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: (p: string) => (p === 'payments.read' ? money : p === 'jobs.write') }) }))
vi.mock('../../stores/useSettings', () => ({ useSettings: () => ({ settings: {} }), useWorkTypes: () => ({ hex: () => '#123456' }) }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: userId ? { id: userId } : null }) }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis', stages: [] }) }))
vi.mock('../../hooks/useCustomers', () => ({ useCustomers: () => ({ data: [{ id: 'c1', name: 'Hambakliinik OÜ' }] }) }))
vi.mock('../../hooks/useClinicProfiles', () => ({ useClinicProfiles: () => ({ data: [{ id: 'p1', full_name: 'Mari Tamm' }] }) }))
vi.mock('../../lib/sound', () => ({ playSound: () => {} }))
vi.mock('./JobCard', () => ({ JobCard: () => <span>FULL-CARD</span> }))
vi.mock('./RevisionBoardCard', () => ({ RevisionBoardCard: () => null }))
vi.mock('./MergedValmisCard', () => ({ MergedValmisCard: () => <span>FULL-MERGED</span> }))

const { DoneCard, DoneCardList, useDoneSearch } = await import('./DoneCard')
const { BoardColumn } = await import('./BoardColumn')

const job = {
  id: 'j1', status: 'valmis', job_code: 'TAL-26-0042', patsient: 'Anna Aavik', customer_id: 'c1', too: 'Kroon',
  work_items: [{ id: 'w1', too: 'Kroon', hambad: '11,21' }], hambad: '11,21', valmis_kuupaev: '2026-12-08', valmis_aeg: '2026-12-09T12:00:00Z',
  assigned_to: 'p1', materjal: 'Zirkoon', varv: 'A2', hind: 240, revisions: [],
} as unknown as Job

const values: DoneValues = {
  patient: 'Anna Aavik', client: 'Hambakliinik OÜ', work: 'Kroon ×2', teeth: '11, 21', jobCode: 'TAL-26-0042',
  finished: '8 Dec 2026', doer: 'Mari Tamm', material: 'Zirkoon', shade: 'A2', price: '240 €',
}

const store = new Map<string, string>()
beforeEach(() => {
  money = true
  userId = 'u1'
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) },
  })
})

describe('the choice', () => {
  it('is Full until the person chooses: nobody\'s view changes unasked', () => {
    expect(DEFAULT_CHOICE.view).toBe('full')
    expect(parseChoice(null)).toEqual(DEFAULT_CHOICE)
    expect(parseChoice('not json')).toEqual(DEFAULT_CHOICE)
    expect(parseChoice('{"view":"sideways"}').view).toBe('full')
  })

  it('is kept per person on this device; the fields come back in the fixed order, unknown ones dropped', () => {
    expect(doneCardKey('u1')).not.toBe(doneCardKey('u2'))
    expect(parseChoice(JSON.stringify({ view: 'custom', fields: ['price', 'patient', 'nonsense', 'teeth', 'patient'] })))
      .toEqual({ view: 'custom', fields: ['patient', 'teeth', 'price'] })
    expect(parseChoice(JSON.stringify({ view: 'compact' })).fields).toEqual(DEFAULT_CUSTOM)
  })

  it('ticking keeps the order fixed, so cards stay aligned', () => {
    expect(DONE_FIELDS).toEqual(['patient', 'client', 'work', 'teeth', 'jobCode', 'finished', 'doer', 'material', 'shade', 'price'])
    expect(toggleField(['shade', 'patient'] as never, 'client', true)).toEqual(['patient', 'client', 'shade'])
    expect(toggleField(['patient', 'client'], 'patient', false)).toEqual(['client'])
    expect(inOrder(['price', 'work'])).toEqual(['work', 'price'])
  })
})

describe('the cards', () => {
  it('Compact: one line patient · work (teeth), job number and finish date small', () => {
    expect(compactLine(values)).toEqual({ main: 'Anna Aavik · Kroon ×2 (11, 21)', small: 'TAL-26-0042 · 8 Dec 2026' })
    const html = renderToStaticMarkup(<DoneCard job={job} values={values} choice={{ view: 'compact', fields: [] }} />)
    expect(html).toContain('data-done-card="compact"')
    expect(html).toContain('Anna Aavik · Kroon ×2 (11, 21)')
    expect(html).toContain('TAL-26-0042 · 8 Dec 2026')
    expect(html).not.toContain('Zirkoon')
  })

  it('Custom: the ticked fields only, one line each in the fixed order, a dash for an empty one', () => {
    expect(customLines({ ...values, shade: '' }, ['shade', 'patient', 'client']).map(l => l.text)).toEqual(['Anna Aavik', 'Hambakliinik OÜ', '—'])
    const html = renderToStaticMarkup(<DoneCard job={job} values={values} choice={{ view: 'custom', fields: ['price', 'doer', 'patient'] }} />)
    const order = [...html.matchAll(/data-done-field="(\w+)"/g)].map(m => m[1])
    expect(order).toEqual(['patient', 'doer', 'price'])
    expect(html).toContain('Mari Tamm')
    expect(html).not.toContain('TAL-26-0042')
  })

  it('the column resolves the names once: client, who did it, finish date; the price only with payments.read', () => {
    const custom = { view: 'custom' as const, fields: [...DONE_FIELDS] }
    const html = renderToStaticMarkup(<DoneCardList jobs={[job]} choice={custom} onJobClick={() => {}} draggable={() => false} onDragStart={() => {}} onDragEnd={() => {}} />)
    for (const v of ['Anna Aavik', 'Hambakliinik OÜ', 'Kroon', '11, 21', 'TAL-26-0042', 'Mari Tamm', 'Zirkoon', 'A2', '240 €']) expect(html, v).toContain(v)
    money = false
    expect(renderToStaticMarkup(<DoneCardList jobs={[job]} choice={custom} onJobClick={() => {}} draggable={() => false} onDragStart={() => {}} onDragEnd={() => {}} />)).not.toContain('240 €')
  })
})

describe('the Done column', () => {
  const column = () => renderToStaticMarkup(
    <BoardColumn stage={{ key: 'valmis', label: 'Valmis', hex: '#000' } as never} wide
      entries={[{ type: 'job', job } as never]} onJobClick={() => {}} onStageChange={() => {}} />)

  it('Full by default: the board\'s own cards, two a row, as before; the chooser in the header', () => {
    const html = column()
    expect(html).toContain('FULL-CARD')
    expect(html).toContain('data-done-list="full"')
    expect(html).toMatch(/class="grid [^"]*grid-cols-2"/)
    expect(html).toContain('data-done-view-button')
    expect(html).toContain(t('doneCards.view'))
  })

  it('this person\'s Compact or Custom choice replaces the cards; another person keeps Full', () => {
    store.set(doneCardKey('u1'), JSON.stringify({ view: 'compact', fields: [] }))
    let html = column()
    expect(html).toContain('data-done-list="compact"')
    expect(html).toContain('Anna Aavik')
    expect(html).not.toContain('FULL-CARD')
    store.set(doneCardKey('u1'), JSON.stringify({ view: 'custom', fields: ['patient', 'jobCode'] }))
    html = column()
    expect(html).toContain('data-done-list="custom"')
    expect(html).toContain('TAL-26-0042')
    userId = 'u2'
    expect(column()).toContain('FULL-CARD')
  })

  it('only the Done column has the chooser', () => {
    const html = renderToStaticMarkup(<BoardColumn stage={{ key: 'disain', label: 'Disain', hex: '#000' } as never}
      entries={[{ type: 'job', job: { ...job, status: 'disain' } } as never]} onJobClick={() => {}} />)
    expect(html).not.toContain('data-done-view-button')
    expect(html).toContain('FULL-CARD')
  })
})

describe('the Done column\'s search (Gary)', () => {
  it('matches the patient, the client (name or case number), the job number in any spelling, or a work type', () => {
    const j = { patsient: 'Anna Aavik', job_code: 'TAL-26-0042', customer_ref: 'K-77', too: 'Kroon', work_items: [{ too: 'Kroon' }, { too: 'Sild' }] }
    expect(doneMatches(j, '', '')).toBe(true)
    expect(doneMatches(j, 'aavik', '')).toBe(true)
    expect(doneMatches(j, 'hamba', 'Hambakliinik OÜ')).toBe(true)
    expect(doneMatches(j, 'k-77', '')).toBe(true)
    for (const q of ['TAL-26-0042', 'tal260042', '26 0042', '0042']) expect(doneMatches(j, q, ''), q).toBe(true)
    expect(doneMatches(j, 'sild', '')).toBe(true)
    expect(doneMatches(j, 'Mari', 'Hambakliinik OÜ')).toBe(false)
    expect(doneMatches(j, '0043', '')).toBe(false)
  })

  it('filters the column\'s entries, client names looked up', () => {
    const other = { ...job, id: 'j2', patsient: 'Peeter Pann', customer_id: null, job_code: 'TAL-26-0050', too: 'Sild', work_items: [{ id: 'w', too: 'Sild' }] } as unknown as Job
    let seen: string[] = []
    const Probe = ({ q }: { q: string }) => { seen = useDoneSearch([{ type: 'job', job }, { type: 'job', job: other }], q).map(e => e.job.id); return null }
    renderToStaticMarkup(<Probe q="hambakliinik" />)
    expect(seen).toEqual(['j1'])
    renderToStaticMarkup(<Probe q="sild" />)
    expect(seen).toEqual(['j2'])
    renderToStaticMarkup(<Probe q="" />)
    expect(seen).toEqual(['j1', 'j2'])
  })

  it('the field is in the Done column\'s header only', () => {
    const done = renderToStaticMarkup(<BoardColumn stage={{ key: 'valmis', label: 'Valmis', hex: '#000' } as never} wide
      entries={[{ type: 'job', job } as never]} onJobClick={() => {}} />)
    expect(done).toContain('data-done-search')
    expect(done).toContain(t('doneCards.searchPlaceholder').replace('…', ''))
    const other = renderToStaticMarkup(<BoardColumn stage={{ key: 'disain', label: 'Disain', hex: '#000' } as never}
      entries={[]} onJobClick={() => {}} />)
    expect(other).not.toContain('data-done-search')
  })
})
