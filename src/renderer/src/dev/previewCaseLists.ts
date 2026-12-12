/**
 * DEV ONLY: a clinic's case lists as 2.4.3 saves them (shared/case/caseLists),
 * for the job preview's ?lists=demo (Settings -> Case setup, Settings ->
 * Materials and Machines, Edit job's "Add to your list?"): its own materials
 * in its order (one from Wivo's catalogue, one hidden), Wivo's implant systems
 * but one, its own connection "Locator" and Wivo's zirconia abutment hidden,
 * its own method "Sintered", two machines and a hidden one.
 */
import { addFromCatalogue, addToList, clinicLists, forStorage, type CaseCatalog } from '@shared/case'

export function demoCaseLists(): { caseCatalog: CaseCatalog; materjalid: string[]; masinad: string[] } {
  let l = clinicLists(undefined, ['Zirkoon HT', 'E.max', 'PMMA ajutine', 'Vana vaha'], ['Ceramill Motion 2', 'SprintRay Pro 95', 'Vana printer'])
  l = addFromCatalogue(l, 'materials', 'ivoclar-emax-cad')
  l = addToList(l, 'connections', 'Locator')!.lists
  l = addToList(l, 'methods', 'Sintered')!.lists
  l = {
    ...l,
    materials: l.materials.map(m => (m.product === 'Vana vaha' ? { ...m, archived: true } : m)),
    implantSystems: l.implantSystems.map(s => (s.id === 'zimvie-tsv' ? { ...s, archived: true } : s)),
    connections: l.connections.map(o => (o.id === 'abutment_zr' ? { ...o, archived: true } : o)),
    machines: l.machines.map(o => (o.label === 'Vana printer' ? { ...o, archived: true } : o)),
  }
  const s = forStorage(l)
  return { caseCatalog: s.caseCatalog, materjalid: s.materials, masinad: s.machines }
}
