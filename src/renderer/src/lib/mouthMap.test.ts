/** The mouth map's artwork and layout (scripts/mouth-map.py) agree with each other and with the teeth. */
import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { MAP_LAYOUTS, mapImage, toothGroup, type MapTooth } from './mouthMap'
import { UPPER, LOWER, WISDOM } from '@shared/case'

const DIR = join(__dirname, '../assets/mouthmap')
const LAYOUTS = [['28', MAP_LAYOUTS['28']], ['32', MAP_LAYOUTS['32']]] as const
/** A number's box on the map (font 30, bold, two digits, its white edge): scripts/mouth-map.py LABEL_W x LABEL_H. */
const LABEL_W = 44
const LABEL_H = 32
const outline = (t: MapTooth): [number, number][] => t.poly.map(([u, v]) => [t.x + u * t.w, t.y + v * t.h])
const inLabel = (t: MapTooth, [x, y]: [number, number]) => Math.abs(x - t.lx) < LABEL_W / 2 && Math.abs(y - t.ly) < LABEL_H / 2
function inPolygon([x, y]: [number, number], poly: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
function segDist([x, y]: [number, number], [ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const vx = bx - ax
  const vy = by - ay
  const k = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)))
  return Math.hypot(x - ax - k * vx, y - ay - k * vy)
}
const nearest = (p: [number, number], poly: [number, number][]) => Math.min(...poly.map(q => Math.hypot(q[0] - p[0], q[1] - p[1])))

describe('the two layouts', () => {
  it('28 is every tooth but the wisdom teeth; 32 is all of them', () => {
    expect(Object.keys(MAP_LAYOUTS['28'].teeth).map(Number).sort()).toEqual([...UPPER, ...LOWER].filter(t => !WISDOM.has(t)).sort())
    expect(Object.keys(MAP_LAYOUTS['32'].teeth).map(Number).sort()).toEqual([...UPPER, ...LOWER].sort())
  })

  it('each gum and every tooth has its picture @1x and @2x, inside the map, with an outline', () => {
    for (const layout of [28, 32]) for (const arch of ['upper', 'lower']) for (const s of [1, 2]) {
      expect(existsSync(join(DIR, 'gum', `${layout}-${arch}@${s}x.png`)), `${layout}-${arch}`).toBe(true)
    }
    for (const layout of [28, 32] as const) {
      const L = MAP_LAYOUTS[String(layout) as '28' | '32']
      for (const [fdi, t] of Object.entries(L.teeth)) {
        expect(existsSync(join(DIR, 'teeth', `${fdi}@1x.png`)), `${layout}/${fdi}`).toBe(true)
        expect(existsSync(join(DIR, 'teeth', `${fdi}@2x.png`)), `${layout}/${fdi}`).toBe(true)
        expect(t.x >= 0 && t.y >= 0 && t.x + t.w <= L.width && t.y + t.h <= L.height).toBe(true)
        expect(t.poly.length).toBeGreaterThanOrEqual(24)
        expect(t.poly.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true)
        expect(mapImage(fdi).src).not.toBe('')
      }
    }
  })

  it('28 has its own, more compact layout; each gum keeps its own shape (one scale across and down)', () => {
    const [L28, L32] = [MAP_LAYOUTS['28'], MAP_LAYOUTS['32']]
    expect(L28.height).toBeLessThan(L32.height)
    for (const arch of ['upper', 'lower'] as const) {
      const [, , w28, h28] = L28.gums[arch]
      const [, , w32, h32] = L32.gums[arch]
      // The same picture scaled uniformly: the same aspect, to the pixel's rounding.
      expect(Math.abs(w28 / h28 - w32 / h32), arch).toBeLessThan(0.01)
      expect(mapImage(`gum-28-${arch}`).src).not.toBe(mapImage(`gum-32-${arch}`).src)
    }
    // The same pictures of the teeth in both.
    expect(mapImage('11').src).not.toBe('')
  })

  it('the gum shows a modest margin beyond the teeth, no empty pads: every edge of it near a tooth', () => {
    // Behind the last molars the gum ends close to them (scripts/mouth-map.py GUM_SHOW, fit_arch).
    for (const [name, L] of LAYOUTS) {
      for (const arch of ['upper', 'lower'] as const) {
        const teeth = Object.entries(L.teeth).filter(([f]) => (Math.floor(Number(f) / 10) <= 2) === (arch === 'upper')).map(([, t]) => t)
        const last = arch === 'upper' ? Math.max(...teeth.map(t => t.y + t.h)) : Math.min(...teeth.map(t => t.y))
        const [, gy, , gh] = L.gums[arch]
        const pad = arch === 'upper' ? gy + gh - last : last - gy
        expect(pad, `${name}/${arch}: gum beyond the last molars`).toBeLessThan(90)
      }
    }
  })

  it('each gum lies under its teeth: every tooth inside its gum, the ridge line near every tooth centre', () => {
    for (const [name, L] of LAYOUTS) {
      for (const [fdi, t] of Object.entries(L.teeth)) {
        const arch = Math.floor(Number(fdi) / 10) <= 2 ? 'upper' : 'lower'
        const [gx, gy, gw, gh] = L.gums[arch]
        const inside = outline(t).every(([x, y]) => x >= gx && y >= gy && x <= gx + gw && y <= gy + gh)
        expect(inside, `${name}/${fdi} inside its gum`).toBe(true)
        // The ridge's centre line under the tooth (scripts/mouth-map.py fit_gum; the upper front teeth
        // sit furthest off it, where the ridge is thinner than they are deep).
        const ridge = L.ridge[arch]
        const d = Math.min(...ridge.slice(1).map((q, i) => segDist([t.cx, t.cy], ridge[i], q)))
        expect(d, `${name}/${fdi}: ${d.toFixed(0)} px off the ridge`).toBeLessThan(60)
      }
    }
    // The two arches close together, and not touching.
    for (const [name, L] of LAYOUTS) {
      const [, uy, , uh] = L.gums.upper
      const [, ly] = L.gums.lower
      expect(ly - (uy + uh), `${name}: gums' boxes overlap by less than their curves`).toBeGreaterThan(-150)
      expect(ly - (uy + uh), `${name}: arches close`).toBeLessThan(60)
    }
  })

  it('each number is on its tooth’s outward normal, off every tooth, clear of the other numbers', () => {
    for (const [name, L] of LAYOUTS) {
      const teeth = Object.entries(L.teeth)
      for (const [fdi, t] of teeth) {
        const at = `${name}/${fdi}`
        // On the normal from the tooth's own centre, pointing out of the arch.
        expect(Math.hypot(t.nx, t.ny), at).toBeCloseTo(1, 3)
        const dx = t.lx - t.cx
        const dy = t.ly - t.cy
        const d = Math.hypot(dx, dy)
        expect(Math.abs(dx * t.ny - dy * t.nx) / d, `${at}: off its normal`).toBeLessThan(0.01)
        expect(dx * t.nx + dy * t.ny, `${at}: inside the arch`).toBeGreaterThan(0)
        const arch = teeth.filter(([f]) => Math.floor(Number(f) / 10) <= 2 === Math.floor(Number(fdi) / 10) <= 2).map(([, o]) => o)
        const mx = arch.reduce((a, o) => a + o.cx, 0) / arch.length
        const my = arch.reduce((a, o) => a + o.cy, 0) / arch.length
        expect(t.nx * (t.cx - mx) + t.ny * (t.cy - my), `${at}: normal points inwards`).toBeGreaterThan(0)
        // On no tooth, and nearer its own than any other.
        const own = nearest([t.lx, t.ly], outline(t))
        for (const [g, o] of teeth) {
          expect(inPolygon([t.lx, t.ly], outline(o)), `${at}: its number is on ${name}/${g}`).toBe(false)
          expect(outline(o).some(p => inLabel(t, p)), `${at}: its number covers ${name}/${g}`).toBe(false)
          if (g !== fdi) expect(nearest([t.lx, t.ly], outline(o)), `${at}: its number is nearer ${name}/${g}`).toBeGreaterThan(own)
          if (g !== fdi) {
            const apart = Math.abs(t.lx - o.lx) >= LABEL_W || Math.abs(t.ly - o.ly) >= LABEL_H
            expect(apart, `${at} and ${name}/${g}: numbers touch`).toBe(true)
          }
        }
        // Inside the map.
        expect(t.lx - LABEL_W / 2 >= 0 && t.lx + LABEL_W / 2 <= L.width && t.ly - LABEL_H / 2 >= 0 && t.ly + LABEL_H / 2 <= L.height, at).toBe(true)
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
