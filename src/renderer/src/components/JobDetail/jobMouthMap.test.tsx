/**
 * The job page's Mouth map (test copy 2026-12-01): the job's case read only on
 * the mouth map, drawn as a Network order's is (CaseMapView).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { EMPTY_CASE, applyRestoration, caseOfJob, teethLabel, restorationLabel, type CaseState } from '@shared/case'
import { t } from '@/lib/i18n'

vi.mock('@/stores/useSettings', () => ({
  useWorkTypes: () => ({ types: [] }),
  useToothChart: () => 28,
}))

const { JobMouthMapButton, jobMapRow, MOUTH_MAP_BUTTON, MOUTH_MAP_DIALOG } = await import('./JobMouthMap')
const { CaseMapView } = await import('../Network/CaseMapView')

/** The job from the test copy: a crown on 13 and an implant bridge 12–21. */
function testJob(): CaseState {
  let c = applyRestoration(EMPTY_CASE, [13], { restoration: 'crown', too: 'Kroon', materjal: 'Zirconia', shade: { base: 'A2' } }).state
  c = applyRestoration(c, [12, 11, 21], { restoration: 'implant_bridge', too: 'Implantaadisild', materjal: 'Zirconia', note: 'Screw-retained' }).state
  return c
}

describe('Mouth map on the job page', () => {
  it('each item in its colour with its kind, teeth, type, pontics, implants, shade, material and note; the map read only', () => {
    const kase = testJob()
    const html = renderToStaticMarkup(<CaseMapView kase={kase} toothChart={28} title={t('jobDetail.mouthMap')} card={false} row={jobMapRow} />)
      .replace(/<!-- -->/g, '')
    expect(html).toContain('data-chart="mouth-map"')
    const text = html.replace(/<[^>]+>/g, '')
    expect(text).toContain(`${t('case.r.crown')} · 13`)
    expect(text).toContain(`${t('case.r.implant_bridge')} · ${teethLabel([12, 11, 21])}`)
    expect(html).toContain(t('caseDetails.pontics', { teeth: '11' }))
    expect(html).toContain(t('caseDetails.implants', { teeth: teethLabel([12, 21]) }))
    expect(html).toContain(t('caseDetails.shade', { shade: 'A2' }))
    expect(html).toContain('Zirconia')
    expect(html).toContain('Screw-retained')
    // Read only: every tooth is disabled and out of the Tab order.
    const teeth = html.match(/<button[^>]*data-case-fdi="\d+"[^>]*>/g) ?? []
    expect(teeth.length).toBeGreaterThan(0)
    expect(teeth.every(b => /disabled=""/.test(b) && /tabindex="-1"/i.test(b))).toBe(true)
  })

  it('the button shows for a job with a case, and not for one without', () => {
    const items = testJob().items.map(i => ({ ...i, hambad: i.hambad }))
    const job = { work_items: items, too: 'Kroon', hambad: '13,12,11,21' }
    expect(caseOfJob(job as never, []).items).toHaveLength(2)
    expect(renderToStaticMarkup(<JobMouthMapButton job={job as never} />)).toContain(t('jobDetail.mouthMap'))
    expect(renderToStaticMarkup(<JobMouthMapButton job={{ work_items: [], too: '', hambad: '' } as never} />)).toBe('')
  })

  // Kevin, 2026-12-01: it looks like a button in every theme, not bare grey text. On the job page's
  // background since the 2026 look (03): the page's button, an outline and a fill in the page's ink.
  it('the button has an outline and a fill, in the page\'s ink of whichever theme', () => {
    const job = { work_items: testJob().items, too: 'Kroon', hambad: '13,12,11,21' }
    const html = renderToStaticMarkup(<JobMouthMapButton job={job as never} />)
    expect(html).toContain(`class="${MOUTH_MAP_BUTTON}"`)
    expect(MOUTH_MAP_BUTTON.split(' ')).toContain('btn-on-page')
    const css = readFileSync(join(__dirname, '../../styles/index.css'), 'utf8')
    const rule = css.match(/\n\s*\.btn-on-page \{([^}]*)\}/)?.[1] ?? ''
    for (const c of ['text-page-ink', 'bg-page-ink/[0.06]', 'border', 'border-page-ink/70']) expect(rule).toContain(c)
    // Wivo's own: white, with the chips' edge (3:1 on the page, freeStepsContrast.test.ts).
    const wivo = css.match(/:root\[data-theme='wivo'\] \.btn-on-page \{([^}]*)\}/)?.[1] ?? ''
    expect(wivo).toMatch(/border-color:\s*rgb\(var\(--c-control-edge\)\)/)
    expect(MOUTH_MAP_BUTTON).not.toMatch(/text-ink-muted|#[0-9a-f]{3,6}/i)
  })
})

// Release prep, 2026-12-01: the job page's map shows the work (its items, in their colours), not the tooth-type legend.
describe('the Mouth map dialog\'s legend', () => {
  it('no incisor / canine legend on the job page; a Network order\'s view keeps it', () => {
    const job = renderToStaticMarkup(<CaseMapView kase={testJob()} toothChart={28} title="Mouth map" card={false} row={jobMapRow} noGroupLegend />)
    expect(job).not.toContain(t('mouthMap.incisors'))
    // The work is the legend: each item with its kind, in its colour.
    expect(job).toContain(restorationLabel('crown'))
    const order = renderToStaticMarkup(<CaseMapView kase={testJob()} toothChart={28} title="Order" row={jobMapRow} />)
    expect(order).toContain(t('mouthMap.incisors'))
  })
  it('the job page passes it', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    expect(readFileSync(join(__dirname, 'JobMouthMap.tsx'), 'utf8')).toContain('row={item => jobMapRowIn(item, kase.items)} noGroupLegend fill />')
  })
})

// Kevin, 2026-12-02: the map was ~280 px wide in a 960 px dialog. It is the
// main thing: ~60% of the width, as tall as the window; the items beside it.
describe('the size of the Mouth map dialog', () => {
  const grid = (html: string) => html.match(/<div class="(lg:grid[^"]*)"/)?.[1] ?? ''
  it('fill: the map 3 parts, the items 2, one row as tall as the dialog, the items scroll on their own', () => {
    const html = renderToStaticMarkup(<CaseMapView kase={testJob()} toothChart={28} title="Mouth map" card={false} row={jobMapRow} noGroupLegend fill />)
    expect(grid(html)).toContain('lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')
    expect(grid(html)).toContain('lg:grid-rows-[minmax(0,1fr)]')
    expect(html).toMatch(/<ul class="[^"]*lg:overflow-y-auto/)
    // An order page keeps its own layout.
    const order = renderToStaticMarkup(<CaseMapView kase={testJob()} toothChart={28} title="Order" row={jobMapRow} />)
    expect(grid(order)).toContain('lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]')
  })
  it('nothing around the map scrolls: overflow-x auto would make overflow-y auto, and the map would fit itself to it', () => {
    const html = renderToStaticMarkup(<CaseMapView kase={testJob()} toothChart={28} title="Mouth map" card={false} row={jobMapRow} noGroupLegend fill />)
    const upToChart = html.slice(0, html.indexOf('data-chart='))
    expect(upToChart).not.toMatch(/overflow-(x|y)?-?(auto|scroll)/)
  })
  it('the dialog is as tall as the window, not as tall as what is in it', () => {
    const cls = MOUTH_MAP_DIALOG.split(' ')
    expect(cls).toContain('lg:h-[calc(100dvh-4rem)]')
    expect(cls).toContain('h-[calc(100dvh-1rem)]')
    expect(cls.some(c => c.startsWith('max-h-'))).toBe(false)
  })
})
