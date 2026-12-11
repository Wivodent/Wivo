/**
 * Who pays for a remake (2.5.0): the app's rule is sql/210's
 * revision_charged (the same cases as sql/test/revisionBilling.test.ts).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PriceBook } from '@shared/pricing/priceBook'
import type { Revision } from '../types/job'
import { revisionCharged, revisionCharge, revisionChargesTotal, revisionListPrice } from './revisionBilling'

const REVISIONS = [
  { id: 'r-old', ts: '2026-11-02T10:00:00Z', note: 'fit', price: 80 },
  { id: 'r-lab', ts: '2026-12-02T10:00:00Z', note: 'shade', price: 40, bill_to: 'lab', client_price: 70 },
  { id: 'r-client', ts: '2026-12-03T10:00:00Z', note: 'chipped', price: 30, bill_to: 'client', client_price: 55.5 },
  { id: 'r-zero', ts: '2026-12-04T10:00:00Z', note: 'free', price: 10, bill_to: 'client', client_price: 0 },
] as Revision[]

const book: PriceBook = {
  workTypes: [{ nimi: 'Kroon', hex: '#111', hind: 100, hinnaTyyp: 'hammas' }] as PriceBook['workTypes'],
  materialPrices: {}, hambaHind: 0, kiirtooKordaja: 1.5, designFee: 0, mudeliHind: 20, options: [],
}

describe('who pays for a remake', () => {
  it('charged: "client" with a client price above 0, as sql/210 says', () => {
    expect(REVISIONS.map(revisionCharged)).toEqual([false, false, true, false])
    expect(REVISIONS.map(revisionCharge)).toEqual([0, 0, 55.5, 0])
    expect(revisionChargesTotal({ revisions: REVISIONS })).toBe(55.5)
    expect(revisionChargesTotal({} as { revisions: Revision[] })).toBe(0)
  })

  it('the client price starts at the price list: its items, its rush and model', () => {
    const items = [{ id: 'a', too: 'Kroon', hambad: '11,21' }]
    expect(revisionListPrice({ work_items: items }, book)).toBe(200)
    expect(revisionListPrice({ work_items: items, kiirtoo: true, mudel: true }, book)).toBe(320)
    // Nothing to price: no start, the price is typed.
    expect(revisionListPrice({ work_items: [] }, book)).toBeNull()
    expect(revisionListPrice({ work_items: [{ id: 'b', too: 'Unknown', hambad: '11' }] }, book)).toBeNull()
  })

  it('the remake editor asks who pays only of someone who sees prices, and saves the client price', () => {
    const src = readFileSync(join(__dirname, '../components/JobDetail/RevisionEditFullscreen.tsx'), 'utf8')
    expect(src).toContain("{ bill_to: 'client' as const, client_price: clientPrice }")
    expect(src).toContain('{money && (')
  })
})
