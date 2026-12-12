/**
 * What a second screen shows (T2, sql/202): the PC's state and the device's
 * check. The device keeps only the known fields, with their types and
 * lengths, or nothing; a map is an SVG shown as a picture; a smile only a PNG
 * data URL; no patient name exists in it.
 */
import { describe, expect, it } from 'vitest'
import { parseScreenState, screenStateOf, screenTokenOf, screenUrl, svgPicture, type ScreenState } from './state'

const ID = '6f1c2b8e-1d2a-4c3b-9e4f-0a1b2c3d4e5f'
const PNG = 'data:image/png;base64,iVBORw0KGgo='
const view = { id: ID, label: 'A', heading: 'Option A', subtitle: null, lines: ['Crown · 11'], treatment: 900, discount: 0, total: 900, monthly: null, recommends: 'Dr. Kask recommends' }
const good = (): ScreenState => screenStateOf({
  lang: 'lv', doctor: 'Kask', views: [view], maps: ['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], smiles: [PNG],
  deposit: 100, validUntil: '2026-12-31', chosenId: null, theme: 'foam',
})

describe('the second screen\'s state', () => {
  it('the PC builds it from the patient view, with no patient name anywhere', () => {
    const s = good()
    expect(s).toMatchObject({ v: 1, lang: 'lv', theme: 'foam', options: [{ id: ID, label: 'A', map: expect.stringMatching(/^<svg/), smile: PNG }] })
    expect(Object.keys(s).sort()).toEqual(['chosenId', 'deposit', 'doctor', 'lang', 'options', 'theme', 'v', 'validUntil'])
    expect(parseScreenState(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })

  it('anything unexpected refuses the whole state', () => {
    const s = good() as unknown as Record<string, unknown>
    for (const bad of [
      { ...s, v: 2 }, { ...s, lang: 'de' }, { ...s, options: [] }, { ...s, deposit: 'x' },
      { ...s, options: [{ ...good().options[0], id: 'x' }] },
      { ...s, options: [{ ...good().options[0], label: 'E' }] },
      { ...s, options: [{ ...good().options[0], lines: [1] }] },
      { ...s, options: [{ ...good().options[0], total: Infinity }] },
    ]) expect(parseScreenState(bad)).toBeNull()
  })

  it('a map is only an SVG document, a smile only a PNG data URL; unknown fields and themes are dropped', () => {
    const o = good().options[0]
    const s = parseScreenState({ ...good(), patientName: 'Anna', theme: 'red', options: [{ ...o, map: '<img src=x onerror=alert(1)>', smile: 'https://example.com/a.png', extra: 1 }] })!
    expect(s.options[0].map).toBeNull()
    expect(s.options[0].smile).toBeNull()
    expect(s.theme).toBeNull()
    expect(JSON.stringify(s)).not.toMatch(/Anna|extra|onerror|example/)
  })

  it('the map is shown as a picture\'s address, never as markup', () => {
    expect(svgPicture('<svg><script>x</script></svg>')).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg%3E/)
  })

  it('the QR code\'s address: the clinic\'s web app, /screen, the code after # (never sent to the web server)', () => {
    const tok = 'c0'.repeat(32)
    expect(screenUrl('https://wivo.dentiks.lv/', tok)).toBe(`https://wivo.dentiks.lv/screen#${tok}`)
    expect(screenTokenOf(`#${tok}`)).toBe(tok)
    expect(screenTokenOf('#abc')).toBeNull()
    expect(screenTokenOf('')).toBeNull()
  })
})
