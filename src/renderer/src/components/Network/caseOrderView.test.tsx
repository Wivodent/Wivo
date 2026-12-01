/**
 * The case order on both sides (the boards NetworkClient and NetworkInbox):
 * the mouth map read only, each item with its details and, where known, its
 * price; the clinic's footer (the discount, the price sent on Accept).
 */
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CaseOrderView } from './CaseOrderView'
import type { WivoOrderV3 } from '@shared/network/order'

const order: WivoOrderV3 = {
  format: 'wivo-order', version: 3, shade: null, due: null, patient_ref: 'P-0142', notes: null,
  items: [
    { work_type: 'Laminaat', teeth: '13,12,11', options: { finish: ['layered'] }, implants: '', abutment: null, restoration: 'veneer', shade: 'A1', material: 'e.max Press' },
    { work_type: 'Kroon', teeth: '21', options: {}, implants: '', abutment: null, restoration: 'crown', note: 'Match the veneers' },
  ],
}

describe('CaseOrderView', () => {
  it('each item with its work type, details, options and price; the footer under them', () => {
    const html = renderToStaticMarkup(
      <CaseOrderView order={order} toothChart={28} optionNames={it => (it.options.finish ?? []).map(o => o === 'layered' ? 'Layered' : o)}
        prices={[660, 180]} title="The case" footer={<p>Price sent on Accept 798 €</p>} />)
    expect(html).toContain('Laminaat')
    expect(html).toContain('e.max Press')
    expect(html).toContain('Layered')
    expect(html).toContain('Match the veneers')
    expect(html).toContain('660 €')
    expect(html).toContain('180 €')
    expect(html).toContain('Price sent on Accept 798 €')
  })
  it('no prices when they are not known one by one; the map is only shown (its teeth cannot be pressed)', () => {
    const html = renderToStaticMarkup(<CaseOrderView order={order} toothChart={28} optionNames={() => []} prices={null} />)
    expect(html).not.toContain('660 €')
    expect(html).not.toMatch(/<button(?![^>]*disabled)[^>]*data-case-fdi/)
  })
})
