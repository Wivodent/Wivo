/**
 * "Add to your list?" (2.4.3): under a value typed in "Other...", for the
 * people who may change the clinic's lists (a CaseListOfferContext is given;
 * the app gives it to the owner). Never for a value already on the list, never
 * without the context. Old jobs show a hidden entry as chosen.
 */
import { describe, it, expect, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { clinicLists, editorLists, addToList, type CaseCatalog } from '@shared/case'
import { CaseListOfferContext, type CaseListOffer } from './caseListOffer'
import { MaterialField, MachineField, MethodField, ImplantField, DesignModeField } from './ItemFields'
import { t } from '@/lib/i18n'

const base = clinicLists(undefined, ['Zirkoon', 'Emax'], ['Pro2', 'Old printer'])
const lists: CaseCatalog = editorLists({
  ...addToList(base, 'methods', 'Sintered')!.lists,
  materials: base.materials.map(m => (m.product === 'Emax' ? { ...m, archived: true } : m)),
  machines: base.machines.map(o => (o.label === 'Old printer' ? { ...o, archived: true } : o)),
  connections: base.connections.map(o => (o.id === 'abutment_zr' ? { ...o, archived: true } : o)),
})
const add = vi.fn<CaseListOffer['add']>(() => null)
const owner = (node: ReactNode) => renderToStaticMarkup(<CaseListOfferContext.Provider value={{ add }}>{node}</CaseListOfferContext.Provider>)
const offer = t('caseLists.addYes')

describe('"Add to your list?"', () => {
  it('a typed material: offered to the owner, with its name; nobody else is offered it', () => {
    const field = <MaterialField catalog={lists} restoration="crown" value={null} label="Zolid Gen-X" onChange={() => {}} />
    const html = owner(field)
    expect(html).toContain('data-add-to-list="materials"')
    expect(html).toContain(t('caseLists.addOffer', { value: 'Zolid Gen-X' }).replace(/"/g, '&quot;'))
    expect(html).toContain(offer)
    expect(renderToStaticMarkup(field)).not.toContain('data-add-to-list')
  })

  it('a typed machine, method, implant system, connection, scan body and design mode are offered', () => {
    expect(owner(<MachineField machines={['Pro2']} catalog={lists} value="Programat P710" onChange={() => {}} />)).toContain('data-add-to-list="machines"')
    expect(owner(<MethodField catalog={lists} materialId={null} value={null} other="Polished" onChange={() => {}} />)).toContain('data-add-to-list="methods"')
    const implant = owner(<ImplantField catalog={lists} value={{ systemId: null, manufacturer: 'Bego Semados', connectionOther: 'Conical', scanBody: 'My SB' }} onChange={() => {}} />)
    for (const k of ['implantSystems', 'connections', 'scanBodies']) expect(implant).toContain(`data-add-to-list="${k}"`)
    expect(owner(<DesignModeField catalog={lists} value="Library tooth" onChange={() => {}} />)).toContain('data-add-to-list="designModes"')
  })

  it('a platform typed for a system on the list is offered for that system', () => {
    const sys = lists.implantSystems.find(s => s.id === 'straumann-blx')!
    const html = owner(<ImplantField catalog={lists} value={{ systemId: sys.id, manufacturer: sys.manufacturer, line: sys.line, platform: 'NB' }} onChange={() => {}} />)
    expect(html).toContain('data-add-to-list="platforms"')
  })

  it('a value already on the list is not offered', () => {
    expect(owner(<MachineField machines={['Pro2']} catalog={lists} value="Pro2" onChange={() => {}} />)).not.toContain('data-add-to-list')
    expect(owner(<MethodField catalog={lists} materialId={null} value={null} other="Sintered" onChange={() => {}} />)).not.toContain('data-add-to-list')
    expect(owner(<DesignModeField catalog={lists} value="copy" onChange={() => {}} />)).not.toContain('data-add-to-list')
  })
})

describe('the editor reads the clinic\'s lists; old jobs keep what they have', () => {
  it('the clinic\'s own method is a choice of its own, chosen when the item has it', () => {
    const html = renderToStaticMarkup(<MethodField catalog={lists} materialId={null} value={null} other="Sintered" onChange={() => {}} />)
    expect(html).toMatch(/aria-checked="true"[^>]*>Sintered</)
    expect(html).not.toContain(t('caseEditor.otherMethod'))
  })

  it('a hidden material, machine or connection is not offered, but an item that has it shows it chosen', () => {
    const fresh = renderToStaticMarkup(<MaterialField catalog={lists} restoration="crown" value={null} onChange={() => {}} />)
    expect(fresh).not.toContain('>Emax<')
    const old = renderToStaticMarkup(<MaterialField catalog={lists} restoration="crown" value="clinic:Emax" label="Emax" onChange={() => {}} />)
    expect(old).toMatch(/<option value="clinic:Emax" selected="">Emax<\/option>/)
    expect(renderToStaticMarkup(<MachineField machines={['Pro2']} catalog={lists} value={null} onChange={() => {}} />)).not.toContain('Old printer')
    expect(renderToStaticMarkup(<MachineField machines={['Pro2']} catalog={lists} value="Old printer" onChange={() => {}} />))
      .toMatch(/<option value="Old printer" selected="">/)
    const conn = renderToStaticMarkup(<ImplantField catalog={lists} value={{ connection: 'abutment_zr' }} onChange={() => {}} />)
    expect(conn).toMatch(/<option value="abutment_zr" selected="">/)
    expect(renderToStaticMarkup(<ImplantField catalog={lists} value={{}} onChange={() => {}} />)).not.toContain('value="abutment_zr"')
  })

  it('an old job\'s catalogue material (chosen before the clinic had its list) shows as chosen', () => {
    const html = renderToStaticMarkup(<MaterialField catalog={lists} restoration="crown" value="kuraray-katana-stml" label="Kuraray Noritake KATANA Zirconia STML" onChange={() => {}} />)
    expect(html).toMatch(/<option value="kuraray-katana-stml" selected="">/)
  })
})
