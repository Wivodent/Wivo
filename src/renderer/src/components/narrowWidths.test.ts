/**
 * Narrow windows and the phone after the 2026 look (checked at 390, 768 and
 * 1024 before 2.6.0, docs/job-preview/nw-*.png):
 * - the phone app (mobile/) has its own header and pages: the desktop's
 *   sidebar and top bar never come into it;
 * - the top bar's buttons stay on one line in a narrow window (they broke
 *   into two at 1024 and 768), Import CSV its icon alone under 1024;
 * - the sidebar has every item in view on a short window (cut through an
 *   icon at 1024 x 768, the Lab group hidden at 1280 x 800);
 * - Orders, shown on the phone too, keeps a phone's edge there;
 * - the phone's flow boxes wrap their heading (the conversation count stuck
 *   out of a box two to a row).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const read = (p: string) => readFileSync(p, 'utf8')
const MOBILE = 'src/renderer/src/mobile'

describe('narrow windows and the phone', () => {
  it('the phone app never brings in the desktop sidebar or top bar', () => {
    const files = readdirSync(MOBILE, { recursive: true }) as string[]
    const sources = files.filter(f => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    expect(sources.length).toBeGreaterThan(10)
    for (const f of sources) {
      const src = read(join(MOBILE, f))
      expect(src, f).not.toMatch(/from '(\.\.\/)+components\/Sidebar'/)
      expect(src, f).not.toMatch(/from '(\.\.\/)+components\/TopBar'/)
    }
  })

  it('the top bar keeps its buttons on one line', () => {
    const bar = read('src/renderer/src/components/TopBar.tsx')
    expect(bar).toContain('<div className="flex flex-shrink-0 items-center gap-2.5 ml-auto">')
    const buttons = bar.match(/className="btn-page-primary[^"]*"/g) ?? []
    expect(buttons.length).toBe(5)
    for (const b of buttons) expect(b).toContain('whitespace-nowrap')
    const csv = read('src/renderer/src/components/ImportCSVButton.tsx')
    expect(csv).toContain('<span className="max-lg:sr-only">{t(\'common.importCsv\')}</span>')
  })

  it('the sidebar is compact on a short window, in both widths', () => {
    const side = read('src/renderer/src/components/Sidebar.tsx')
    for (const s of [
      "} [@media(max-height:880px)]:h-9`}>",
      'className="mb-4 [@media(max-height:880px)]:mb-2"',
      'className="space-y-1 [@media(max-height:880px)]:space-y-0.5"',
    ]) expect(side).toContain(s)
  })

  it('Orders has a phone\'s edge on the phone, the desktop\'s from 640 px', () => {
    expect(read('src/renderer/src/components/Network/OrdersView.tsx'))
      .toContain('px-3 pt-4 pb-6 sm:px-7 sm:pt-6 sm:pb-7')
  })

  it('a phone flow box wraps its heading', () => {
    const flow = read('src/renderer/src/components/flow/FlowGraph.tsx')
    expect(flow).toContain('<span className="flex flex-wrap items-center gap-x-2 gap-y-1">')
  })
})
