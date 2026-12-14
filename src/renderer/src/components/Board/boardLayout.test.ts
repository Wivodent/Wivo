import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The board's layout rules from the 2026 look (Kevin, phase 1 review):
 * columns are 240 px at least and grow to fill the row when they fit (the
 * row is w-max min-w-full, so when they don't fit it scrolls); the stage
 * arrows on a card show on hover or focus, and always on a touch screen,
 * which has no hover.
 */
const read = (f: string) => readFileSync(join(__dirname, f), 'utf8')

describe('the board layout', () => {
  it('a board column and a free-steps column are 240 px and grow to fill the row', () => {
    expect(read('BoardColumn.tsx')).toContain("'w-[240px] flex-grow'")
    expect(read('../flow/FreeSteps.tsx')).toMatch(/board-col flex w-\[240px\] flex-shrink-0 flex-grow/)
    for (const f of ['Board.tsx', '../flow/FreeSteps.tsx']) expect(read(f), f).toMatch(/w-max min-w-full[^>]*data-board-row/)
  })

  it('every hover-only set of stage arrows also shows on a touch screen', () => {
    for (const f of ['JobCard.tsx', 'RevisionBoardCard.tsx']) {
      const arrows = read(f).match(/className="([^"]*)" data-stage-arrows/g) ?? []
      expect(arrows.length, f).toBeGreaterThan(0)
      for (const a of arrows) {
        if (a.includes('opacity-0')) expect(a, f).toContain('[@media(pointer:coarse)]:opacity-100')
      }
    }
  })
})
