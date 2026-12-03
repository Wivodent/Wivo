/**
 * A missing tooth is never lost without a word (2.4.2): a crown put on a tooth
 * marked missing used to drop the mark. The editor now asks (missingUnder):
 * an implant crown or a bridge pontic (bridgeOverMissing), and either keeps
 * the tooth marked missing.
 */
import { describe, expect, it } from 'vitest'
import { applyRestoration, bridgeOverMissing, extendItem, markMissing, missingUnder, ponticsOf } from './ops'
import type { CaseState } from './types'

const none: CaseState = { items: [], missing: [] }
const fifteenGone = markMissing(none, [15])

describe('missing teeth', () => {
  it('a crown, inlay, onlay, veneer or temporary on a missing tooth is asked about; other kinds are not', () => {
    for (const r of ['crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary'] as const) expect(missingUnder(fifteenGone, [14, 15], r)).toEqual([15])
    for (const r of ['implant_crown', 'bridge', 'implant_bridge', 'night_guard', 'denture_partial'] as const) expect(missingUnder(fifteenGone, [15], r)).toEqual([])
    expect(missingUnder(fifteenGone, [14, 16], 'crown')).toEqual([])
  })

  it('the bridge over a missing tooth reaches the nearest tooth that is there on each side (in chart order)', () => {
    expect(bridgeOverMissing(fifteenGone, [15])).toEqual([16, 15, 14])
    expect(bridgeOverMissing(markMissing(none, [15, 16]), [15])).toEqual([17, 16, 15, 14])
    expect(bridgeOverMissing(fifteenGone, [14, 15, 16])).toEqual([16, 15, 14])
  })

  it('no bridge where a side has no tooth left, or across both jaws', () => {
    expect(bridgeOverMissing(markMissing(none, [18]), [18])).toBeNull()
    expect(bridgeOverMissing(markMissing(none, [17, 18]), [17])).toBeNull()
    expect(bridgeOverMissing(markMissing(none, [15, 45]), [15, 45])).toBeNull()
  })

  it('"Implant crown": the tooth stays marked missing (it used to be dropped)', () => {
    const r = applyRestoration(fifteenGone, [15], { restoration: 'implant_crown' })
    expect(r.state.missing).toEqual([15])
    expect(r.state.items[0].implantaadid).toBe('15')
  })

  it('"Bridge pontic": the missing tooth is the pontic and stays marked missing', () => {
    const r = applyRestoration(fifteenGone, [14, 15, 16], { restoration: 'bridge' })
    expect(ponticsOf(r.state.items[0])).toEqual([15])
    expect(r.state.missing).toEqual([15])
  })

  it('an implant crown painted onto a missing tooth keeps the mark too', () => {
    const made = applyRestoration(markMissing(none, [15]), [16], { restoration: 'implant_crown' })
    const next = extendItem(made.state, made.made[0], [15])
    expect(next.missing).toEqual([15])
  })
})
