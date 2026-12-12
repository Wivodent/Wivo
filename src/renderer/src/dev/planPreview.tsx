/**
 * DEV ONLY: treatment plans, releases 1 and 2 (docs/PLAN-TREATMENT-PLAN.md 12,
 * steps 1-5) on made-up data with no database: the builder with the board's
 * Plan A (PlanBuilder), a new plan, the patient card's Treatment plans panel,
 * Settings -> Patient price list with its treatment plan part; the options
 * for the patient (PlanOptions, full screen) and the doctor's look at them,
 * and the PDF's page, each in the plan's language.
 *
 *   ?page=builder|new|panel|settings|options|compare|pdf&theme=hele|contrast&plang=en|et|ru|lv&state=accepted
 *
 * Release 3: the builder's "Visits & payment" (and "Next · accept") opens
 * steps 3 and 4 on the plan's saved visits; state=accepted shows the plan as
 * accepting leaves it.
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
      { key: 'zr', nimi: 'Zirconia', nimed: { en: 'zirconia', et: 'tsirkoon', ru: 'диоксид циркония', lv: 'cirkonijs' }, hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
      { key: 'mc', nimi: 'Metal-ceramic', nimed: { en: 'metal-ceramic', et: 'metallkeraamika', ru: 'металлокерамика', lv: 'metālkeramika' }, hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('emax', 'Veneer / e.max crown', 2, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', workType: 'Kroon', nimed: { en: 'Ceramic crown', et: 'Keraamiline kroon', ru: 'Керамическая коронка', lv: 'Keramikas kronis' }, materjalid: [
      { key: 'emax', nimi: 'e.max layered', nimed: { en: 'pressed ceramic', et: 'pressitud keraamika', ru: 'прессованная керамика', lv: 'presēta keramika' }, hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('implant', 'Implant', 3, {
    samm: [{ pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true }, { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', restoration: 'implant_crown', hind: 1150, nimed: { en: 'Implant', et: 'Implantaat', ru: 'Имплантат', lv: 'Implants' }, materjalid: [] } }),
  svc('bridge', 'Bridge', 5, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'bridge', marks: 'restoration', restoration: 'bridge', workType: 'Sild', nimed: { en: 'Bridge', et: 'Sild', ru: 'Мост', lv: 'Tilts' }, materjalid: [
      { key: 'zr', nimi: 'Zirconia', nimed: { en: 'zirconia', et: 'tsirkoon', ru: 'диоксид циркония', lv: 'cirkonijs' }, hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('extraction', 'Extraction', 6, { samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, nimed: { en: 'Extraction', et: 'Hamba eemaldamine', ru: 'Удаление зуба', lv: 'Zoba ekstrakcija' }, materjalid: [] } }),
  svc('filling', 'Filling', 7, { samm: [{ pealkiri: 'Filling', liik: 'treatment', kestusMin: 40 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'surface', hind: 85, nimed: { en: 'Filling', ru: 'Пломба', lv: 'Plomba' }, materjalid: [] } }),
  svc('whitening', 'Whitening', 8, { samm: [{ pealkiri: 'Whitening', liik: 'treatment', kestusMin: 60 }],
    raviplaan: { pakutav: true, kind: 'mouth', marks: 'none', hind: 290, nimed: { en: 'Whitening', et: 'Valgendamine', ru: 'Отбеливание' }, materjalid: [] } }),
  svc('hygiene', 'Hygiene', 9, { hinnaAlates: 65, hinnaKuni: 65 }),
]

try {
  localStorage.setItem('wivo_lang', 'en')
  // Add Job's own draft from an earlier shot would open first ("Make jobs", release 4): every shot starts without one.
  localStorage.removeItem('wivo_newjob_draft_v1')
  const saved = JSON.parse(localStorage.getItem('wivo_settings_v2') ?? '{}') as Record<string, unknown>
  localStorage.setItem('wivo_settings_v2', JSON.stringify({ ...saved, teema: theme, kliinilineRezhiim: true, avalikudTeenused: LIST, planDiscountPct: 5 }))
} catch { /* private window */ }

const { installPlanPreviewFetch, previewOptions, PREVIEW_PATIENT, PREVIEW_JOBS } = await import('./previewPlan')
installPlanPreviewFetch(LIST, q.get('state') === 'accepted')

const [{ StrictMode }, { createRoot }, { QueryClient, QueryClientProvider }, { PipelineProvider }, { PlanBuilder }, { TreatmentPlansPanel }, { PublicServicesSection }] = await Promise.all([
  import('react'), import('react-dom/client'), import('@tanstack/react-query'), import('../context/PipelineContext'),
  import('../components/TreatmentPlan/PlanBuilder'), import('../components/TreatmentPlan/TreatmentPlansPanel'),
  import('../components/Settings/PublicServicesSection'),
])
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
// The estimate's "today", so the dates on the shots stay the same.
const NOW = new Date('2026-12-11T12:00:00')

/** Step 2 (release 2): the options view and the PDF, in the plan's language, from the same plan. */
async function stepTwo(): Promise<JSX.Element | null> {
  if (!['options', 'compare', 'pdf'].includes(page)) return null
  const [{ PlanOptions }, { planPdfHtml }, { mouthMapSvg }, { mouthToday }, { planLayerOf }, plan, { chartTeeth }] = await Promise.all([
    import('../components/TreatmentPlan/PlanOptions'), import('../components/TreatmentPlan/planPdf'), import('../lib/mouthMapSvg'),
    import('../components/Patients/mouthToday'), import('../components/TreatmentPlan/planDraft'), import('@shared/plan'), import('@shared/case'),
  ])
  const lang = (['en', 'et', 'ru', 'lv'] as const).find(l => l === q.get('plang')) ?? 'lv'
  const options = previewOptions(LIST)
  const settings = { ...plan.PLAN_SETTINGS_DEFAULTS, planInstalments: 12 }
  const views = plan.patientOptions(options, { lang, services: LIST, settings, deposit: 500, doctorName: 'Kask' })
  const today = mouthToday(PREVIEW_JOBS, [], new Map([[18, 'puudub' as const]]), 'valmis')
  const layers = options.map(o => planLayerOf(o, LIST, 'plan'))
  if (page === 'pdf') {
    const html = planPdfHtml({
      lang, clinicName: 'Wivo Clinic', patientName: 'Anna Tamm', doctorName: 'Kask', today: '2026-12-11', version: 1, title: 'Lower left and front',
      note: null, validUntil: '2027-01-10', deposit: 500, vat: plan.vatOf(options, LIST), options: views,
      maps: options.map((_, i) => mouthMapSvg(today.kase, today.colors, {
        chart: chartTeeth(28, { items: [...today.kase.items, ...layers[i].kase.items], missing: today.kase.missing }), plan: layers[i], width: 360,
      })),
    })
    // The PDF's own page, on an A4 sheet: its style and its body, as printToPDF gets them.
    const doc = new DOMParser().parseFromString(html, 'text/html')
    return (
      <main style={{ background: '#e5e7eb', padding: 24, minHeight: '100vh' }}>
        <style>{doc.querySelector('style')?.textContent ?? ''}</style>
        <div style={{ width: '210mm', minHeight: '297mm', margin: '0 auto', background: '#fff', padding: '14mm', boxSizing: 'border-box', color: '#111' }}
          dangerouslySetInnerHTML={{ __html: doc.body.innerHTML }} />
      </main>
    )
  }
  return (
    <main className="theme-page min-h-screen bg-bg">
      <PlanOptions mode={page === 'compare' ? 'doctor' : 'present'} lang={lang} views={views} layers={layers} today={today} toothChart={28}
        patientName="Anna Tamm" doctorName="Kask" deposit={500} validUntil="2027-01-10" chosenId={null} canPresent
        onLanguage={() => {}} onChoose={() => {}} onBack={() => {}} onShowToPatient={() => {}} onPdf={() => {}} />
    </main>
  )
}
const two = await stepTwo()

/** Release 4: the patient card's Mouth & history with "Show plan" on, and tooth 21's card with "Plan on 21". */
async function mouthPage(): Promise<JSX.Element | null> {
  if (page !== 'mouth') return null
  const [{ PatientMouthTab }, { shownPlanOf }] = await Promise.all([
    import('../components/Patients/PatientMouthTab'), import('../components/TreatmentPlan/shownPlan'),
  ])
  const options = previewOptions(LIST)
  const plan = { id: 'plan-1', org_id: 'preview-clinic', patient_id: 'patient-anna', version: 1, previous_id: null, status: 'accepted' as const,
    title: 'Lower left and front', doctor_id: 'preview-user', language: 'lv' as const, prices_valid_until: '2027-01-10', chosen_option_id: 'opt-A',
    deposit: 500, deposit_invoice_id: 'inv-deposit', created_at: '2026-12-11T09:30:00Z', updated_at: '2026-12-11T09:30:00Z' }
  const shown = shownPlanOf({
    plans: [plan],
    options: options.map(o => ({ id: o.id, org_id: 'preview-clinic', plan_id: 'plan-1', label: o.label, title: o.title, subtitle: o.subtitle,
      doctor_recommends: o.doctor_recommends, discount_pct: o.discount_pct, discount_amount: o.discount_amount, sort: o.sort })),
    items: options.flatMap(o => o.items.map((i, n) => ({ ...i, org_id: 'preview-clinic', plan_id: 'plan-1', option_id: o.id, sort: n, names: i.names as Record<string, string>,
      material_names: i.material_names as Record<string, string> | null }))),
  }, LIST)
  return (
    <main className="theme-page min-h-screen bg-bg p-6">
      <PatientMouthTab patient={PREVIEW_PATIENT} patientJobs={PREVIEW_JOBS} orderRefs={new Map()} onJobClick={() => {}} onError={() => {}}
        onNewJob={() => {}} plan={shown} initialShowPlan={q.get('show') !== 'off'} initialTooth={21} onPlanTooth={() => {}} />
    </main>
  )
}
const mouth = await mouthPage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <PipelineProvider>
        {two ?? mouth ?? (page === 'panel'
          ? <main className="theme-page min-h-screen bg-bg p-6"><div className="max-w-md"><TreatmentPlansPanel patient={PREVIEW_PATIENT} onOpen={() => {}} onNew={() => {}} /></div></main>
          : page === 'settings'
          ? <main className="theme-page min-h-screen bg-bg p-6"><div className="card max-w-3xl p-5" data-preview-services><PublicServicesSection /></div></main>
          : <PlanBuilder patient={PREVIEW_PATIENT} patientJobs={PREVIEW_JOBS} planId={page === 'new' ? null : 'plan-1'}
              initialTeeth={q.get('teeth') ? q.get('teeth')!.split(',').map(Number) : undefined} onClose={() => {}} now={NOW} />)}
      </PipelineProvider>
    </QueryClientProvider>
  </StrictMode>,
)
