/**
 * DEV ONLY: treatment plans, release 1 (docs/PLAN-TREATMENT-PLAN.md 12, steps
 * 1-4) on made-up data with no database: the builder with the board's Plan A
 * (PlanBuilder), a new plan, the patient card's Treatment plans panel, and
 * Settings -> Patient price list with its treatment plan part.
 *
 *   ?page=builder|new|panel|settings&theme=hele|contrast
 *
 *   npm run plan:preview  -> http://localhost:5189/plan-preview.html
 *   npm run plan:shots    -> docs/plan-preview/*.png
 *
 * The Supabase address is https://preview.invalid (vite.plan-preview.config.ts),
 * a name that never resolves; the shim below answers every request to it
 * before anything is sent, so no project is ever asked.
 */
import type { PublicService } from '@shared/portal/publicService'
import '../styles/index.css'

const q = new URLSearchParams(location.search)
const theme = q.get('theme') === 'contrast' ? 'contrast' : 'hele'
const page = q.get('page') ?? 'builder'
document.documentElement.dataset.theme = theme

const svc = (id: string, nimi: string, jarjekord: number, more: Partial<PublicService>): PublicService => ({
  id, nimi, jarjekord, avalik: true, hinnaAlates: 0, hinnaKuni: 0, kmSisaldub: true, samm: [], kestusMin: 30, broneeritavSamm: 0, kinnitus: 'puudub', ...more,
})
/** The made-up clinic's own price list: the board's treatments, in its own order. */
const LIST: PublicService[] = [
  svc('crown', 'Crown', 1, { hinnaAlates: 240, hinnaKuni: 420,
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', workType: 'Kroon', nimed: { et: 'Kroon', ru: 'Коронка', lv: 'Kronis' }, materjalid: [
      { key: 'zr', nimi: 'Zirconia', nimed: { et: 'Tsirkoon', lv: 'Cirkonijs' }, hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
      { key: 'mc', nimi: 'Metal-ceramic', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('emax', 'Veneer / e.max crown', 2, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', workType: 'Kroon', materjalid: [
      { key: 'emax', nimi: 'e.max layered', hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('implant', 'Implant', 3, {
    samm: [{ pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true }, { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', restoration: 'implant_crown', hind: 1150, materjalid: [] } }),
  svc('bridge', 'Bridge', 5, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'bridge', marks: 'restoration', restoration: 'bridge', workType: 'Sild', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('extraction', 'Extraction', 6, { samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, materjalid: [] } }),
  svc('filling', 'Filling', 7, { samm: [{ pealkiri: 'Filling', liik: 'treatment', kestusMin: 40 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'surface', hind: 85, materjalid: [] } }),
  svc('whitening', 'Whitening', 8, { samm: [{ pealkiri: 'Whitening', liik: 'treatment', kestusMin: 60 }],
    raviplaan: { pakutav: true, kind: 'mouth', marks: 'none', hind: 290, materjalid: [] } }),
  svc('hygiene', 'Hygiene', 9, { hinnaAlates: 65, hinnaKuni: 65 }),
]

try {
  localStorage.setItem('wivo_lang', 'en')
  const saved = JSON.parse(localStorage.getItem('wivo_settings_v2') ?? '{}') as Record<string, unknown>
  localStorage.setItem('wivo_settings_v2', JSON.stringify({ ...saved, teema: theme, kliinilineRezhiim: true, avalikudTeenused: LIST, planDiscountPct: 5 }))
} catch { /* private window */ }

const { installPlanPreviewFetch, PREVIEW_PATIENT, PREVIEW_JOBS } = await import('./previewPlan')
installPlanPreviewFetch(LIST)

const [{ StrictMode }, { createRoot }, { QueryClient, QueryClientProvider }, { PipelineProvider }, { PlanBuilder }, { TreatmentPlansPanel }, { PublicServicesSection }] = await Promise.all([
  import('react'), import('react-dom/client'), import('@tanstack/react-query'), import('../context/PipelineContext'),
  import('../components/TreatmentPlan/PlanBuilder'), import('../components/TreatmentPlan/TreatmentPlansPanel'),
  import('../components/Settings/PublicServicesSection'),
])
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
// The estimate's "today", so the dates on the shots stay the same.
const NOW = new Date('2026-12-11T12:00:00')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <PipelineProvider>
        {page === 'panel'
          ? <main className="theme-page min-h-screen bg-bg p-6"><div className="max-w-md"><TreatmentPlansPanel patient={PREVIEW_PATIENT} onOpen={() => {}} onNew={() => {}} /></div></main>
          : page === 'settings'
          ? <main className="theme-page min-h-screen bg-bg p-6"><div className="card max-w-3xl p-5" data-preview-services><PublicServicesSection /></div></main>
          : <PlanBuilder patient={PREVIEW_PATIENT} patientJobs={PREVIEW_JOBS} planId={page === 'new' ? null : 'plan-1'} onClose={() => {}} now={NOW} />}
      </PipelineProvider>
    </QueryClientProvider>
  </StrictMode>,
)
