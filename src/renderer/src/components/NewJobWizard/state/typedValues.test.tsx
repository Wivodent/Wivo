/**
 * "Other..." in every case list (2.4.2): a value the list does not have is
 * typed, kept on the item as typed, and shown on the job page, its print and
 * Edit job. A material chosen or typed in Add Job reaches the job.
 */
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createEmptyNewJobState, wizardFieldsFromCase } from '@shared/wizard'
import { normaliseCatalog, withClinicMaterials, clinicLists, editorLists, type CaseItem, type CaseState } from '@shared/case'
import { toJobInput } from './toJobInput'
import { itemSpecParts, itemMissing } from '../case/itemSpec'
import { MaterialField, MethodField, OtherSelect } from '../case/ItemFields'
import { t } from '@/lib/i18n'

const ctx = { defaultStatus: 'disain', quote: { production: 0, unpriced: [] } as never, types: [] }
const job = (items: CaseItem[], missing: number[] = []) => {
  const kase: CaseState = { items, missing }
  return toJobInput({ ...createEmptyNewJobState(), case: kase, ...wizardFieldsFromCase(kase) }, ctx)
}

describe('a material from Add Job reaches the job', () => {
  it('a typed material is on the item and is the job\'s material', () => {
    const j = job([{ id: 'a', too: 'Kroon', hambad: '11', restoration: 'crown', materialId: null, materjal: 'Zolid Gen-X' }])
    expect(j.work_items[0].materjal).toBe('Zolid Gen-X')
    expect(j.materjal).toBe('Zolid Gen-X')
  })

  it('typed method and connection ride on the item, and the missing teeth on the job', () => {
    const j = job([{
      id: 'a', too: 'Implantkroon', hambad: '15', restoration: 'implant_crown', implantaadid: '15', methodOther: 'Sintered',
      implantSpecs: { 15: { manufacturer: 'Bredent', platform: '4.0', connectionOther: 'Conical hybrid', scanBody: 'Bredent SB' } },
    } as CaseItem], [15])
    expect(j.work_items[0]).toMatchObject({ methodOther: 'Sintered', implantSpecs: { 15: { connectionOther: 'Conical hybrid' } } })
    expect(j.case_meta).toEqual({ missing: [15] })
  })
})

describe('how an item is made, as words', () => {
  it('typed values as typed, list values by their label', () => {
    const item = {
      id: 'a', too: 'X', hambad: '15', implantaadid: '15', methodOther: ' Sintered ',
      implantSpecs: { 15: { manufacturer: 'Bredent', platform: '4.0', connectionOther: 'Conical hybrid', tiBase: 'My base', scanBody: 'Bredent SB' } },
    } as CaseItem
    expect(itemSpecParts(item)).toEqual(['Sintered', 'Bredent 4.0', 'Conical hybrid', `${t('caseEditor.tiBase')}: My base`, `${t('caseEditor.scanBody')}: Bredent SB`])
    expect(itemSpecParts({ id: 'b', too: 'X', hambad: '11', method: 'milled' } as CaseItem)).toHaveLength(1)
  })

  it('an item\'s teeth marked missing', () => {
    expect(itemMissing({ hambad: '14,15,16' }, [15, 26])).toEqual([15])
  })
})

describe('the fields offer "Other..."', () => {
  const catalog = withClinicMaterials(normaliseCatalog(undefined), ['Zirkoon'])

  it('materials: the clinic\'s one list in its order, "Other..." last; Wivo\'s catalogue is not offered (Case setup adds from it, 2.4.3)', () => {
    const lists = editorLists(clinicLists(undefined, ['Zirkoon', 'E.max'], []))
    const html = renderToStaticMarkup(<MaterialField catalog={lists} restoration="crown" value={null} onChange={() => {}} />)
    const at = (s: string) => html.indexOf(s)
    expect(at('Zirkoon')).toBeGreaterThan(-1)
    expect(at('Zirkoon')).toBeLessThan(at('E.max'))
    expect(at('E.max')).toBeLessThan(at(t('caseEditor.other')))
    expect(html).not.toContain('IPS e.max CAD')
  })

  it('a typed material shows "Other..." chosen and its name in the field', () => {
    const html = renderToStaticMarkup(<MaterialField catalog={catalog} restoration="crown" value={null} label="Zolid Gen-X" onChange={() => {}} />)
    expect(html).toMatch(/<option value="__other" selected="">/)
    expect(html).toContain('value="Zolid Gen-X"')
  })

  it('a value not on the list shows as typed; one on it does not open the field', () => {
    const opts = [{ value: 'Medentika TiBase', label: 'Medentika TiBase' }]
    expect(renderToStaticMarkup(<OtherSelect id="x" value="My base" options={opts} empty="-" onChange={() => {}} />)).toContain('value="My base"')
    expect(renderToStaticMarkup(<OtherSelect id="x" value="Medentika TiBase" options={opts} empty="-" onChange={() => {}} />)).not.toContain('<input')
  })

  it('the method offers "Other..." and shows a typed one', () => {
    const html = renderToStaticMarkup(<MethodField catalog={catalog} materialId={null} value={null} other="Sintered" onChange={() => {}} />)
    expect(html).toContain(t('caseEditor.other'))
    expect(html).toContain('value="Sintered"')
  })
})
