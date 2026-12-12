/**
 * S1 and S2 (Kevin, 2026-12-04): each face's own data, and the look.
 *
 * - Every face has its mouth (from its own picture) and a tune. Nothing of a
 *   face sets the teeth's colour: the shade as shown (the display
 *   brightness) is the same on every face, and the same as its chip.
 * - The teeth are placed by the face's own box and its tune.
 * - The renderer: a physical enamel with a clear coat, a studio environment, a
 *   key light; the incisal and cervical thirds; the shadows; blur and grain.
 *   (The picture itself is checked by eye: a test runs without WebGL.)
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('../../teeth/teethModel', () => ({ sharedModel: async () => null }))
vi.mock('../../teeth/odontogram3dCore', () => ({ parseToothName: () => null }))

const { FACES, SHADE_DISPLAY } = await import('./faceData')
const { VITA_SHADES } = await import('../../../config/vita')
const { shadeHex } = await import('@shared/smile')
const { fitOf, MOUTH_UNITS } = await import('./smileRender')

describe('the faces’ data (faces.json)', () => {
  it('36 faces, each with its mouth inside the picture and its tune; nothing for the colour', () => {
    const names = Object.keys(FACES)
    expect(names).toHaveLength(36)
    for (const n of names) {
      const { mouth: m, tune } = FACES[n]
      expect(Object.keys(FACES[n]).sort(), n).toEqual(['mouth', 'tune', 'tuneFrom'])
      expect(m.left, n).toBeGreaterThan(0)
      expect(m.right, n).toBeLessThan(512)
      expect(m.top, n).toBeLessThan(m.bottom)
      expect(tune, n).toMatchObject({ scale: expect.any(Number), x: expect.any(Number), y: expect.any(Number), lip: expect.any(Number) })
    }
  })

  it('a chip is the picture\'s colour: the pickers show every shade through the committed display brightness', () => {
    expect(VITA_SHADES).toHaveLength(19)
    for (const v of VITA_SHADES) expect(v.hex, v.code).toBe(shadeHex(v.code, SHADE_DISPLAY))
  })

  it('the teeth sit by the face’s own box; the setting is relative to it, so one setting moves every face alike', () => {
    const n = 'female-40-tone2'
    const m = FACES[n].mouth
    const w = m.right - m.left
    const h = m.bottom - m.top
    const none = fitOf(n, { scale: 100, x: 0, y: 0, lip: 0 })
    expect(none.scale).toBeCloseTo(w / MOUTH_UNITS)
    expect(none.cx).toBeCloseTo((m.left + m.right) / 2)
    expect(none.lipY).toBe(m.top)
    expect(none.lipLine).toBe(m.top)
    const tuned = fitOf(n, { scale: 110, x: 5, y: -10, lip: 20 })
    expect(tuned.scale).toBeCloseTo(none.scale * 1.1)
    expect(tuned.cx).toBeCloseTo(none.cx + 0.05 * w)
    expect(tuned.lipLine).toBeCloseTo(m.top + 0.2 * h)
    expect(tuned.lipY).toBeCloseTo(m.top + 0.2 * h - 0.1 * h)
    // Another face: the same setting is the same share of its own box.
    const o = 'male-40-tone6'
    const om = FACES[o].mouth
    expect(fitOf(o, { scale: 100, x: 5, y: 0, lip: 0 }).cx - (om.left + om.right) / 2).toBeCloseTo(0.05 * (om.right - om.left))
  })

  it('without a setting given, each face is drawn with its own, its group’s or the shared one', () => {
    for (const [n, f] of Object.entries(FACES)) expect(['face', 'group', 'all'], n).toContain(f.tuneFrom)
  })
})

describe('the renderer', () => {
  const src = readFileSync(join(__dirname, 'smileRender.ts'), 'utf8')
  it('enamel: a physical material with a clear coat and low roughness, in a studio environment, with a key light from above the front', () => {
    expect(src).toContain('new THREE.MeshPhysicalMaterial(')
    expect(src).toMatch(/clearcoat: 1, clearcoatRoughness: 0\.\d+/)
    expect(src).toMatch(/roughness: 0\.[0-3]\d*, ior/)
    expect(src).toContain('new RoomEnvironment()')
    expect(src).toMatch(/key\.position\.set\([\d.]+, [\d.]+, [\d.]+\)/)
    expect(src).toContain('antialias: true')
  })
  it('colour: the shade as shown (the chip\'s), the same on every face; the incisal and cervical thirds from the item\'s own shades or derived', () => {
    expect(src).toContain('shadeDisplayLab(t.shade, display)')
    expect(src).toContain('t.incisal ? shadeDisplayLab(t.incisal, display) : incisalOf(baseLab)')
    expect(src).toContain('t.cervical ? shadeDisplayLab(t.cervical, display) : cervicalOf(baseLab)')
    expect(src).toContain('r.display ?? SHADE_DISPLAY')
    // No exposure or white balance per face.
    expect(src).not.toMatch(/sclera|faceShadeLab/i)
  })
  it('colour management: Lab to sRGB once (linear vertex colours, sRGB output), no tone mapping', () => {
    expect(src).toContain('renderer.toneMapping = THREE.NoToneMapping')
    expect(src).toContain('renderer.outputColorSpace = THREE.SRGBColorSpace')
    expect(src).not.toMatch(/toneMappingExposure|NeutralToneMapping|ACESFilmic|AgX|convertSRGBToLinear|SRGBToLinear/)
  })
  it('the shadows at half strength: the model\'s occlusion, between the teeth, under the lip', () => {
    expect(src).toContain('const AO_MAP = 0.425')
    expect(src).toContain('const OCCLUSION = 0.275')
    expect(src).toContain('const LIP_SHADOW = 0.25')
    expect(src).toContain('aoMapIntensity: AO_MAP')
  })
  it('shadows, softness and grain: occlusion from the teeth’s outline, the lip’s shadow, the corridor, a light blur, a fixed grain', () => {
    expect(src).toContain("bc.filter = 'blur(2.5px)'")
    expect(src).toContain('fit.lipLine')
    expect(src).toContain('front[i] = ')
    expect(src).toContain("lc.filter = 'blur(0.35px)'")
    expect(src).toContain('grainOf(seed)')
    expect(src).not.toContain('Math.random')
    expect(src).not.toContain('faces.gen')
  })
})
