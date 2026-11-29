/** The mouth map's artwork and layout (scripts/mouth-map.py) agree with each other and with the teeth. */
import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { MAP_LAYOUTS, mapImage, toothGroup } from './mouthMap'
import { UPPER, LOWER, WISDOM } from '@shared/case'

const DIR = join(__dirname, '../assets/mouthmap')

describe('the two layouts', () => {
  it('28 is every tooth but the wisdom teeth; 32 is all of them', () => {
    expect(Object.keys(MAP_LAYOUTS['28'].teeth).map(Number).sort()).toEqual([...UPPER, ...LOWER].filter(t => !WISDOM.has(t)).sort())
    expect(Object.keys(MAP_LAYOUTS['32'].teeth).map(Number).sort()).toEqual([...UPPER, ...LOWER].sort())
  })

  it('every tooth has its picture @1x and @2x, inside the canvas, with an outline and a number outside it', () => {
    for (const layout of [28, 32] as const) {
      const L = MAP_LAYOUTS[String(layout) as '28' | '32']
      expect(existsSync(join(DIR, String(layout), 'gum@1x.png')) && existsSync(join(DIR, String(layout), 'gum@2x.png'))).toBe(true)
      for (const [fdi, t] of Object.entries(L.teeth)) {
        expect(existsSync(join(DIR, String(layout), `${fdi}@1x.png`)), `${layout}/${fdi}`).toBe(true)
        expect(existsSync(join(DIR, String(layout), `${fdi}@2x.png`)), `${layout}/${fdi}`).toBe(true)
        expect(t.x >= 0 && t.y >= 0 && t.x + t.w <= L.size && t.y + t.h <= L.size).toBe(true)
        expect(t.poly.length).toBeGreaterThanOrEqual(24)
        expect(t.poly.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true)
        const inside = t.lx > t.x && t.lx < t.x + t.w && t.ly > t.y && t.ly < t.y + t.h
        expect(inside, `${layout}/${fdi}: its number is on the tooth`).toBe(false)
        expect(mapImage(layout, fdi).src).not.toBe('')
      }
    }
  })

  it('upper teeth above the lower; the patient’s right on the left of the picture', () => {
    for (const L of Object.values(MAP_LAYOUTS)) {
      const y = (f: number) => L.teeth[String(f)].cy
      const x = (f: number) => L.teeth[String(f)].cx
      expect(y(11)).toBeLessThan(y(41))
      expect(x(16)).toBeLessThan(x(26))
      expect(x(46)).toBeLessThan(x(36))
    }
  })

  it('neighbours that touch have where they meet, for bridge connectors', () => {
    expect(MAP_LAYOUTS['28'].contacts['11-21']).toBeDefined()
    expect(MAP_LAYOUTS['32'].contacts['17-18']).toBeDefined()
  })

  it('tooth groups for the numbers', () => {
    expect([11, 13, 15, 17].map(toothGroup)).toEqual(['incisor', 'canine', 'premolar', 'molar'])
  })
})
