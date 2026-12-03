/**
 * DEV ONLY: the settings store's hooks for the chart preview, with the
 * defaults and no database (vite.chart-preview.config.ts puts this file in
 * place of stores/useSettings). The Add Job states draw the real case panel,
 * whose fields read the work types, the catalog and the machines from here.
 */
import { normaliseCatalog, withClinicMaterials, type CaseCatalog } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'

const types = DEFAULT_WORK_TYPES as readonly WorkType[] as WorkType[]
const settings = {
  masinad: ['Ceramill Motion 2', 'SprintRay Pro 95', 'Programat P710'],
  // The clinic's own Settings -> Materials, first in the editor's list (2.4.2).
  materjalid: ['Zirkoon', 'E.max', 'Ivoclar IPS e.max CAD'],
  tooValikud: [],
  tooTuubid: types,
  toothChart: 28 as const,
}
const catalog: CaseCatalog = normaliseCatalog(undefined)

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
const editorCatalog = withClinicMaterials(catalog, settings.materjalid)
export const useEditorCatalog = (): CaseCatalog => editorCatalog
export const priceBookOf = () => null
