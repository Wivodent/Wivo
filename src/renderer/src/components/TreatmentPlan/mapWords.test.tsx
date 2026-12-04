/**
 * The mouth map in the plan's language (Kevin 2026-12-04, (b)): in Present
 * mode every word the map says (the sides, the jaws, each tooth's label) is
 * the plan's, with no clinical detail; the second screen's picture writes the
 * sides in the plan's language; the PDF's map is as it was.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { chartTeeth, type CaseState } from '@shared/case'
import { PATIENT_TEXT_KEYS, patientMapWords, pt } from '@shared/plan'
import { MouthMap } from '../NewJobWizard/case/MouthMap'
import { SquareChart } from '../NewJobWizard/case/SquareChart'
import { mouthMapSvg } from '../../lib/mouthMapSvg'

vi.mock('@/lib/mouthMap', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/mouthMap')>()
  return { ...real, mapImage: (name: string) => ({ src: `/${name}.png`, srcSet: '' }) }
})

const kase: CaseState = { items: [{ id: 'a', too: 'Kroon', hambad: '11,21', restoration: 'crown', materjal: 'Zirconia' }], missing: [] }
const colors = new Map([['a', '#6d4fd8']])
const noop = () => {}
const base = { kase, colors, selection: [], anchor: null, activeId: null, onTooth: noop, onSweep: noop, onMenu: noop, mirror: false, readOnly: true, noGroupLegend: true }

describe('the map speaks the plan\'s language', () => {
  it('the words exist in every plan language', () => {
    for (const k of ['toothN', 'mapPlanned', 'mapExtraction'] as const) expect(PATIENT_TEXT_KEYS).toContain(k)
    expect(patientMapWords('lv').tooth(11)).toBe('Zobs 11')
    expect(patientMapWords('et').right).toBe(pt('et', 'right'))
  })

  it('Present mode\'s map (both shapes): Latvian sides, jaws and tooth labels; no material, no app words', () => {
    const words = patientMapWords('lv')
    for (const html of [
      renderToStaticMarkup(<MouthMap {...base} chart={chartTeeth(28, kase)} words={words} />),
      renderToStaticMarkup(<SquareChart {...base} chart={chartTeeth(28, kase)} words={words} />),
    ]) {
      expect(html).toContain('aria-label="Zobs 11"')
      expect(html).toContain(words.right)
      expect(html).toContain(`aria-label="${words.upperJaw}"`)
      expect(html).not.toContain('Zirconia')
      expect(html).not.toMatch(/aria-label="Tooth /)
    }
  })

  it('without words, the map is the app\'s as before (its labels with the detail)', () => {
    const html = renderToStaticMarkup(<MouthMap {...base} chart={chartTeeth(28, kase)} />)
    expect(html).toContain('Zirconia')
  })

  it('the second screen\'s picture writes the sides in the plan\'s language; the PDF\'s writes none', () => {
    const sides = { right: pt('ru', 'right'), left: pt('ru', 'left') }
    const shown = mouthMapSvg(kase, colors, { sides })
    expect(shown.match(/data-map-side/g)).toHaveLength(2)
    expect(shown).toContain(`>${sides.right}</text>`)
    expect(mouthMapSvg(kase, colors)).not.toContain('data-map-side')
    const builder = readFileSync(join(__dirname, 'PlanBuilder.tsx'), 'utf8')
    expect(builder).toContain("maps: optionMaps({ right: pt(lang, 'right'), left: pt(lang, 'left') })")
    expect(builder).toMatch(/const maps = optionMaps\(\)/)
    expect(readFileSync(join(__dirname, 'PlanOptions.tsx'), 'utf8')).toContain('words={patientMapWords(L)}')
  })
})
