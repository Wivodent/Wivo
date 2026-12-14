/**
 * Clinic settings — the shared half of Seaded, stored in Postgres.
 *
 * Everything here was per-machine localStorage until 1.7.15. That was fine for
 * a theme and wrong for a price list: two workstations in the same clinic could
 * quote different prices for the same work type, and Phase 4 is about to build
 * invoices on those numbers.
 *
 * Shape note: the DB row is split into one jsonb column per section, and writes
 * send only the sections that actually changed. Sending the whole row on every
 * edit would mean the person editing the calendar hours overwrites the price
 * someone else changed a second earlier with their own stale copy.
 */
import { supabase } from './supabase'
import { THEME_LOOK } from '../stores/useUiPrefs'
import type { WivoSettings, MaterialPricing } from '../stores/useSettings'
import type { PipelineStage } from '../config/pipeline'
import type { WorkType } from '../config/workTypes'

export const CLINIC_COLUMNS = [
  'work_types', 'visit_types', 'public_services', 'materials', 'material_prices', 'material_costs', 'machines',
  'pipeline_stages', 'pricing', 'calendar', 'payroll', 'features', 'email',
] as const

export type ClinicColumn = (typeof CLINIC_COLUMNS)[number]

export interface ClinicSettingsRow {
  clinic_id: string
  work_types: WorkType[]
  visit_types: import('../config/visitTypes').VisitType[]
  /** Patient-facing catalogue for the public website. See sql/047. */
  public_services: import('@shared/portal/publicService').PublicService[]
  materials: string[]
  material_prices: Record<string, MaterialPricing>
  material_costs: Record<string, MaterialPricing>
  machines: string[]
  pipeline_stages: PipelineStage[]
  pricing: {
    designFee: number
    defaultMachine: string
    hambaHind: number
    muudatusHambaHind: number
    kiirtooKordaja: number
    kmMaar: number
    makseTahtaegPaevades: number
    /** Invoices (sql/148): next_invoice_number reads arvePrefiks. Absent before it. */
    arvePrefiks?: string
    arveKeel?: '' | 'et' | 'lv' | 'en'
    kmVaba?: boolean
    kmVabaViide?: string
    /** Automatic invoicing (sql/151). Absent before it: off. */
    autoArve?: import('@shared/billing/autoInvoice').AutoInvoicePolicy
    fixedCostsPerJob: import('../stores/useSettings').FixedCost[]
    lisateenused: import('../stores/useSettings').ExtraService[]
    yldkulud: import('../stores/useSettings').Overhead[]
    toopaevadNadalas: number
    kapslimasinad: string[]
    /** The option library (shared/pricing/workOptions). Absent on rows before 2.2.0. */
    tooValikud?: import('@shared/pricing/workOptions').WorkOption[]
    /** The case catalog (shared/case/catalog, docs/ADD-JOB-PLAN.md). Absent until a clinic saves one: the defaults. */
    caseCatalog?: Partial<import('@shared/case/catalog').CaseCatalog>
    /** Settings → Case setup → Tooth chart: 28 (no wisdom teeth) or 32. Absent: 28. */
    toothChart?: 28 | 32
    /** Treatment plans (docs/PLAN-TREATMENT-PLAN.md 5.6). Each absent: its default (shared/plan). */
    planDeposit?: number
    planValidDays?: number
    planDiscountPct?: number
    planDiscountMaxPct?: number
    planPayAllDiscountPct?: number
    planInstalments?: number | null
    planScanTogether?: boolean
    planMaxVisitMin?: number
    planVisitTypes?: Partial<Record<import('@shared/plan').PlanStepKind, string>>
    planPatientLangs?: import('@shared/plan').PlanLang[]
    planAcceptCode?: boolean
    planIdlePinMin?: number
    planLabBufferDays?: number
  }
  payroll: {
    tooandjaMaksudProtsent: number
    tulumaksProtsent: number
    maksuvabaTuluKuus: number
    tootajaTootuskindlustusProtsent: number
    kogumispensionProtsent: number
  }
  /**
   * Outgoing mail: where from, and WHAT IS ALLOWED. See sql/051.
   *
   * No password, ever. This row is readable by every clinic member, and the
   * credential is for the clinic's main mailbox — it lives in
   * `supabase secrets` and nowhere else. `connected` is a person's note that
   * they set those secrets, not proof of anything.
   */
  email: {
    connected: boolean
    host: string
    port: number
    saatjaAadress: string
    saatjaNimi: string
    /** Master switch. Off = nothing is ever sent. */
    saatmineLubatud: boolean
    lubaArved: boolean
    paevaLimiit: number
    /** Redirects every message here instead of the real recipient. */
    testAadress: string | null
    /** The clinic's own wording around the invoice. See shared/billing/mailTemplate. */
    pealkiri: string
    sissejuhatus: string
    lopp: string
    /** Stamped by the sender on every run. See MailSettings. */
    viimane_kaivitus?: string | null
  }
  // Which halves of the product this lab uses. See sql/037.
  features: {
    /** Patient record + visit booking. Off = WivoLab, the laboratory product. */
    clinical: boolean
    /** Absent on rows written before 1.33 — read as true, they are all labs. */
    laboratory?: boolean
    /** Fill the client reference automatically (sql/140). Absent: on. */
    auto_reference?: boolean
    /** The licence has `ratings` (sql/144), written by the owner's Wivo; the database reads it (ratings_on). */
    ratings?: boolean
    /** Days after Sent before "Did your order arrive?" (sql/145); the database reads it (received_reminder_days). Absent: 3. */
    received_reminder_days?: number
    /** The clinic's default theme (H): for those who never chose one. Absent: Wivo. */
    default_theme?: string
    /** The look the default was chosen in (stores/useUiPrefs THEME_LOOK); without it the default is not used. */
    default_theme_look?: number
  }
  calendar: {
    ajajoonAlgus: number
    ajajoonLopp: number
    nadalAlgus: number
    nadalLopp: number
    ajaSamm: number
    visiidiKestus: number
    /** The lab's working hours (sql/185 reads them); absent or null: calendar hours. */
    labHours?: import('@shared/schedule/labHours').LabHours | null
    /** "Usually takes" per step, working hours (sql/186 reads them). */
    stepHours?: Record<string, number>
  }
  updated_at?: string
}

export type ClinicPatch = Partial<Omit<ClinicSettingsRow, 'clinic_id'>>

/** The clinic-owned slice of the local settings object, as DB columns. */
export function toRow(s: WivoSettings, stages: PipelineStage[]): Omit<ClinicSettingsRow, 'clinic_id'> {
  return {
    work_types: s.tooTuubid,
    visit_types: s.visiidiTyybid,
    public_services: s.avalikudTeenused,
    materials: s.materjalid,
    material_prices: s.materialPrices,
    material_costs: s.materialCosts,
    machines: s.masinad,
    pipeline_stages: stages,
    pricing: {
      designFee: s.designFee,
      defaultMachine: s.defaultMachine,
      hambaHind: s.hambaHind,
      muudatusHambaHind: s.muudatusHambaHind,
      kiirtooKordaja: s.kiirtooKordaja,
      kmMaar: s.kmMaar,
      makseTahtaegPaevades: s.makseTahtaegPaevades,
      arvePrefiks: s.arvePrefiks,
      arveKeel: s.arveKeel,
      kmVaba: s.kmVaba,
      kmVabaViide: s.kmVabaViide,
      autoArve: s.autoArve,
      // Both were added to WivoSettings and to COLUMN_OF, but never here, so a
      // setter declared `['pricing']`, pushed the pricing column, and wrote it
      // WITHOUT these two fields — the write path silently dropped them while
      // the read path (applyClinicRow spreads row.pricing wholesale) would have
      // taken them fine. Per-job overheads and the extra-service price list
      // therefore never left the machine that typed them.
      fixedCostsPerJob: s.fixedCostsPerJob,
      lisateenused: s.lisateenused,
      yldkulud: s.yldkulud,
      toopaevadNadalas: s.toopaevadNadalas,
      // In `pricing` rather than `machines`: it changes how material cost is
      // worked out, and `machines` is a plain string[] that other code reads
      // as "the buttons on the job form".
      kapslimasinad: s.kapslimasinad,
      tooValikud: s.tooValikud,
      // Undefined until the clinic edits it: drops out of the JSON, so the
      // defaults stay the defaults rather than being frozen on first save.
      caseCatalog: s.caseCatalog,
      toothChart: s.toothChart,
      // Treatment plans (5.6): undefined drops out of the JSON, so a default stays a default.
      planDeposit: s.planDeposit,
      planValidDays: s.planValidDays,
      planDiscountPct: s.planDiscountPct,
      planDiscountMaxPct: s.planDiscountMaxPct,
      planPayAllDiscountPct: s.planPayAllDiscountPct,
      planInstalments: s.planInstalments,
      planScanTogether: s.planScanTogether,
      planMaxVisitMin: s.planMaxVisitMin,
      planVisitTypes: s.planVisitTypes,
      planPatientLangs: s.planPatientLangs,
      planAcceptCode: s.planAcceptCode,
      planIdlePinMin: s.planIdlePinMin,
      planLabBufferDays: s.planLabBufferDays,
    },
    payroll: {
      tooandjaMaksudProtsent: s.tooandjaMaksudProtsent,
      tulumaksProtsent: s.tulumaksProtsent,
      maksuvabaTuluKuus: s.maksuvabaTuluKuus,
      tootajaTootuskindlustusProtsent: s.tootajaTootuskindlustusProtsent,
      kogumispensionProtsent: s.kogumispensionProtsent,
    },
    features: {
      clinical: s.kliinilineRezhiim,
      laboratory: s.laboriRezhiim,
      auto_reference: s.automaatneViide,
      ratings: s.hinnangud,
      received_reminder_days: s.vastuvotuPaevad,
      default_theme: s.kliinikuTeema,
      default_theme_look: THEME_LOOK,
    },
    // Spread, so a field added to the settings shape is carried here without
    // this mapper having to be remembered — the omission that silently dropped
    // `fixedCostsPerJob` and `lisateenused` on every write.
    email: { ...s.epost },
    calendar: {
      ajajoonAlgus: s.ajajoonAlgus,
      ajajoonLopp: s.ajajoonLopp,
      nadalAlgus: s.nadalAlgus,
      nadalLopp: s.nadalLopp,
      ajaSamm: s.ajaSamm,
      visiidiKestus: s.visiidiKestus,
      // Undefined drops out of the JSON: the database keeps what it has (sql/185's
      // trigger); null is sent as "not set".
      labHours: s.labHours,
      stepHours: s.stepHours,
    },
  }
}

/** Which DB column each local settings field belongs to. */
export const COLUMN_OF: Record<string, ClinicColumn> = {
  tooTuubid: 'work_types',
  materjalid: 'materials',
  materialPrices: 'material_prices',
  materialCosts: 'material_costs',
  masinad: 'machines',
  designFee: 'pricing',
  defaultMachine: 'pricing',
  hambaHind: 'pricing',
  muudatusHambaHind: 'pricing',
  kiirtooKordaja: 'pricing',
  kmMaar: 'pricing',
  makseTahtaegPaevades: 'pricing',
  arvePrefiks: 'pricing',
  arveKeel: 'pricing',
  kmVaba: 'pricing',
  kmVabaViide: 'pricing',
  autoArve: 'pricing',
  tooandjaMaksudProtsent: 'payroll',
  tulumaksProtsent: 'payroll',
  maksuvabaTuluKuus: 'payroll',
  tootajaTootuskindlustusProtsent: 'payroll',
  kogumispensionProtsent: 'payroll',
  visiidiTyybid: 'visit_types',
  avalikudTeenused: 'public_services',
  kliinilineRezhiim: 'features',
  laboriRezhiim: 'features',
  automaatneViide: 'features',
  hinnangud: 'features',
  vastuvotuPaevad: 'features',
  kliinikuTeema: 'features',
  epost: 'email',
  fixedCostsPerJob: 'pricing',
  lisateenused: 'pricing',
  yldkulud: 'pricing',
  toopaevadNadalas: 'pricing',
  kapslimasinad: 'pricing',
  tooValikud: 'pricing',
  caseCatalog: 'pricing',
  planDeposit: 'pricing',
  planValidDays: 'pricing',
  planDiscountPct: 'pricing',
  planDiscountMaxPct: 'pricing',
  planPayAllDiscountPct: 'pricing',
  planInstalments: 'pricing',
  planScanTogether: 'pricing',
  planMaxVisitMin: 'pricing',
  planVisitTypes: 'pricing',
  planPatientLangs: 'pricing',
  planAcceptCode: 'pricing',
  planIdlePinMin: 'pricing',
  planLabBufferDays: 'pricing',
  toothChart: 'pricing',
  ajajoonAlgus: 'calendar',
  ajajoonLopp: 'calendar',
  nadalAlgus: 'calendar',
  nadalLopp: 'calendar',
  ajaSamm: 'calendar',
  visiidiKestus: 'calendar',
  labHours: 'calendar',
  stepHours: 'calendar',
}

/**
 * The columns every member may read (sql/102). The rest — e-mail, public
 * services, booking, chat, material costs — come from clinic_settings_private(),
 * which answers each one only to those allowed it.
 */
export const SHARED_COLUMNS = [
  'clinic_id', 'work_types', 'visit_types', 'materials', 'material_prices', 'machines',
  'pipeline_stages', 'pricing', 'calendar', 'payroll', 'features', 'updated_at',
] as const

/** The private settings this person may read; `{}` when none. A database before sql/102 answers null. */
export async function fetchPrivateSettings(): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase.rpc('clinic_settings_private')
  if (error) return isMissingFunction(error) ? null : {}
  return data && typeof data === 'object' ? data as Record<string, unknown> : {}
}

const isMissingFunction = (e: { code?: string }): boolean => e.code === 'PGRST202' || e.code === '42883'

/**
 * The shared row and what this person may read of the rest. Material costs not
 * readable are blanked rather than left out: the local copy is per machine, and
 * a technician signing in where the owner was must not inherit the owner's.
 */
export function mergeSettings(shared: Record<string, unknown>, priv: Record<string, unknown>): ClinicSettingsRow {
  return { ...shared, ...priv, material_costs: (priv.material_costs ?? {}) } as unknown as ClinicSettingsRow
}

export async function fetchClinicSettings(clinicId: string): Promise<ClinicSettingsRow | null> {
  const priv = await fetchPrivateSettings()
  if (priv === null) {
    // A database before sql/102: everything is one readable row.
    const { data, error } = await supabase.from('clinic_settings').select('*').eq('clinic_id', clinicId).maybeSingle()
    if (error) throw error
    return (data as ClinicSettingsRow) ?? null
  }
  const { data, error } = await supabase
    .from('clinic_settings')
    .select(SHARED_COLUMNS.join(', '))
    .eq('clinic_id', clinicId)
    .maybeSingle()
  if (error) throw error
  return data ? mergeSettings(data as unknown as Record<string, unknown>, priv) : null
}

/**
 * Seed the clinic's row from whatever this machine already had configured.
 * Deliberately an insert that tolerates a race: if another workstation got
 * there first, theirs wins and we read it back rather than overwriting a
 * colleague's configuration with ours.
 */
/** The clinic's default language (clinics.default_language), or null when it cannot be read. */
export async function fetchClinicLanguage(clinicId: string): Promise<'en' | 'et' | 'ru' | null> {
  try {
    const { data, error } = await supabase.from('clinics').select('default_language').eq('id', clinicId).maybeSingle()
    if (error) return null
    const lang = (data as { default_language?: unknown } | null)?.default_language
    return lang === 'en' || lang === 'et' || lang === 'ru' ? lang : null
  } catch {
    return null
  }
}

export async function seedClinicSettings(
  clinicId: string,
  row: Omit<ClinicSettingsRow, 'clinic_id'>
): Promise<ClinicSettingsRow | null> {
  const { error } = await supabase
    .from('clinic_settings')
    .insert({ clinic_id: clinicId, ...row })
  if (error) {
    // 23505 = unique violation: someone else seeded it between our read and write
    if (error.code !== '23505') throw error
  }
  return fetchClinicSettings(clinicId)
}

/**
 * Write these columns only where the row's updated_at is still `expected`
 * (2.2.3): the new updated_at, or null when somebody else saved first (or the
 * row cannot be written by this person). The trigger stamps updated_at.
 */
export async function writeClinicSettingsIf(clinicId: string, patch: ClinicPatch, expected: string | null): Promise<string | null> {
  if (Object.keys(patch).length === 0) return expected
  const q = supabase.from('clinic_settings').update(patch).eq('clinic_id', clinicId)
  const { data, error } = await (expected == null ? q.is('updated_at', null) : q.eq('updated_at', expected)).select('updated_at')
  if (error) throw error
  const row = (data as { updated_at?: string | null }[] | null)?.[0]
  return row ? (row.updated_at ?? new Date().toISOString()) : null
}

/**
 * A change on another machine is read again rather than taken from the event:
 * what this person may read is decided by the database (sql/102), not by
 * whatever the event carries.
 */
export function subscribeClinicSettings(
  clinicId: string,
  onChange: (row: ClinicSettingsRow) => void
): () => void {
  const channel = supabase
    .channel(`clinic_settings:${clinicId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'clinic_settings', filter: `clinic_id=eq.${clinicId}` },
      () => {
        void fetchClinicSettings(clinicId).then(row => { if (row) onChange(row) }, () => {})
      }
    )
    .subscribe()
  return () => { supabase.removeChannel(channel) }
}
