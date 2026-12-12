/**
 * The smile framing reaches every picture (Kevin, 2026-12-09): the builder,
 * Present mode, the second screen and the PDF all take their picture from
 * renderSmile (through smileImage), which cuts it to the lower face; and the
 * dev calibration page shows the frame and always draws the whole face.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..', '..')
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8')

describe('the smile pictures are cut to the lower face', () => {
  it('renderSmile cuts by the saved framing unless the calibration page asks for the whole face', () => {
    const r = read('components/TreatmentPlan/smile/smileRender.ts')
    expect(r).toContain('r.crop === null ? { x: 0, y: 0, w: FACE_SIZE, h: FACE_SIZE } : cropBox(m, r.crop ?? CROP, FACE_SIZE)')
    expect(r).toContain('ctx.translate(-box.x, -box.y)')
  })

  it('no other code makes a smile picture: every surface goes through smileImage / renderSmile', () => {
    const makers: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) { walk(full); continue }
        const rel = relative(SRC, full).replace(/\\/g, '/')
        if (!/\.tsx?$/.test(name) || /\.test\./.test(name) || rel.startsWith('dev/')) continue
        if (/\brenderSmile\b/.test(readFileSync(full, 'utf8'))) makers.push(rel)
      }
    }
    walk(SRC)
    expect(makers.sort()).toEqual(['components/TreatmentPlan/smile/smileRender.ts', 'components/TreatmentPlan/smile/useSmile.ts'])
    // The three screens and the PDF take their pictures from useSmileImages / smileImage.
    for (const f of ['components/TreatmentPlan/PlanBuilder.tsx', 'components/TreatmentPlan/screen/SecondScreen.tsx', 'components/TreatmentPlan/smile/SmilePanel.tsx']) {
      expect(read(f), f).toMatch(/useSmileImages|smileImage/)
    }
  })

  it('the builder panel keeps the picture\'s shape (not a square)', () => {
    const panel = read('components/TreatmentPlan/smile/SmilePanel.tsx')
    expect(panel).toContain('aspectRatio: cropAspect(CROP)')
    expect(panel).not.toContain('aspect-square')
  })
})

describe('the calibration page', () => {
  const page = read('dev/smileCalibrate.tsx')

  it('draws the whole face, big and in the grid, and shows the frame on both', () => {
    expect((page.match(/, crop: null }/g) ?? []).length).toBe(2)
    expect(page).toContain('data-calibrate-frame')
    expect(page).toContain('data-calibrate-cell-frame')
  })

  it('has the shared framing with top, bottom and width, and "Apply framing to all faces"', () => {
    for (const k of ['width', 'top', 'bottom']) expect(page).toContain(`'${k}'`)
    expect(page).toContain('Apply framing to all faces')
    expect(page).toContain("'/__smile/crop'")
  })

  it('the grid draws every face: a failing face is tried again and says why, never silently empty', () => {
    expect(page).toContain('attempt < 3')
    expect(page).toContain('data-calibrate-error')
    expect(page).toContain('const draftKey = JSON.stringify(draft)')
    expect(page).toContain('[draftKey, set, teeth, gridMode, display, redraw]')
    expect(page).toContain('Redraw all')
  })
})
