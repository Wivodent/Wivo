/**
 * DEV ONLY: the settings store's hooks for the chart preview, with the
 * defaults and no database (vite.chart-preview.config.ts puts this file in
 * place of stores/useSettings). The Add Job states draw the real case panel,
 * whose fields read the work types, the catalog and the machines from here.
 */
import { clinicLists, editorLists, type CaseCatalog } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'

// The defaults, and two framework types (docs/PLAN-FRAMEWORK.md: the framework-* states): one stands for Metal bar.
const types: WorkType[] = [
  ...DEFAULT_WORK_TYPES,
  { nimi: 'Titanium bar', hex: '#64748B', raam: true, raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas', katalog: 'titanium-bar' },
  { nimi: 'PEEK bar', hex: '#94A3B8', raam: true, hind: 650, katalog: 'peek-bar' },
]
const settings = {
  masinad: ['Ceramill Motion 2', 'SprintRay Pro 95', 'Programat P710'],
  // The clinic's own Settings -> Materials: the editor's material list (2.4.3).
  materjalid: ['Zirkoon', 'E.max', 'Ivoclar IPS e.max CAD'],
  tooValikud: [{ id: 'metal-bar', nimi: 'Metal bar', lisahind: 144, yhik: 'hammas' as const }],
  tooTuubid: types,
  toothChart: 28 as const,
}
// The clinic's own lists (2.4.3): Settings -> Materials and Machines are its materials and machines.
const catalog: CaseCatalog = clinicLists(undefined, settings.materjalid, settings.masinad)

export function useSettings() {
  return { settings, setSettings: () => {}, save: () => {} } as never as { settings: typeof settings; setSettings: () => void; save: () => void }
}

export function useWorkTypes() {
  return {
    types,
    resolve: (too: string | null | undefined) => types.find(w => w.nimi === too) ?? null,
    hex: (too: string | null | undefined) => types.find(w => w.nimi === too)?.hex ?? '#64748b',
    label: (too: string | null | undefined) => too ?? '',
    present: () => [] as WorkType[],
  }
}

export const useToothChart = (): 28 | 32 => 28
export const useCaseCatalog = (): CaseCatalog => catalog
const editorCatalog = editorLists(catalog)
export const useEditorCatalog = (): CaseCatalog => editorCatalog
export const priceBookOf = () => null
