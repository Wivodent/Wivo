/**
 * Settings -> Case setup draws every case list the clinic's own (2.4.3), and
 * Settings -> Materials / Machines draw the same cards (one list each). Server
 * rendered, no browser: what is drawn for a clinic's lists, for the owner and
 * for someone who may only look. The clicks themselves (catalogue, + New,
 * edit, hide, reorder, "Add to your list?") are driven in a browser by
 * dev/caseLists.browser.test.ts; the rules are shared/case/caseLists.test.ts.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { addToList, clinicLists, type CaseCatalog } from '@shared/case'
import { t } from '@/lib/i18n'

const lists: CaseCatalog = (() => {
  let l = clinicLists(undefined, ['Zirkoon HT', 'E.max', 'Vana vaha'], ['Ceramill Motion 2', 'Vana printer'])
  l = addToList(l, 'connections', 'Locator')!.lists
  return {
    ...l,
    materials: l.materials.map(m => (m.product === 'Vana vaha' ? { ...m, archived: true } : m)),
    connections: l.connections.map(o => (o.id === 'abutment_zr' ? { ...o, archived: true } : o)),
    machines: l.machines.map(o => (o.label === 'Vana printer' ? { ...o, archived: true } : o)),
  }
})()

vi.mock('../../stores/useSettings', () => ({
  useCaseCatalog: () => lists,
  useWorkTypes: () => ({ types: [{ nimi: 'Kroon', hex: '#111' }] }),
  useToothChart: () => 28,
  useSettings: () => ({ setCaseCatalog: () => {}, setToothChart: () => {}, updateWorkType: () => {} }),
}))
vi.mock('../../hooks/useStock', () => ({ useStockProducts: () => ({ data: [] }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => false }) }))
vi.mock('@/hooks/useWorkflowTemplates', () => ({ useWorkflowTemplates: () => ({ data: [] }) }))

const { CaseSetupSection, MaterialsListCard, MachinesListCard } = await import('./CaseSetupSection')

const entries = (html: string, list: string): string[] => {
  const part = html.split(`data-list="${list}"`)[1] ?? ''
  const end = part.indexOf('data-new-entry')
  return [...(end > 0 ? part.slice(0, end) : part).matchAll(/data-entry="([^"]+)"/g)].map(m => m[1])
}

describe('Settings -> Case setup', () => {
  const html = renderToStaticMarkup(<CaseSetupSection canEdit />)

  it('holds every case list: materials, implant systems, connections, Ti bases, scan bodies, methods, design modes, machines', () => {
    for (const k of ['materials', 'implantSystems', 'connections', 'tiBases', 'scanBodies', 'methods', 'designModes', 'machines']) {
      expect(html).toContain(`data-list="${k}"`)
    }
    expect(html).toContain(t('caseLists.intro').replace(/'/g, '&#x27;'))
  })

  it('in the clinic\'s order, the hidden ones out of the way behind "Show hidden (n)"', () => {
    expect(entries(html, 'materials')).toEqual(['clinic:Zirkoon HT', 'clinic:E.max'])
    expect(entries(html, 'connections')).toEqual(['screw_crown', 'abutment_ti', 'ti_base', 'multi_unit', lists.connections.at(-1)!.id])
    expect(entries(html, 'machines')).toHaveLength(1)
    expect(html.match(new RegExp(t('caseLists.showHidden', { n: 1 }).replace(/[()]/g, '\\$&'), 'g'))?.length).toBe(3)
  })

  it('Wivo\'s entries are marked and can be hidden, not removed; the clinic\'s own words are edited in place', () => {
    const conn = html.split('data-list="connections"')[1].split('data-new-entry')[0]
    expect(conn).toContain(`>${t('caseLists.wivo')}<`)
    expect(conn).toContain('value="Locator"')
    // One remove button: Locator's.
    expect(conn.match(new RegExp(`aria-label="${t('caseSetup.remove')}"`, 'g'))).toHaveLength(1)
  })

  it('each row can be moved up and down; the first cannot go up, the last cannot go down', () => {
    const mat = html.split('data-list="materials"')[1].split('data-new-entry')[0]
    const ups = [...mat.matchAll(new RegExp(`<button[^>]*aria-label="${t('caseLists.moveUp')}"[^>]*>`, 'g'))].map(m => m[0])
    expect(ups).toHaveLength(2)
    expect(ups[0]).toContain(' disabled=""')
    expect(ups[1]).not.toContain(' disabled=""')
    const downs = [...mat.matchAll(new RegExp(`<button[^>]*aria-label="${t('caseLists.moveDown')}"[^>]*>`, 'g'))].map(m => m[0])
    expect(downs[1]).toContain(' disabled=""')
  })

  it('"+ New" on every list, and "Add from Wivo catalogue" for materials, implant systems, Ti bases and scan bodies', () => {
    expect(html.match(/data-new-entry="true"/g)).toHaveLength(8)
    for (const k of ['materials', 'implantSystems', 'tiBases', 'scanBodies']) expect(html).toContain(`data-catalogue="${k}"`)
    expect(html).not.toContain('data-catalogue="connections"')
  })

  it('someone who may only look sees it all, and can change nothing', () => {
    const ro = renderToStaticMarkup(<CaseSetupSection canEdit={false} />)
    expect(ro).toContain(t('caseSetup.ownerOnly'))
    expect([...ro.matchAll(/<button[^>]*data-new-entry="true"[^>]*>/g)].every(m => m[0].includes(' disabled=""'))).toBe(true)
    expect([...ro.matchAll(/<button[^>]*data-catalogue="[^"]+"[^>]*>/g)].every(m => m[0].includes(' disabled=""'))).toBe(true)
  })
})

describe('Settings -> Materials and Machines: the same lists', () => {
  it('the same cards, the same entries, saying they are one list with Case setup', () => {
    const mat = renderToStaticMarkup(<MaterialsListCard canEdit note={t('caseLists.sameAsCaseSetup')} />)
    expect(entries(mat, 'materials')).toEqual(['clinic:Zirkoon HT', 'clinic:E.max'])
    expect(mat).toContain('data-one-list')
    const mach = renderToStaticMarkup(<MachinesListCard canEdit note={t('caseLists.sameAsCaseSetup')} />)
    expect(mach).toContain('value="Ceramill Motion 2"')
    expect(mach).not.toContain('value="Vana printer"')
  })
})
