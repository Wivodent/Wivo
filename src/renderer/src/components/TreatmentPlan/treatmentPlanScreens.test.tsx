/**
 * Treatment plans, release 1 (docs/PLAN-TREATMENT-PLAN.md 12, steps 2-4), on
 * screen (server-side, no browser): the board's Plan A in the builder adds up
 * to 3 120 / -156 / 2 964 with the footer line; the treatments keep the
 * clinic's order; the map draws the plan dashed and the extraction as a
 * cross, and a map without a plan is unchanged; the static map for the PDF;
 * the entry points need the module; and the words (14).
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { chartTeeth, type CaseState } from '@shared/case'
import { emptyPublicService, type PublicService } from '@shared/portal/publicService'
import { PLAN_SETTINGS_DEFAULTS, forbiddenWords } from '@shared/plan'
import { en } from '@shared/i18n/en'
import { et } from '@shared/i18n/et'
import { ru } from '@shared/i18n/ru'
import { MouthMap } from '../NewJobWizard/case/MouthMap'
import { mouthMapSvg } from '@/lib/mouthMapSvg'
import { planAccess } from './planAccess'
import { t } from '@/lib/i18n'
import { newItem, newOption, planLayerOf, withMaterial, type ItemRow, type OptionRow, type PlanRow } from './planDraft'

const svc = (id: string, jarjekord: number, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, jarjekord), nimi: id, ...more })
/** The board's five treatments, as a clinic enters them (the clinic's own order). */
const LIST: PublicService[] = [
  svc('Crown', 1, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
      { key: 'mc', nimi: 'Metal-ceramic', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('e.max crown', 2, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', materjalid: [
      { key: 'emax', nimi: 'e.max layered', hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('Implant', 3, { samm: [{ pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true }, { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', restoration: 'implant_crown', hind: 1150, materjalid: [] } }),
  svc('Bridge', 5, { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'bridge', marks: 'restoration', restoration: 'bridge', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } }),
  svc('Extraction', 6, { samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, materjalid: [] } }),
  svc('Website only', 0, {}),
]
const byId = (id: string) => LIST.find(s => s.id === id)!

/** The board's Plan A as saved rows. */
const optA = { ...newOption('A', PLAN_SETTINGS_DEFAULTS, 0), id: 'opt-a', discount_pct: 5 }
const items = [
  newItem(byId('Extraction'), [47], null, 0),
  newItem(byId('Implant'), [36], null, 1),
  withMaterial(newItem(byId('Bridge'), [35, 36, 37], null, 2), byId('Bridge'), 'zr'),
  { ...withMaterial(newItem(byId('e.max crown'), [21, 22], null, 3), byId('e.max crown'), 'emax'), shade: 'A2' },
  withMaterial(newItem(byId('Crown'), [17], null, 4), byId('Crown'), 'zr'),
]
const PLANS = {
  plans: [{ id: 'plan-1', org_id: 'org', patient_id: 'patient-anna', version: 1, previous_id: null, status: 'draft', title: 'Lower left and front', doctor_id: 'doc', language: 'lv',
    prices_valid_until: null, chosen_option_id: null, deposit: null, deposit_invoice_id: null, created_at: '2026-12-11T10:00:00Z', updated_at: '2026-12-11T10:00:00Z' }] as PlanRow[],
  options: [{ ...optA, org_id: 'org', plan_id: 'plan-1' }] as unknown as OptionRow[],
  items: items.map((i, n) => ({ ...i, org_id: 'org', plan_id: 'plan-1', option_id: 'opt-a', sort: n })) as unknown as ItemRow[],
}

vi.mock('@/lib/mouthMap', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/mouthMap')>()
  return { ...real, mapImage: (name: string) => ({ src: `/${name}.png`, srcSet: '' }) }
})
vi.mock('@/stores/useSettings', () => ({
  usePlanSettings: () => PLAN_SETTINGS_DEFAULTS,
  useToothChart: () => 28,
  useWorkTypes: () => ({ types: [{ nimi: 'Kroon', hex: '#111', hind: 300 }] }),
  useSettings: () => ({ settings: { kliinilineRezhiim: true }, setPlanSetting: () => {} }),
}))
vi.mock('../../hooks/useTreatmentPlans', async importOriginal => {
  const real = await importOriginal<typeof import('../../hooks/useTreatmentPlans')>()
  return {
    ...real,
    usePatientPriceList: () => ({ data: { services: LIST, closed: ['2027-03-26', '2027-03-29'] }, isLoading: false, error: null }),
    usePatientPlans: () => ({ data: PLANS, isLoading: false, error: null }),
    useSavePlanDraft: () => ({ mutateAsync: async () => {}, isPending: false }),
    usePresentPlan: () => ({ mutateAsync: async () => ({ snapshot: 's', sha256: '0'.repeat(64), prices_valid_until: '2027-01-10' }), isPending: false }),
    useUpdatePlan: () => ({ mutateAsync: async () => {}, isPending: false }),
    usePlanBoardRows: () => ({ data: undefined, isLoading: false, error: null }),
  }
})
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'doc' }, displayName: 'Kask', clinicId: 'org', clinic: null }) }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis' }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true, moduleOn: () => true }) }))
vi.mock('../../hooks/usePatientTeeth', () => ({ usePatientTeeth: () => ({ data: [] }) }))
vi.mock('../../hooks/usePartners', () => ({ usePartnerOrgs: () => ({ data: [{ org_id: 'org-dentiks', name: 'Dentiks', status: 'active' }] }) }))
vi.mock('../../hooks/useProfileNames', () => ({ useProfileNames: () => ({ data: new Map() }) }))
vi.mock('../../lib/restartGuard', () => ({ useHoldRestart: () => {} }))

const PATIENT = { id: 'patient-anna', nimi: 'Anna Aavik' } as never

describe('the builder (step 4): the board\'s Plan A', async () => {
  const { PlanBuilder } = await import('./PlanBuilder')
  const html = renderToStaticMarkup(<PlanBuilder patient={PATIENT} patientJobs={[]} planId="plan-1" onClose={() => {}} now={new Date('2026-12-11T12:00:00')} />)
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  it('adds up to 3 120 / -156 / 2 964, with the estimate and the footer line', () => {
    expect(text).toContain('3120 €')
    expect(text).toContain('−156 €')
    expect(text).toContain('2964 €')
    expect(text).toContain(t('plan.estimate', { visits: 4, months: 4, date: '' }).trim())
    expect(text).toMatch(/2027/)
    expect(text).toContain(t('plan.footer'))
  })

  it('lists the clinic\'s treatments offered in plans, in its own order, nothing picked', () => {
    const start = html.indexOf('data-plan-rail')
    const rail = html.slice(start, html.indexOf('</section>', start))
    const order = ['Crown', 'e.max crown', 'Implant', 'Bridge', 'Extraction'].map(n => rail.indexOf(`>${n}<`))
    expect(order.every(i => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(rail).not.toContain('Website only')
    expect(rail).not.toContain('aria-pressed="true"')
  })

  // Release 2 (8.2, 8.3): step 2 is reached from the builder.
  // Release 3 (8.4): steps 3 and 4 are reached from the builder.
  it('has "Visits & payment"', () => {
    expect(html).toContain('data-plan-visits-open')
    expect(text).toContain(t('plan.visitsStep'))
  })

  it('has "Show to patient" and "Next · compare options"', () => {
    expect(html).toContain('data-plan-show')
    expect(text).toContain(t('plan.showToPatient'))
    expect(html).toContain('data-plan-compare-open')
    expect(text).toContain(t('plan.compareOptions'))
  })

  it('shows who makes each item (the doctor\'s view only), the shade and the plan on the map', () => {
    expect(text).toContain(`${t('plan.partnerNamed', { name: 'Dentiks' })} · ${t('plan.plusDays', { n: 4 })}`)
    expect(text).toContain(t('plan.inHouse'))
    expect(text).toContain('A2')
    expect(html).toContain('data-plan-mark="extraction"')
    expect(html).toContain('data-plan-mark="implant"')
    expect(html).toContain('stroke-dasharray="16 10"')
  })

  it('a new plan has option A and no item, no material, no recommendation', () => {
    const fresh = renderToStaticMarkup(<PlanBuilder patient={PATIENT} patientJobs={[]} planId={null} onClose={() => {}} />)
    expect(fresh).toContain(t('plan.noItems'))
    expect(fresh).not.toContain('data-plan-item=')
    // The only box ticked is the smile illustration's "show it" (a presentation setting, not a choice of treatment).
    expect(fresh.replace(/<input[^>]*data-smile-show[^>]*>/g, '')).not.toMatch(/type="checkbox"[^>]*checked=""/)
    expect(fresh).toContain('data-plan-smile')
  })
})

describe('the Treatment plans panel (Details & visits)', async () => {
  const { TreatmentPlansPanel } = await import('./TreatmentPlansPanel')
  it('lists each plan with its version, status and option totals', () => {
    const text = renderToStaticMarkup(<TreatmentPlansPanel patient={PATIENT} onOpen={() => {}} onNew={() => {}} />).replace(/<[^>]+>/g, ' ')
    expect(text).toContain('Lower left and front')
    expect(text).toContain(t('plan.version', { n: 1 }))
    expect(text).toContain(t('plan.statusDraft'))
    expect(text).toContain(`${t('plan.optionLabel', { label: 'A' })}: 2964 €`)
  })
})

describe('the map\'s plan layer (step 2)', () => {
  const kase: CaseState = { items: [{ id: 'a', too: 'Kroon', hambad: '16', restoration: 'crown' }], missing: [18] }
  const colors = new Map([['a', '#6d4fd8']])
  const layer = planLayerOf({ ...optA, items }, LIST, 'plan')
  const noop = () => {}
  const props = { kase, colors, selection: [], anchor: null, activeId: null, mirror: false, onTooth: noop, onSweep: noop, onMenu: noop, chart: chartTeeth(28, kase) }

  it('"Today" draws exactly the map without a plan; "Plan on top" adds dashes and crosses; "Only plan" draws the plan as the case', () => {
    const plain = renderToStaticMarkup(<MouthMap {...props} />)
    expect(renderToStaticMarkup(<MouthMap {...props} plan={{ ...layer, view: 'today' }} />)).toBe(plain)
    const onTop = renderToStaticMarkup(<MouthMap {...props} plan={layer} />)
    expect(onTop).toContain('data-plan-mark="extraction"')
    expect(onTop).toContain(t('plan.mapExtraction'))
    expect(onTop).not.toBe(plain)
    const only = renderToStaticMarkup(<MouthMap {...props} plan={{ ...layer, view: 'only' }} />)
    // Today's crown on 16 is not drawn in "Only plan"; the planned crown on 17 is.
    const crown = t('case.r.crown')
    expect(only).toContain(`aria-label="${t('caseChart.tooth', { tooth: 17 })}, ${crown}`)
    expect(only).not.toContain(`aria-label="${t('caseChart.tooth', { tooth: 16 })}, ${crown}`)
  })

  it('mouthMapSvg: one static SVG, no script, the same for the same input, the plan drawn', () => {
    const a = mouthMapSvg(kase, colors, { plan: layer, title: 'Plan A <Anna>' })
    expect(a).toBe(mouthMapSvg(kase, colors, { plan: layer, title: 'Plan A <Anna>' }))
    expect(a.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(a).not.toMatch(/<script|<image|href=|on[a-z]+=/i)
    expect(a).toContain('&lt;Anna&gt;')
    expect(a).toContain('data-plan-mark="extraction"')
    expect(a).toContain('data-plan-mark="implant"')
    expect(a).toContain('stroke-dasharray="16 10"')
    const today = mouthMapSvg(kase, colors, { plan: { ...layer, view: 'today' } })
    expect(today).toBe(mouthMapSvg(kase, colors))
    expect(today).not.toContain('data-plan-mark')
    expect((today.match(/<text /g) ?? []).length).toBe(32)
  })
})

describe('the entry points need the module and the clinical side', () => {
  const can = () => true
  it('module, clinical side and treatment_plans.read open them; write adds the header button', () => {
    expect(planAccess({ moduleOn: () => true, clinical: true, can })).toEqual({ on: true, write: true })
    expect(planAccess({ moduleOn: m => m !== 'treatment_plans', clinical: true, can })).toEqual({ on: false, write: false })
    expect(planAccess({ moduleOn: () => true, clinical: false, can })).toEqual({ on: false, write: false })
    expect(planAccess({ moduleOn: () => true, clinical: true, can: p => p === 'treatment_plans.read' })).toEqual({ on: true, write: false })
  })

  it('the patient card shows the header button, the panel and the builder only through that gate', () => {
    const src = readFileSync(join(__dirname, '..', 'Patients', 'PatientProfile.tsx'), 'utf8')
    expect(src).toContain('onNewPlan={plans.write ? () => setBuilder({ planId: null }) : undefined}')
    expect(src).toMatch(/\{plans\.on && \(\s*<TreatmentPlansPanel/)
    expect(src).toContain('{builder && plans.on && (')
  })
})

describe('the words (14): no plan text says what Wivo must never say', () => {
  const sample = { n: 2, visits: 4, months: 4, date: '2 Apr 2027', doctor: 'Dr. Kask', label: 'A', price: '420 €', unit: 'tooth', name: 'Dentiks', items: 'A: Crown', amount: '500 €', language: 'English', prices: '240', from: 250, to: 400 }
  const plain = (m: unknown): string => (typeof m === 'function' ? (m as (p: unknown) => string)(sample) : String(m))

  it('in English, Estonian and Russian', () => {
    for (const [lang, cat] of [['en', en], ['et', et], ['ru', ru]] as const) {
      const keys = Object.keys(cat).filter(k => k.startsWith('plan.') || k.startsWith('planPrice.') || k.startsWith('audit.plan'))
      expect(keys.length, lang).toBeGreaterThan(100)
      for (const k of keys) expect(forbiddenWords(plain((cat as Record<string, unknown>)[k])), `${lang} ${k}`).toEqual([])
    }
  })

  it('every plan key is in all three; "recommends" always carries the doctor\'s name', () => {
    const keys = Object.keys(en).filter(k => k.startsWith('plan.') || k.startsWith('planPrice.'))
    for (const k of keys) {
      expect((et as Record<string, unknown>)[k], `et ${k}`).toBeTruthy()
      expect((ru as Record<string, unknown>)[k], `ru ${k}`).toBeTruthy()
    }
    for (const cat of [en, et, ru]) expect(String((cat as Record<string, unknown>)['plan.doctorRecommends'])).toContain('{doctor}')
    expect(en['plan.footer']).toBe('The doctor decides the treatment. Wivo only adds up prices and times.')
  })
})
