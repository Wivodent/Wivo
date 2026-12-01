/**
 * The job page's Mouth map (test copy 2026-12-01): the job's case read only on
 * the mouth map, drawn as a Network order's is (CaseMapView).
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { EMPTY_CASE, applyRestoration, caseOfJob, teethLabel, type CaseState } from '@shared/case'
import { t } from '@/lib/i18n'

vi.mock('@/stores/useSettings', () => ({
  useWorkTypes: () => ({ types: [] }),
  useToothChart: () => 28,
}))

const { JobMouthMapButton, jobMapRow, MOUTH_MAP_BUTTON } = await import('./JobMouthMap')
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

  // Kevin, 2026-12-01: it looks like a button in both themes, as Add revision beside it, not bare grey text.
  it('the button has an outline and a fill, in the accent of whichever theme', () => {
    const job = { work_items: testJob().items, too: 'Kroon', hambad: '13,12,11,21' }
    const html = renderToStaticMarkup(<JobMouthMapButton job={job as never} />)
    expect(html).toContain(`class="${MOUTH_MAP_BUTTON}"`)
    for (const c of ['border', 'border-accent/40', 'bg-accent/10', 'text-accent']) expect(MOUTH_MAP_BUTTON.split(' ')).toContain(c)
    expect(MOUTH_MAP_BUTTON).not.toMatch(/text-ink-muted|#[0-9a-f]{3,6}/i)
  })
})
