/**
 * Today's maps stay byte-equal (docs/PLAN-TREATMENT-PLAN.md §12 step 2): the
 * treatment plan layer is drawn only when a caller passes one. The hashes
 * below were taken from the maps BEFORE the plan layer existed (the
 * whole markup, hashed, so the file stays small); a change to what an
 * existing caller sees fails here.
 */
import { describe, it, expect, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { renderToStaticMarkup } from 'react-dom/server'
import { chartTeeth, type CaseState } from '@shared/case'
import { MouthMap } from './MouthMap'
import { SquareChart } from './SquareChart'

vi.mock('@/lib/mouthMap', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/mouthMap')>()
  // The pictures' urls depend on the bundler; the layout is what is drawn.
  return { ...real, mapImage: (name: string) => ({ src: `/${name}.png`, srcSet: '' }) }
})

const kase: CaseState = {
  items: [
    { id: 'a', too: 'Kroon', hambad: '11,21', restoration: 'crown', materjal: 'Zirconia' },
    { id: 'b', too: 'Sild', hambad: '35,36,37', restoration: 'bridge', pontics: '36' },
    { id: 'c', too: 'Implantaadikroon', hambad: '46', restoration: 'implant_crown', implantaadid: '46', implantSpecs: { 46: { connection: 'screw_crown' } } },
    { id: 'd', too: 'Öökaitse', hambad: '17,16,15,14,13,12,11,21,22,23,24,25,26,27', restoration: 'night_guard' },
  ],
  missing: [47, 18],
}
const colors = new Map([['a', '#6d4fd8'], ['b', '#b8580f'], ['c', '#2563c4'], ['d', '#0f7a5c']])
const noop = () => {}
const sha = (html: string): string => createHash('sha256').update(html).digest('hex').slice(0, 16)
const base = { kase, colors, selection: [11, 12], anchor: 22, activeId: 'b', onTooth: noop, onSweep: noop, onMenu: noop }

describe('the maps an existing caller draws are unchanged', () => {
  it('the mouth map, 28 and 32 teeth, mirrored, read only', () => {
    expect(sha(renderToStaticMarkup(<MouthMap {...base} mirror={false} chart={chartTeeth(28, kase)} />))).toMatchInlineSnapshot(`"e35d26fa58211e4c"`)
    expect(sha(renderToStaticMarkup(<MouthMap {...base} mirror chart={chartTeeth(32, kase)} />))).toMatchInlineSnapshot(`"3c3de290893a5277"`)
    expect(sha(renderToStaticMarkup(<MouthMap {...base} mirror={false} readOnly noGroupLegend chart={chartTeeth(28, kase)} />))).toMatchInlineSnapshot(`"c3bc46ad4b781ce5"`)
  })

  it('the square chart', () => {
    expect(sha(renderToStaticMarkup(<SquareChart {...base} mirror={false} chart={chartTeeth(28, kase)} />))).toMatchInlineSnapshot(`"79e615fd91392975"`)
    expect(sha(renderToStaticMarkup(<SquareChart {...base} mirror minWidth={320} chart={chartTeeth(32, kase)} />))).toMatchInlineSnapshot(`"6b0dcad362f3ec18"`)
  })
})
