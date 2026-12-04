/**
 * S1 and S2 (Kevin, 2026-12-04): each face's own data, and the look.
 *
 * - Every face has its mouth (from its own picture) and a tune; a face whose
 *   eyes could be measured has its sclera, and the teeth are calibrated by it.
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

const { FACES } = await import('./faceData')
const { fitOf, MOUTH_UNITS } = await import('./smileRender')

describe('the faces’ data (faces.json)', () => {
  it('36 faces, each with its mouth inside the picture, its tune, and (all but at most two) its sclera in a sane range', () => {
    const names = Object.keys(FACES)
    expect(names).toHaveLength(36)
    let noSclera = 0
    for (const n of names) {
      const { mouth: m, sclera, tune } = FACES[n]
      expect(m.left, n).toBeGreaterThan(0)
      expect(m.right, n).toBeLessThan(512)
      expect(m.top, n).toBeLessThan(m.bottom)
      expect(tune, n).toMatchObject({ scale: expect.any(Number), x: expect.any(Number), y: expect.any(Number), lip: expect.any(Number) })
      if (!sclera) { noSclera++; continue }
      expect(sclera.L, n).toBeGreaterThan(55)
      expect(sclera.L, n).toBeLessThan(95)
      expect(Math.hypot(sclera.a, sclera.b), n).toBeLessThan(20)
    }
    expect(noSclera).toBeLessThanOrEqual(2)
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
  it('colour: calibrated by the face’s sclera; the incisal and cervical thirds from the item’s own shades or derived', () => {
    expect(src).toContain('faceShadeLab(t.shade, sclera)')
    expect(src).toContain('t.incisal ? faceShadeLab(t.incisal, sclera) : incisalOf(baseLab)')
    expect(src).toContain('t.cervical ? faceShadeLab(t.cervical, sclera) : cervicalOf(baseLab)')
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
