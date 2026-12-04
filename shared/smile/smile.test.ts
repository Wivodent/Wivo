import { describe, expect, it } from 'vitest'
import { forbiddenWords } from '../plan/wording'
import { PLAN_LANGS } from '../portal/publicService'
import {
  DEFAULT_NATURAL_SHADE, SHADE_FAMILIES, SHADE_LAB, SMILE_SHADES, SMILE_TEXT, faceDefault, faceName, faceOf, labToLinear, parseFace, shadeCode, shadeHex,
  smileTeeth, smileTeethKey, toSrgbByte, type SmileItem,
  A1_BELOW_SCLERA, DEFAULT_SCLERA, shadeFamilyOf, type Lab, NEUTRAL_SCLERA, cervicalOf, faceShadeLab, incisalOf,
} from '.'

const item = (more: Partial<SmileItem>): SmileItem => ({ teeth: [], arch: null, mark: 'restoration', restoration: 'crown', shade: null, whitening: false, ...more })
const at = (teeth: ReturnType<typeof smileTeeth>, fdi: number) => teeth.find(t => t.fdi === fdi)!

describe('the shades (approximate, for an illustration)', () => {
  it('Kevin\'s values are the table\'s, and lighter shades come out lighter', () => {
    expect(SHADE_LAB.A1).toEqual({ L: 80, a: 0.5, b: 13 })
    expect(SHADE_LAB['A3.5']).toEqual({ L: 71, a: 3, b: 24 })
    expect(SHADE_LAB.B1).toEqual({ L: 81, a: -0.5, b: 9 })
    const lum = (c: string) => labToLinear(SHADE_LAB[c]).reduce((a, b) => a + b, 0)
    expect(lum('0M3')).toBeGreaterThan(lum('B1'))
    expect(lum('A1')).toBeGreaterThan(lum('A3'))
    expect(lum('A3')).toBeGreaterThan(lum('A3.5'))
  })
  it('L* 100 is white, L* 0 black', () => {
    expect(labToLinear({ L: 100, a: 0, b: 0 }).map(toSrgbByte)).toEqual([255, 255, 255])
    expect(labToLinear({ L: 0, a: 0, b: 0 }).map(toSrgbByte)).toEqual([0, 0, 0])
  })
  it('a typed shade is read as its code; an unknown one is none (drawn in the default)', () => {
    expect(shadeCode(' a3,5 ')).toBe('A3.5')
    expect(shadeCode('0m1')).toBe('0M1')
    expect(shadeCode('OM2')).toBe('0M2')
    expect(shadeCode('3M2')).toBeNull()
    expect(shadeCode('A2.5')).toBeNull()
    expect(shadeHex('3M2')).toBe(shadeHex(DEFAULT_NATURAL_SHADE))
    expect(shadeHex('A1')).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('Now and After', () => {
  it('Now: the mouth record, natural shade (A3 when none), missing teeth as gaps; the plan changes nothing', () => {
    const now = smileTeeth({ view: 'now', missingToday: [36], natural: null, items: [item({ teeth: [11], shade: 'A1' })] })
    expect(now).toHaveLength(32)
    expect(at(now, 11)).toMatchObject({ shown: true, shade: 'A3', planned: false })
    expect(at(now, 36).shown).toBe(false)
    expect(at(smileTeeth({ view: 'now', missingToday: [], natural: 'B1', items: [] }), 21).shade).toBe('B1')
  })
  it('After: crowns, bridges (pontics too) and implant crowns in their shade, the rest natural', () => {
    const after = smileTeeth({
      view: 'after', missingToday: [12, 36], natural: 'A3.5', items: [
        item({ teeth: [11, 21], shade: 'A1' }),
        item({ teeth: [35, 36, 37], restoration: 'bridge', shade: 'A2' }),
        item({ teeth: [12], mark: 'implant', restoration: 'implant_crown', shade: 'B1' }),
      ],
    })
    expect(at(after, 11)).toMatchObject({ shown: true, shade: 'A1', planned: true })
    expect(at(after, 36)).toMatchObject({ shown: true, shade: 'A2' })
    expect(at(after, 12)).toMatchObject({ shown: true, shade: 'B1' })
    expect(at(after, 22)).toMatchObject({ shown: true, shade: 'A3.5', planned: false })
  })
  it('an extraction is a gap unless the option replaces the tooth; an implant alone leaves the gap', () => {
    const after = smileTeeth({
      view: 'after', missingToday: [], natural: null, items: [
        item({ teeth: [14, 15], mark: 'extraction', restoration: null }),
        item({ teeth: [15], mark: 'implant', restoration: null }),
        item({ teeth: [14], mark: 'implant', restoration: 'implant_crown', shade: 'A2' }),
      ],
    })
    expect(at(after, 15).shown).toBe(false)
    expect(at(after, 14)).toMatchObject({ shown: true, shade: 'A2' })
  })
  it('whitening sets the natural teeth to its target; "Decide later" is drawn in it too; guards change nothing', () => {
    const after = smileTeeth({
      view: 'after', missingToday: [], natural: 'A3', items: [
        item({ teeth: [], arch: null, mark: 'none', restoration: null, shade: '0M1', whitening: true }),
        item({ teeth: [11], shade: null }),
        item({ teeth: [21], restoration: 'inlay', shade: 'A4' }),
        item({ teeth: [], arch: 'upper', mark: 'none', restoration: 'night_guard', shade: 'A4' }),
      ],
    })
    expect(at(after, 22).shade).toBe('0M1')
    expect(at(after, 11)).toMatchObject({ shade: '0M1', planned: true })
    // S3: the inlay's own shade (the items' shades, the rest natural).
    expect(at(after, 21)).toMatchObject({ shade: 'A4', planned: true })
    expect(after.filter(t => t.planned).map(t => t.fdi)).toEqual([11, 21])
  })
  it('S3: Now and After differ for any item with a shade: a service with no kind of restoration, a filling; a gap stays a gap', () => {
    const items = [
      item({ teeth: [11], restoration: null, shade: 'A4' }),
      item({ teeth: [21], mark: 'surface', restoration: null, shade: 'A4' }),
      item({ teeth: [22], mark: 'restoration', restoration: null, shade: null }),
      item({ teeth: [36], mark: 'surface', restoration: null, shade: 'A4' }),
    ]
    const now = smileTeeth({ view: 'now', missingToday: [22, 36], natural: 'A2', items })
    const after = smileTeeth({ view: 'after', missingToday: [22, 36], natural: 'A2', items })
    expect(smileTeethKey(now)).not.toBe(smileTeethKey(after))
    expect(at(now, 11).shade).toBe('A2')
    expect(at(after, 11)).toMatchObject({ shown: true, shade: 'A4', planned: true })
    expect(at(after, 21)).toMatchObject({ shown: true, shade: 'A4', planned: true })
    // A restoration with no kind and no shade brings the tooth back in the natural shade.
    expect(at(now, 22).shown).toBe(false)
    expect(at(after, 22)).toMatchObject({ shown: true, shade: 'A2', planned: true })
    // A filling on a missing tooth draws nothing.
    expect(at(after, 36).shown).toBe(false)
    // The rest natural.
    expect(at(after, 12)).toMatchObject({ shown: true, shade: 'A2', planned: false })
  })
  it('a full denture fills its arch; a partial one only the arch\'s gaps', () => {
    const full = smileTeeth({ view: 'after', missingToday: [11, 12, 13], natural: null, items: [item({ arch: 'upper', restoration: 'denture_full', shade: 'A2' })] })
    expect(full.filter(t => t.fdi < 30).every(t => t.shown && t.shade === 'A2')).toBe(true)
    const partial = smileTeeth({ view: 'after', missingToday: [44, 45], natural: null, items: [item({ arch: 'lower', restoration: 'denture_partial', shade: 'A2' })] })
    expect(partial.filter(t => t.planned).map(t => t.fdi)).toEqual([44, 45])
    expect(at(partial, 41).shade).toBe('A3')
  })
})

describe('the face (never stored on the patient)', () => {
  it('the default comes from sex and age (under 50 / 50+); otherwise the doctor picks', () => {
    expect(faceDefault({ sex: 'female', synniaeg: '1980-06-01' }, '2026-12-04')).toEqual({ sex: 'female', age: 40 })
    expect(faceDefault({ sex: 'male', synniaeg: '1976-12-04' }, '2026-12-04')).toEqual({ sex: 'male', age: 65 })
    expect(faceDefault({ sex: 'male', synniaeg: '1976-12-05' }, '2026-12-04')).toEqual({ sex: 'male', age: 40 })
    expect(faceDefault({ sex: 'other', synniaeg: null }, '2026-12-04')).toEqual({ sex: null, age: null })
    expect(faceOf(null, { sex: null, age: 40 })).toBeNull()
  })
  it('tone 3 by default; the doctor\'s tone and beard; a beard only on men', () => {
    expect(faceName(faceOf(null, { sex: 'female', age: 65 })!)).toBe('female-65-tone3')
    expect(faceName(faceOf({ tone: 5, beard: true }, { sex: 'male', age: 40 })!)).toBe('male-40-tone5-beard')
    expect(faceName(faceOf({ sex: 'female', beard: true }, { sex: 'male', age: 40 })!)).toBe('female-40-tone3')
  })
  it('a stored choice keeps only known values', () => {
    expect(parseFace({ sex: 'male', age: 65, tone: 9, beard: 'yes', name: 'x' })).toEqual({ sex: 'male', age: 65 })
    expect(parseFace('female')).toEqual({})
  })
})

describe('the patient\'s words', () => {
  it('every language has every word', () => {
    for (const l of PLAN_LANGS) for (const [k, v] of Object.entries(SMILE_TEXT[l])) expect(v.trim(), `${l}.${k}`).not.toBe('')
  })
  it('Kevin\'s "AI-generated illustration" label is the one exception to the forbidden words; nothing else is', () => {
    for (const l of PLAN_LANGS) {
      const { label, ...rest } = SMILE_TEXT[l]
      expect(forbiddenWords(label), l).not.toEqual([])
      for (const [k, v] of Object.entries(rest)) expect(forbiddenWords(v), `${l}.${k}`).toEqual([])
    }
  })
})

describe('S1: each face calibrated by its sclera', () => {
  const sclera = { L: 70, a: 7, b: 10 }
  it('A1 is drawn just below the sclera, in the photo’s white balance; every shade keeps its distance from A1', () => {
    const a1 = faceShadeLab('A1', sclera)
    expect(a1.L).toBe(sclera.L - A1_BELOW_SCLERA)
    expect(a1.a - SHADE_LAB.A1.a).toBeCloseTo(sclera.a - NEUTRAL_SCLERA.a)
    expect(a1.b - SHADE_LAB.A1.b).toBeCloseTo(sclera.b - NEUTRAL_SCLERA.b)
    for (const code of ['A2', 'A3', 'A4', 'B1', 'C4', '0M1', 'D4']) {
      const d = faceShadeLab(code, sclera)
      expect(d.L - a1.L, code).toBeCloseTo(SHADE_LAB[code].L - SHADE_LAB.A1.L)
      expect(d.b - a1.b, code).toBeCloseTo(SHADE_LAB[code].b - SHADE_LAB.A1.b)
    }
  })
  it('a strong cast moves a shade at most 6 in a* and b*; no sclera: the typical one', () => {
    const cast = faceShadeLab('A1', { L: 70, a: 40, b: -40 })
    expect(cast.a).toBe(SHADE_LAB.A1.a + 6)
    expect(cast.b).toBe(SHADE_LAB.A1.b - 6)
    expect(faceShadeLab('A1', null)).toEqual(faceShadeLab('A1', DEFAULT_SCLERA))
  })
  it('without their own shades the incisal third is darker and bluer, the cervical warmer', () => {
    const base = faceShadeLab('A2', sclera)
    expect(incisalOf(base).b).toBeLessThan(base.b)
    expect(cervicalOf(base).b).toBeGreaterThan(base.b)
  })
  it('an item’s incisal and cervical shades reach its teeth and the picture’s key', () => {
    const after = smileTeeth({ view: 'after', missingToday: [], natural: null, items: [item({ teeth: [11], shade: 'A2', incisal: 'A1', cervical: 'A3.5' })] })
    expect(at(after, 11)).toMatchObject({ shade: 'A2', incisal: 'A1', cervical: 'A3.5' })
    const plain = smileTeeth({ view: 'after', missingToday: [], natural: null, items: [item({ teeth: [11], shade: 'A2' })] })
    expect(smileTeethKey(after)).not.toBe(smileTeethKey(plain))
  })
})

/**
 * The shade ladder (Kevin, 2026-12-04): VITA classical's families, bleached
 * first. Each family is held to how VITA describes it, so a value changed by
 * eye later cannot drift into another family's look.
 */
describe('the shade ladder: 0M1-0M3, then A1-D4, each family as VITA describes it', () => {
  const lab = (c: string): Lab => SHADE_LAB[c]
  const chroma = (c: string) => Math.hypot(lab(c).a, lab(c).b)
  /** The hue angle: 90 is pure yellow, lower is redder. */
  const hue = (c: string) => (Math.atan2(lab(c).b, lab(c).a) * 180) / Math.PI
  const family = (f: string) => SHADE_FAMILIES.find(x => x.family === f)!.shades
  const sameNumber = (f: string, n: string) => family(f).find(c => c.slice(1) === n)

  it('shows all 19, in order: 0M1, 0M2, 0M3, A1 ... D4; every one has a colour', () => {
    expect(SMILE_SHADES).toEqual(['0M1', '0M2', '0M3', 'A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4'])
    expect(SHADE_FAMILIES.map(f => f.family)).toEqual(['0M', 'A', 'B', 'C', 'D'])
    expect(Object.keys(SHADE_LAB).sort()).toEqual([...SMILE_SHADES].sort())
    for (const c of SMILE_SHADES) expect(shadeFamilyOf(c), c).toBe(c.startsWith('0M') ? '0M' : c[0])
  })
  it('within every family, each step is darker than the one before', () => {
    for (const f of SHADE_FAMILIES) {
      for (let i = 1; i < f.shades.length; i++) expect(lab(f.shades[i]).L, f.shades[i]).toBeLessThan(lab(f.shades[i - 1]).L)
    }
  })
  it('bleached 0M: near-neutral snow white, 0M1 the brightest, each step a little greyer, almost no yellow; all above every classical shade', () => {
    const om = family('0M')
    const brightestClassical = Math.max(...SMILE_SHADES.filter(c => !om.includes(c)).map(c => lab(c).L))
    for (const c of om) {
      expect(lab(c).L, c).toBeGreaterThan(brightestClassical)
      expect(Math.abs(lab(c).a), c).toBeLessThanOrEqual(1)
      expect(lab(c).b, c).toBeLessThanOrEqual(4)
      expect(chroma(c), c).toBeLessThan(chroma('B1') / 2)
    }
    for (let i = 1; i < om.length; i++) expect(lab(om[i - 1]).L - lab(om[i]).L, om[i]).toBeLessThanOrEqual(3)
  })
  it('A reddish-brownish: a warm white getting darker, redder and more yellow-brown at each step', () => {
    const a = family('A')
    for (let i = 1; i < a.length; i++) {
      expect(lab(a[i]).a, a[i]).toBeGreaterThan(lab(a[i - 1]).a)
      expect(lab(a[i]).b, a[i]).toBeGreaterThan(lab(a[i - 1]).b)
    }
    expect(lab('A1').a).toBeGreaterThan(0)
  })
  it('B reddish-yellowish: B1 the lightest classical shade, B2-B4 clearly more yellow; yellower and less red than A', () => {
    const classical = SMILE_SHADES.filter(c => shadeFamilyOf(c) !== '0M')
    for (const c of classical) if (c !== 'B1') expect(lab('B1').L, c).toBeGreaterThan(lab(c).L)
    for (const c of ['B2', 'B3', 'B4']) expect(lab(c).b, c).toBeGreaterThanOrEqual(lab('B1').b + 5)
    for (const b of family('B')) {
      const a = sameNumber('A', b.slice(1))!
      expect(hue(b), b).toBeGreaterThan(hue(a))
      expect(lab(b).a, b).toBeLessThan(lab(a).a)
    }
  })
  it('C greyish: darker and lower in chroma than A at the same number (older, worn teeth)', () => {
    for (const c of family('C')) {
      const a = sameNumber('A', c.slice(1))!
      expect(lab(c).L, c).toBeLessThan(lab(a).L)
      expect(chroma(c), c).toBeLessThan(chroma(a))
    }
    expect(lab('C4').L).toBe(Math.min(...SMILE_SHADES.map(c => lab(c).L)))
  })
  it('D reddish-grey: lower in chroma than A, redder than C at the same number', () => {
    for (const d of family('D')) {
      const n = d.slice(1)
      const a = sameNumber('A', n)!
      const c = sameNumber('C', n)
      expect(chroma(d), d).toBeLessThan(chroma(a))
      if (c) {
        expect(lab(d).a, d).toBeGreaterThan(lab(c).a)
        expect(hue(d), d).toBeLessThan(hue(c))
      }
    }
  })
  it('the first bleach scale (BL1-BL4) is read as the nearest 0M: a saved one still draws; it is never offered', () => {
    expect(shadeCode('BL1')).toBe('0M1')
    expect(shadeCode('bl2')).toBe('0M2')
    expect(shadeCode('BL3')).toBe('0M3')
    expect(shadeCode('BL4')).toBe('0M3')
    expect(shadeCode('BL')).toBe('0M2')
    expect(SMILE_SHADES.some(c => c.startsWith('BL'))).toBe(false)
    const after = smileTeeth({ view: 'after', missingToday: [], natural: 'A3', items: [item({ teeth: [], arch: null, mark: 'none', restoration: null, shade: 'BL2', whitening: true })] })
    expect(at(after, 11).shade).toBe('0M2')
  })
})
