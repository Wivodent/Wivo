import { useCallback, useSyncExternalStore } from 'react'
import { MATERIAL_OPTIONS, MACHINE_OPTIONS } from '../types/job'
import {
  DEFAULT_WORK_TYPES, UNKNOWN_WORK_TYPE, resolveWorkType, seedMissingTypes, seededTypeOf,
  workTypeHexIn, workTypeLabelIn, workTypesPresentIn, type WorkType, type PriceMode
} from '../config/workTypes'
import { DEFAULT_VISIT_TYPES, visitTypeHexIn, type VisitType } from '../config/visitTypes'
import { customThemeCss, normaliseCustomTheme, type CustomTheme } from '../lib/customTheme'
import { THEME_TOKENS } from '../lib/themeTokens'
import { PLAN_SETTING_KEYS, planSettingsOf, type PlanSettingKey, type PlanSettings } from '@shared/plan'
import { emptyPublicService, slugify, type PublicService } from '@shared/portal/publicService'
import {
  CLINIC_COLUMNS, COLUMN_OF, toRow as toClinicRow,
  type ClinicColumn, type ClinicPatch, type ClinicSettingsRow
} from '../lib/clinicSettings'

// The price rules moved to shared/ so the web order form can quote a job
// without importing React — see shared/README.md. Re-exported from here so the
// existing import sites keep working; new code should import @shared directly.
export {
  countSmallTeeth, countLargeTeeth, toothCount
} from '@shared/pricing/teeth'
export {
  workTypePriceFor, calcProduction,
  type MaterialPricing, type FixedCost, type ExtraService, type Overhead,
  type PriceBook, type WorkTypePriceResult
} from '@shared/pricing/priceBook'
import { workTypeImageFile } from '../lib/workTypeImages'
import { workTypePriceFor } from '@shared/pricing/priceBook'
import { normaliseGroups, normaliseOptionPrices, normaliseOptions, type WorkOption } from '@shared/pricing/workOptions'
import { storedPictureChoice, storedTeethKind } from '@shared/pricing/workTypes'
import type { MailPolicy } from '@shared/billing/sendGuard'
import { DEFAULT_MAIL_TEMPLATE, type MailTemplate } from '@shared/billing/mailTemplate'
import { AUTO_INVOICE_OFF, normaliseAutoInvoice, type AutoInvoicePolicy } from '@shared/billing/autoInvoice'
import type { MaterialPricing, FixedCost, ExtraService, Overhead, PriceBook } from '@shared/pricing/priceBook'
import { setThemePref, THEME_LOOK } from './useUiPrefs'
import { normaliseCatalog, materialLabel, type CaseCatalog } from '@shared/case/catalog'
import { clinicLists, editorLists, forStorage, addToList, MACHINE_OPS, type ListKind } from '@shared/case/caseLists'
import { isToothChartMode } from '@shared/case/teeth'
import { normaliseLabHours, normaliseStepHours, type LabHours } from '@shared/schedule/labHours'
import { t } from '@shared/i18n' // not @/lib/i18n: that touches `document` on load, and node tests import this

// Bump key when structure changes so old storage is discarded cleanly
const STORAGE_KEY = 'wivo_settings_v2'

// Up here with STORAGE_KEY, not beside `applyTheme` where it is used.
// `applyTheme` is called at module scope to get the theme right before the
// first paint; function declarations hoist and `const` does not, so declaring
// this next to the function puts it in the temporal dead zone at that call.
const CUSTOM_STYLE_ID = 'wivo-oma-teema'

// Up here for the same reason as CUSTOM_STYLE_ID (no temporal dead zone).
/**
 * Whether the signed-in person chose a theme (H): 'unknown' until their
 * profile is read; 'none' while they never chose, so the clinic's default
 * applies, and follows it when the owner changes it.
 */
let personalTheme: 'unknown' | 'none' | 'set' = 'unknown'

/**
 * 'wivo' is the 2026 look's own colours (Kevin, 2026-12-14). 'contrast' is
 * Navy (its key since 2.3.2, stored on profiles, so it stays).
 */
export type ThemeKey = 'wivo' | 'glass' | 'hele' | 'contrast' | 'foam' | 'lagoon' | 'navy-cloud' | 'cloudy-navy' | 'oma'

/** Every theme this build can draw. */
export const THEME_KEYS: readonly ThemeKey[] = ['wivo', 'glass', 'hele', 'contrast', 'foam', 'lagoon', 'navy-cloud', 'cloudy-navy', 'oma']
export const isThemeKey = (v: unknown): v is ThemeKey => (THEME_KEYS as readonly unknown[]).includes(v)

/**
 * The themes Settings → Language & look offers first, in this order: Wivo
 * Glass (the default for 2.6.0, Kevin 2026-12-15: Wivo on a soft blue
 * background with frosted surfaces), then the calmer Wivo, then Navy (key
 * 'contrast'), Foam, Lagoon and Light as colours on the same design. The
 * older ones stay under "More themes".
 */
export const MAIN_THEMES: readonly ThemeKey[] = ['glass', 'wivo', 'contrast', 'foam', 'lagoon', 'hele']

/**
 * Everyone's theme until they choose another: Wivo Glass (Kevin 2026-12-15;
 * the 2026 look's Wivo before it), before sign-in, for a person who never
 * chose, and in a clinic with no default. Everyone was moved to it once
 * (THEME_LOOK): the same one-time reset, its target changed before 2.6.0
 * reached anyone.
 */
export const DEFAULT_THEME: ThemeKey = 'glass'

/**
 * The phone app stays as it was (Kevin 2026-12-15): its default is Wivo. A
 * theme the person chose follows them to the phone either way.
 */
export const PHONE_DEFAULT_THEME: ThemeKey = 'wivo'

/** The phone app (mobile/main.tsx marks <html class="mobile"> before this module loads). */
const onPhone = (): boolean =>
  typeof document !== 'undefined' && !!document.documentElement?.classList?.contains('mobile')

/** The default here: Wivo Glass on the desktop, Wivo on the phone. */
export const defaultTheme = (): ThemeKey => (onPhone() ? PHONE_DEFAULT_THEME : DEFAULT_THEME)

export interface ThemeOption {
  key: ThemeKey
  label: string
  hint: string
  // Swatches for the settings preview — mirrors --app-bg / --c-bg-card in
  // styles/index.css. Kept in sync by hand; they are decoration, not the source.
  preview: { bg: string; card: string }
}

export const THEMES: ThemeOption[] = [
  {
    key: 'glass',
    label: 'Wivo Glass',
    hint: t('useSettings.glassHint'),
    // The navy sidebar beside the blue wave, a frosted card on it.
    preview: { bg: 'linear-gradient(90deg,#1E2452 0 22%,transparent 22%),linear-gradient(160deg,#f3f8fc 0%,#d9edf8 45%,#7cc3e2 100%)', card: 'rgba(255,255,255,0.7)' }
  },
  {
    key: 'wivo',
    label: 'Wivo',
    hint: t('useSettings.wivoHint'),
    // The navy sidebar beside the warm page.
    preview: { bg: 'linear-gradient(90deg,#1E2452 0 22%,#F5F3EE 22% 100%)', card: '#FFFFFF' }
  },
  {
    key: 'hele',
    label: t('useSettings.light'),
    hint: t('useSettings.defaultWhite'),
    preview: { bg: '#F7F9FA', card: '#FFFFFF' }
  },
  {
    key: 'contrast',
    label: 'Navy',
    hint: t('useSettings.contrastHint'),
    preview: { bg: THEME_TOKENS.contrast.bg, card: '#FFFFFF' }
  },
  {
    key: 'foam',
    label: 'Foam',
    hint: t('useSettings.foamHint'),
    preview: { bg: THEME_TOKENS.foam.bg, card: '#FFFFFF' }
  },
  {
    key: 'lagoon',
    label: 'Lagoon',
    hint: t('useSettings.lagoonHint'),
    preview: { bg: THEME_TOKENS.lagoon.bg, card: '#FFFFFF' }
  },
  {
    key: 'navy-cloud',
    label: 'Navy Cloud',
    hint: t('useSettings.n16284B0F1D3ALightCards'),
    preview: {
      bg: 'linear-gradient(135deg,#16284B 0%,#142443 45%,#0F1D3A 100%)',
      card: '#F8FBFD'
    }
  },
  {
    key: 'cloudy-navy',
    label: 'Cloudy Navy',
    hint: t('useSettings.lightBackgroundDarkCards'),
    preview: {
      bg: 'linear-gradient(135deg,#f4f8fc 0%,#e6edf6 45%,#cfdae9 78%,#b9c8dc 100%)',
      card: '#16233F'
    }
  },
  {
    key: 'oma',
    label: t('useSettings.custom'),
    hint: t('useSettings.yourColours'),
    // No fixed swatch: this one's preview is whatever the person has made, so
    // the settings page reads it off the saved theme instead. A hardcoded pair
    // here would show somebody else's colours on their own theme.
    preview: { bg: 'repeating-linear-gradient(45deg,#d4d4d8 0 6px,#f4f4f5 6px 12px)', card: '#ffffff' }
  },
]

// ─── Text size ────────────────────────────────────────────────────────────────
// Applied as Electron frame zoom, not a font-size — see applyTextScale().
export interface TextSizeOption {
  key: string
  label: string
  hint: string
  value: number
}

export const TEXT_SIZES: TextSizeOption[] = [
  { key: 'vaike',    label: t('useSettings.small'), hint: '90%',  value: 0.9 },
  { key: 'tavaline', label: t('useSettings.normal'), hint: '100%', value: 1 },
  { key: 'suur',     label: t('useSettings.large'), hint: '110%', value: 1.1 },
  { key: 'suurem',   label: t('useSettings.larger'), hint: '125%', value: 1.25 },
  { key: 'suurim',   label: t('useSettings.extraLarge'), hint: '140%', value: 1.4 },
]

export const TEXT_SCALE_MIN = 0.8
export const TEXT_SCALE_MAX = 1.6

/**
 * Outgoing mail settings, as they sync to `clinic_settings.email`.
 *
 * `extends MailPolicy` on purpose: the permission half IS the shape the sender
 * obeys (`shared/billing/sendGuard`), so the switch on the screen and the check
 * in the sender can never be two different ideas of "allowed". The rest is
 * transport detail — and never the password, see sql/051.
 */
export interface MailSettings extends MailPolicy, MailTemplate {
  /** The person's note that the SMTP secrets are set. Not proof; nothing here
   *  can see them. */
  connected: boolean
  host: string
  port: number
  saatjaNimi: string
  /**
   * When the scheduled sender last RAN — stamped by the edge function itself,
   * whether or not it had anything to send.
   *
   * The one fact that tells a clinic the automation is alive. `pg_cron` cannot:
   * `net.http_post` is async, so cron reports "succeeded" even when the
   * function answered 401 and nothing moved. A stale timestamp here is the
   * only visible symptom of that.
   */
  viimane_kaivitus?: string | null
}

export interface WivoSettings {
  materialPrices: Record<string, MaterialPricing>
  // What the material COSTS the lab, as opposed to what it sells for. Empty
  // means unknown — the finance view counts what it could not cost rather than
  // assuming zero and reporting a margin that is too good.
  materialCosts: Record<string, MaterialPricing>
  designFee: number       // € per job when design is included
  defaultMachine: string
  kasutajaNimi: string    // Sinu nimi — stamped as the author on patient notes
  teema: ThemeKey         // Teema — see THEMES / styles/index.css
  /**
   * The look `teema` was chosen in (THEME_LOOK). A theme saved on this
   * computer before the 2026 look has none, and is reset to the default (defaultTheme)
   * once, when it is read (Kevin, 2026-12-14).
   */
  teemaLook?: number
  /** The clinic's default theme (H), for those who never chose one; set by the owner (clinic_settings.features). Absent: Wivo Glass (Wivo on the phone). */
  kliinikuTeema?: ThemeKey
  /**
   * The user's own colours, when `teema` is 'oma'. Absent until they make
   * one, and KEPT when they switch back to a built-in theme — switching away
   * to compare is the normal way to judge a colour, and discarding the work
   * for it would be unforgivable.
   */
  omaTeema?: CustomTheme
  ribaLaiendatud: boolean // Külgriba laiendatud (sildid ikoonide kõrval) või kompaktne
  tekstiSuurus: number    // Teksti/kuva suurus, 1 = 100%
  paneeliSuund: 'side' | 'bottom' | 'fullscreen'  // Kuidas töö/visiidi paneel avaneb
  // ─── Kohandatavad valikud ──────────────────────────────────────────────────
  // These were hardcoded constants, which meant a lab with a third printer or a
  // material outside the SprintRay range had to type it free-hand every time.
  masinad: string[]       // Masinad — printer buttons on the job form
  // Which of those print from CAPSULES. Drives one thing: whether the job form
  // asks how many were used, and insists on an answer at "Valmis". Empty by
  // default — a lab with no capsule printers is never asked and never blocked.
  kapslimasinad: string[]
  /**
   * The option library (shared/pricing/workOptions): every option defined
   * once, with its extra price and cost; work types offer them through their
   * groups. In `pricing`, with the other prices.
   */
  tooValikud: WorkOption[]
  /**
   * The case catalog as saved (Settings → Case setup): materials, implant
   * systems, Ti bases, scan bodies, the restoration → work type mapping. Read
   * through `useCaseCatalog()`, which fills unsaved sections with the
   * defaults. Undefined: never edited. In `pricing` (no new column).
   */
  caseCatalog?: Partial<CaseCatalog>
  /** Settings → Case setup → Tooth chart: 28 teeth (no wisdom teeth) or 32. Undefined: 28. In `pricing`. */
  toothChart?: 28 | 32
  /**
   * Treatment plans (docs/PLAN-TREATMENT-PLAN.md 5.6): money and calendar
   * arithmetic, in `pricing`. Undefined: the default (shared/plan
   * PLAN_SETTINGS_DEFAULTS), read through usePlanSettings().
   */
  planDeposit?: number
  planValidDays?: number
  planDiscountPct?: number
  planDiscountMaxPct?: number
  planPayAllDiscountPct?: number
  planInstalments?: number | null
  planScanTogether?: boolean
  planMaxVisitMin?: number
  /** A booked plan visit's visit type, by its main kind (sql/178 reads it). */
  planVisitTypes?: Partial<Record<import('@shared/plan').PlanStepKind, string>>
  /** The languages the clinic's patients read (Q44, change 3). In `pricing`. */
  planPatientLangs?: import('@shared/plan').PlanLang[]
  planAcceptCode?: boolean
  planIdlePinMin?: number
  planLabBufferDays?: number
  materjalid: string[]    // Materjalid — material buttons + the price table rows
  // Töö tüübid — suggestions on the job form's Töö field AND the colour key for
  // every calendar fill, dashboard swatch and legend row.
  /**
   * Outgoing mail: where from, and what the system is ALLOWED to send.
   *
   * No password. The credential is for the clinic's MAIN mailbox and this
   * object syncs to a row every clinic member can read — it lives in
   * `supabase secrets`, reachable only by the edge function while it runs.
   * `connected` is a person's note that they set those secrets.
   */
  epost: MailSettings
  tooTuubid: WorkType[]
  // Visiidi põhjused ja nende värvid. Sama kuju mis tooTuubid, sama redaktor.
  visiidiTyybid: VisitType[]
  /**
   * Patsiendile nähtav teenusekataloog avaliku veebilehe jaoks.
   *
   * Teadlikult EI ole see `tooTuubid` laiendus: seal on järjekord sobitamise
   * järjekord ja seal on `kulud`. Vt sql/047 ja shared/portal/publicService.ts.
   */
  avalikudTeenused: PublicService[]
  // Internal bookkeeping, not a user setting: marks that the 1.7.13 colour
  // repair has already run, so it cannot re-run and overwrite a deliberate pick.
  tooVarvidParandatud: boolean
  /**
   * Set when somebody DELETES "Implantaadisild", and the only thing that stops
   * it being seeded back.
   *
   * It is phrased as "removed" rather than "added" on purpose. The first
   * version was an added-flag set while reading localStorage, and the clinic
   * row — which arrives later and replaces `tooTuubid` wholesale — then wiped
   * the seeded type while the flag said the job was done. The type never
   * appeared. A removed-flag makes the seed idempotent: run it on every list
   * that arrives, from wherever, and let one explicit deletion end it.
   */
  /**
   * Seeded work types the lab has DELETED, by name.
   *
   * A list, not a flag per type: every future addition is then one line in
   * SEEDED_TYPES and nothing here. Phrased as "removed" rather than "added"
   * because the clinic row replaces `tooTuubid` wholesale and arrives AFTER
   * the local read — an added-flag was set while reading localStorage, the
   * sync then wiped the seeded type, and the flag said the job was done.
   */
  eemaldatudTuubid: string[]
  // ─── Kalender ──────────────────────────────────────────────────────────────
  // Every one of these replaced a constant hardcoded in a component, which meant
  // the app assumed one particular lab's working day and pricing.
  ajajoonAlgus: number    // Horisontaalse ajajoone algustund (Ülevaade, Kombineeritud)
  ajajoonLopp: number     // …ja lõputund
  nadalAlgus: number      // Nädalavaate ruudustiku algustund
  nadalLopp: number       // …ja lõputund
  ajaSamm: number         // Lohistamise samm minutites
  visiidiKestus: number   // Uue visiidi vaikimisi kestus minutites
  /**
   * The lab's working hours (Settings -> Calendar & mode; docs/PLAN-STATS.md): step
   * durations and the ready-date estimate count only these (sql/185). null or
   * absent: calendar hours. In `calendar`, as `labHours`.
   */
  labHours?: LabHours | null
  /** "Usually takes", working hours per step key: the estimate's fallback (sql/186). In `calendar`, as `stepHours`. */
  stepHours?: Record<string, number>
  // ─── Hinnastamine ──────────────────────────────────────────────────────────
  // Per-job prices live on the work type itself (`tooTuubid[].hind`), not in a
  // map beside it — see the WorkType comment in config/workTypes.ts.
  hambaHind: number       // Vaikimisi €/hammas, kui materjalil hinda pole
  muudatusHambaHind: number // €/hammas muudatuse puhul
  kiirtooKordaja: number  // Kiirtöö hinnakordaja
  mudeliHind: number      // Mudeli hind € (automaatselt lisatakse kui mudel=true)
  // ─── Arved ─────────────────────────────────────────────────────────────────
  // Default only. Each invoice stores the rate it was issued with, so changing
  // this never restates a document that has already gone out.
  kmMaar: number          // Käibemaksumäär %
  /** Invoices (sql/148): the number's prefix ("DEN-": no spaces), the document's language ('' = the country's), VAT exempt and why. */
  arvePrefiks: string
  arveKeel: '' | 'et' | 'lv' | 'en'
  kmVaba: boolean
  kmVabaViide: string
  makseTahtaegPaevades: number  // Maksetähtaeg päevades
  /** Automatic invoicing (sql/151): off by default; a client's card can override it. */
  autoArve: AutoInvoicePolicy
  // ─── Palgamaksud ───────────────────────────────────────────────────────────
  // Kõik määrad on vaikimisi 0 — vale maksumäär, mille rakendus ise välja
  // mõtles, on halvem kui ilmselgelt puuduv. Eesti 2026: 33.8 / 22 / 700 /
  // 1.6 / 2. Määrad muutuvad igal aastal, seepärast on need seaded, mitte
  // konstandid, ja seepärast küsib rakendus need üle, mitte ei paku ette.
  //
  // Tööandja maksude määr brutopalgalt, % (sotsiaalmaks + tööandja
  // töötuskindlustusmakse).
  tooandjaMaksudProtsent: number
  // Alljärgnevad puudutavad TÖÖTAJA poolt kinnipeetavat. Neid on vaja ainult
  // siis, kui mõne inimese tasu on sisestatud NETOsummana — siis tuleb bruto
  // (ja seega tööandja kulu) nendest tagurpidi välja arvutada.
  tulumaksProtsent: number
  maksuvabaTuluKuus: number
  tootajaTootuskindlustusProtsent: number
  // Vaikimisi II samba määr. Iga inimese juures saab selle üle kirjutada —
  // 2/4/6% on töötaja enda valik ja mõjutab seda, kui suur bruto on vaja sama
  // netosumma väljamaksmiseks.
  kogumispensionProtsent: number
  // ─── Kliiniline režiim ─────────────────────────────────────────────────────
  // Patsiendikaart (ravikaart, allergiad, hambakaardi seisund) ja visiitide
  // broneerimine. Vaikimisi VÄLJAS: WivoLab on laboritoode ja terviseandmed on
  // GDPR Art. 9 vastutus, mida laboril pole vaja kanda. Sisselülitamine toob
  // kõik tagasi — andmeid ei kustutata kunagi, ainult peidetakse.
  kliinilineRezhiim: boolean
  // The other half. Together these two name the product:
  //   lab only            → WivoLab      (a laboratory)
  //   clinical only       → WivoDental   (a practice)
  //   both                → WivoX        (a practice with its own lab)
  // Defaults to true and every pre-1.33 row is read as true, so an existing
  // install keeps every view it had. Never both false — the settings picker
  // only offers the three combinations above.
  laboriRezhiim: boolean
  /** Fill a job's client reference in automatically (TF-DE-261127-001, sql/140). The owner can switch it off. */
  automaatneViide: boolean
  /** The licence has `ratings` (sql/144): written by the owner's Wivo from the licence, read by the database. */
  hinnangud: boolean
  /** Days after Sent before "Did your order arrive?" (sql/145), 1–60. Read by the database's reminder. */
  vastuvotuPaevad: number
  // ─── Fikseeritud kulud iga töö kohta ───────────────────────────────────────
  // Applied automatically to every job's cost calculation. Covers things like
  // gloves, face shields, disinfection supplies — small per-patient costs that
  // are real but not worth tracking individually.
  fixedCostsPerJob: FixedCost[]
  // ─── Lisateenused ──────────────────────────────────────────────────────────
  // Extra services that can be added to individual jobs (e.g. Ülesehitus,
  // Ajutine kroon, Wax-up). Defined here as a price list, selected per job.
  lisateenused: ExtraService[]
  // ─── Üldkulud ──────────────────────────────────────────────────────────────
  // Kuised püsikulud, mis kehtivad sõltumata sellest, kas töid tehti: rent,
  // liisingud, tarkvara. Nendeta on Rahandus brutomarginaal, mitte kasum.
  yldkulud: Overhead[]
  // ─── Tööpäevi nädalas ──────────────────────────────────────────────────────
  // Only used to convert overheads entered per WORKING day (lunch, coffee) into
  // a monthly figure. Not a calendar setting and not the booking diary's hours:
  // those say when patients can come, this says how often the bench is manned.
  toopaevadNadalas: number
}

const EMPTY_MATERIAL: MaterialPricing = { small: 0, large: 0 }
const DEFAULT_MATERIAL: MaterialPricing = { small: 15, large: 15 }

function defaultSettings(): WivoSettings {
  return {
    materialPrices: Object.fromEntries(
      MATERIAL_OPTIONS.map(m => [m, { ...DEFAULT_MATERIAL }])
    ),
    materialCosts: {},
    designFee: 0,
    defaultMachine: '',
    kasutajaNimi: '',
    teema: defaultTheme(),
    teemaLook: THEME_LOOK,
    omaTeema: undefined,
    ribaLaiendatud: true,
    paneeliSuund: 'fullscreen' as const,
    tekstiSuurus: 1,
    masinad: [...MACHINE_OPTIONS],
    kapslimasinad: [],
    tooValikud: [],
    materjalid: [...MATERIAL_OPTIONS],
    // Every permission off. A clinic that connects a mailbox and walks away
    // has connected a mailbox and nothing else.
    epost: {
      connected: false,
      host: '', port: 465,
      saatjaAadress: '', saatjaNimi: '',
      saatmineLubatud: false, lubaArved: false,
      paevaLimiit: 20, testAadress: null,
      // A real letter rather than an empty box: "write your own or get nothing"
      // ships exactly the blank-looking mail the template exists to fix.
      ...DEFAULT_MAIL_TEMPLATE,
    },
    tooTuubid: DEFAULT_WORK_TYPES.map(type => ({ ...type })),
    visiidiTyybid: DEFAULT_VISIT_TYPES.map(type => ({ ...type })),
    avalikudTeenused: [],
    tooVarvidParandatud: true,
    eemaldatudTuubid: [],
    ajajoonAlgus: 7,
    ajajoonLopp: 19,
    nadalAlgus: 9,
    nadalLopp: 18,
    ajaSamm: 15,
    visiidiKestus: 30,
    hambaHind: 15,
    muudatusHambaHind: 8,
    kiirtooKordaja: 2,
    mudeliHind: 0,
    // 0 by default on purpose: a clinic that is not VAT-registered must not
    // start issuing invoices with tax on them because the app guessed a rate.
    // Set it in Seaded → Hinnad once, and confirm the rate that applies to you.
    kmMaar: 0,
    arvePrefiks: '',
    arveKeel: '',
    kmVaba: false,
    kmVabaViide: '',
    autoArve: AUTO_INVOICE_OFF,
    kliinilineRezhiim: false,
    laboriRezhiim: true,
    automaatneViide: true,
    hinnangud: false,
    vastuvotuPaevad: 3,
    yldkulud: [],
    toopaevadNadalas: 5,
    makseTahtaegPaevades: 14,
    tooandjaMaksudProtsent: 0,
    tulumaksProtsent: 0,
    maksuvabaTuluKuus: 0,
    tootajaTootuskindlustusProtsent: 0,
    kogumispensionProtsent: 0,
    fixedCostsPerJob: [],
    lisateenused: [],
  }
}

// An empty list is a legitimate choice (a lab with no printers), so only a
// missing or malformed value falls back to the defaults.
function strList(v: unknown, fallback: string[]): string[] {
  if (!Array.isArray(v)) return fallback
  return v.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
}

// A name inherits the colour of the built-in type it MEANS, not the one it is
// spelled exactly like. An exact-name lookup left "Allon4" (from the 1.7.12
// string list) grey, because the built-in is called "All-on-X" — the synonym
// table is what knows those are the same thing.
function seedHex(nimi: string): string {
  const exact = DEFAULT_WORK_TYPES.find(d => d.nimi.toLowerCase() === nimi.toLowerCase())
  return exact?.hex ?? resolveWorkType(nimi, DEFAULT_WORK_TYPES).hex
}

// Work types were a plain string[] in 1.7.12 and gained colours in 1.7.13.
// Both shapes are read here rather than bumping STORAGE_KEY, which would also
// discard every material price the user has entered.
export function workTypeList(v: unknown, fallback: WorkType[], repairColours: boolean): WorkType[] {
  if (!Array.isArray(v)) return fallback
  return v.flatMap((x): WorkType[] => {
    if (typeof x === 'string' && x.trim()) {
      return [{ nimi: x.trim(), hex: seedHex(x.trim()) }]
    }
    if (x && typeof x === 'object' && typeof (x as WorkType).nimi === 'string') {
      const type = x as WorkType
      if (!type.nimi.trim()) return []
      const stored = typeof type.hex === 'string' && type.hex ? type.hex : null
      // One-time repair for lists already written by the broken exact-match
      // seeding: a named type left on the unknown-grey gets its real colour
      // back. Gated on the migration flag so it runs once and never overrides
      // grey that the user picked deliberately afterwards.
      const needsRepair = repairColours && stored === UNKNOWN_WORK_TYPE.hex

      // SPREAD, never rebuild field by field. This function used to construct a
      // fresh object from nimi/hex/match only, which silently DELETED every
      // field added to WorkType afterwards — hind, soodushind, hinnaTyyp, pilt,
      // kulud — on every single load. Prices survived the session and vanished
      // on restart. Anything added to WorkType from here on is carried through
      // automatically; only the fields that need normalising are named below.
      return [{
        ...type,
        nimi: type.nimi.trim(),
        hex: needsRepair || !stored ? seedHex(type.nimi) : stored,
        hind: numOrUndef(type.hind),
        soodushind: numOrUndef(type.soodushind),
        hinnaTyyp: type.hinnaTyyp === 'hammas' ? 'hammas' : type.hinnaTyyp === 'too' ? 'too' : undefined,
        pilt: typeof type.pilt === 'string' && type.pilt.trim() ? type.pilt.trim() : undefined,
        // The owner's choice of picture: a 3D picture's id or icon:<kind> (lib/workType3d pictureChoice).
        pildiValik: storedPictureChoice(type.pildiValik),
        // The owner's choice of kind: single tooth, bridge, full arch, per job (workTypeRules).
        liik: storedTeethKind(type.liik),
        kulud: Array.isArray(type.kulud)
          ? type.kulud
              .filter(k => k && typeof k === 'object')
              .map(k => ({
                nimi: typeof k.nimi === 'string' ? k.nimi : '',
                summa: numOrUndef(k.summa) ?? 0,
                tyyp: k.tyyp === 'hammas' ? 'hammas' as const : 'too' as const,
              }))
          : undefined,
        // Normalised for the same reason `kulud` is: this jsonb can be edited
        // by hand in the Supabase table editor, and one NaN in a tier would
        // poison every price it touched. `tierFor()` ignores junk at read time
        // too — this just keeps it from being stored.
        astmed: Array.isArray(type.astmed)
          ? type.astmed
              .filter(a => a && typeof a === 'object')
              .map(a => ({
                alates: numOrUndef(a.alates) ?? 0,
                hind: numOrUndef(a.hind) ?? 0,
                soodushind: numOrUndef(a.soodushind),
              }))
              .filter(a => a.alates > 0 && a.hind > 0)
          : undefined,
        ...(Array.isArray(type.match) ? { match: type.match } : {}),
        valikuGrupid: normaliseGroups(type.valikuGrupid),
        valikuHinnad: normaliseOptionPrices(type.valikuHinnad),
        // A framework type (docs/PLAN-FRAMEWORK.md §6.1) and the option it stands for.
        raam: type.raam === true ? true : undefined,
        raamValik: typeof type.raamValik === 'string' && type.raamValik.trim() ? type.raamValik.trim() : undefined,
      }]
    }
    return []
  })
}

/** A finite, non-negative number, or undefined. Keeps a corrupted value from
 *  becoming NaN and poisoning every total downstream. */
function numOrUndef(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined
}

// 1.7.13 briefly stored per-job prices in their own `tooHinnad` map before they
// moved onto the work type. Folds any such prices back onto the matching type,
// and keeps an unmatched key as a new type rather than dropping a price someone
// typed. Runs off the presence of the old field, so it stops mattering as soon
// as the settings are written once.
function mergeLegacyPrices(types: WorkType[], legacy: unknown): WorkType[] {
  if (!legacy || typeof legacy !== 'object') return types
  const entries = Object.entries(legacy as Record<string, unknown>)
    .filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0)
  if (entries.length === 0) return types

  const out = types.map(type => ({ ...type }))
  for (const [name, price] of entries) {
    const hit = out.find(type => type.nimi.toLowerCase() === name.trim().toLowerCase())
    if (hit) {
      if (hit.hind == null) hit.hind = price
    } else {
      out.push({ nimi: name.trim(), hex: seedHex(name.trim()), hind: price })
    }
  }
  return out
}

export function clampTextScale(n: unknown): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 1
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, v))
}

function loadSettings(): WivoSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultSettings()
    const stored = JSON.parse(raw) as Partial<WivoSettings>
    const def = defaultSettings()
    // `implantsildEemaldatud` was a single boolean for one type. Carry it over
    // once: somebody who deleted Implantaadisild under 1.86 must not get it
    // back now that the mechanism handles several types.
    const removedTypes = Array.isArray(stored.eemaldatudTuubid)
      ? stored.eemaldatudTuubid.filter((n): n is string => typeof n === 'string')
      : (stored as { implantsildEemaldatud?: boolean }).implantsildEemaldatud
        ? ['Implantaadisild']
        : []
    // Merge: stored values win, but new materials not in storage get the default 15€.
    // This is also why STORAGE_KEY is NOT bumped for additive fields like
    // kasutajaNimi — a bump would wipe every material price the user has entered.
    return {
      materialPrices: { ...def.materialPrices, ...(stored.materialPrices ?? {}) },
      materialCosts: stored.materialCosts ?? {},
      kliinilineRezhiim: stored.kliinilineRezhiim ?? false,
      laboriRezhiim: stored.laboriRezhiim ?? true,
      automaatneViide: stored.automaatneViide ?? true,
      hinnangud: stored.hinnangud ?? false,
      vastuvotuPaevad: stored.vastuvotuPaevad ?? 3,
      designFee: stored.designFee ?? 0,
      defaultMachine: stored.defaultMachine ?? '',
      kasutajaNimi: stored.kasutajaNimi ?? '',
      // The 2026 look moves everyone to it once: a theme saved before it (no
      // teemaLook) is not kept, nor the clinic's default copied with it.
      teema: stored.teemaLook === THEME_LOOK && isThemeKey(stored.teema) ? stored.teema : defaultTheme(),
      teemaLook: THEME_LOOK,
      kliinikuTeema: stored.teemaLook === THEME_LOOK && isThemeKey(stored.kliinikuTeema) ? stored.kliinikuTeema : undefined,
      // Validated on the way IN, not only on the way out: this value is
      // injected into a live stylesheet, and localStorage is editable.
      omaTeema: normaliseCustomTheme(stored.omaTeema),
      ribaLaiendatud: stored.ribaLaiendatud ?? true,
      paneeliSuund: (['side', 'bottom', 'fullscreen'] as const).includes(stored.paneeliSuund as any) ? stored.paneeliSuund as 'side' | 'bottom' | 'fullscreen' : 'fullscreen',
      // Clamped: a corrupted value here would otherwise render the UI unusable
      // at a size from which the settings page could not be reached again.
      tekstiSuurus: clampTextScale(stored.tekstiSuurus),
      masinad: strList(stored.masinad, def.masinad),
      kapslimasinad: strList(stored.kapslimasinad, def.kapslimasinad),
      tooValikud: normaliseOptions(stored.tooValikud),
      caseCatalog: stored.caseCatalog && typeof stored.caseCatalog === 'object' ? normaliseCatalog(stored.caseCatalog) : undefined,
      toothChart: isToothChartMode(stored.toothChart) ? stored.toothChart : undefined,
      // Treatment plans (5.6): kept as stored; read through planSettingsOf, which checks each.
      ...Object.fromEntries(PLAN_SETTING_KEYS.filter(k => stored[k] !== undefined).map(k => [k, stored[k]])),
      materjalid: strList(stored.materjalid, def.materjalid),
      tooTuubid: (() => {
        const base = mergeLegacyPrices(
          workTypeList(stored.tooTuubid, def.tooTuubid, !stored.tooVarvidParandatud),
          (stored as { tooHinnad?: unknown }).tooHinnad
        )
        return seedMissingTypes(base, removedTypes)
      })(),
      // An empty stored list is a deliberate "I deleted them all", so only a
      // MISSING key falls back to the defaults.
      visiidiTyybid: Array.isArray(stored.visiidiTyybid)
        ? (stored.visiidiTyybid as VisitType[]).filter(type => type?.nimi && type?.hex).map(type => ({ ...type }))
        : def.visiidiTyybid,
      // Nagu visiiditüüpidel: tühi salvestatud nimekiri on teadlik valik, ainult
      // PUUDUV võti langeb tagasi vaikeväärtusele.
      avalikudTeenused: Array.isArray(stored.avalikudTeenused)
        ? (stored.avalikudTeenused as PublicService[]).filter(svc => svc?.id).map(svc => ({ ...svc }))
        : def.avalikudTeenused,
      // Merged onto the defaults rather than taken whole: a stored object
      // written before a permission existed must not leave that permission
      // undefined — and `undefined` reads as falsy, which for a NEW switch
      // would be right by luck rather than by design.
      epost: { ...def.epost, ...(stored.epost as Partial<MailSettings> | undefined ?? {}) },
      tooVarvidParandatud: true,
      eemaldatudTuubid: removedTypes,
      ajajoonAlgus: stored.ajajoonAlgus ?? 7,
      ajajoonLopp: stored.ajajoonLopp ?? 19,
      nadalAlgus: stored.nadalAlgus ?? 9,
      nadalLopp: stored.nadalLopp ?? 18,
      ajaSamm: stored.ajaSamm ?? 15,
      visiidiKestus: stored.visiidiKestus ?? 30,
      labHours: normaliseLabHours(stored.labHours),
      stepHours: normaliseStepHours(stored.stepHours),
      hambaHind: stored.hambaHind ?? 15,
      muudatusHambaHind: stored.muudatusHambaHind ?? 8,
      kiirtooKordaja: stored.kiirtooKordaja ?? 2,
      mudeliHind: stored.mudeliHind ?? 0,
      kmMaar: stored.kmMaar ?? 0,
      arvePrefiks: stored.arvePrefiks ?? '',
      arveKeel: stored.arveKeel ?? '',
      kmVaba: stored.kmVaba ?? false,
      kmVabaViide: stored.kmVabaViide ?? '',
      autoArve: normaliseAutoInvoice(stored.autoArve),
      makseTahtaegPaevades: stored.makseTahtaegPaevades ?? 14,
      tooandjaMaksudProtsent: stored.tooandjaMaksudProtsent ?? 0,
      tulumaksProtsent: stored.tulumaksProtsent ?? 0,
      maksuvabaTuluKuus: stored.maksuvabaTuluKuus ?? 0,
      tootajaTootuskindlustusProtsent: stored.tootajaTootuskindlustusProtsent ?? 0,
      kogumispensionProtsent: stored.kogumispensionProtsent ?? 0,
      fixedCostsPerJob: Array.isArray(stored.fixedCostsPerJob) ? stored.fixedCostsPerJob.map(c => ({ ...c })) : [],
      lisateenused: Array.isArray(stored.lisateenused) ? stored.lisateenused.map(s => ({ ...s })) : [],
      yldkulud: Array.isArray(stored.yldkulud) ? stored.yldkulud.map(o => ({ ...o })) : [],
      // 0 is not a working week and would silently zero every per-day cost.
      toopaevadNadalas: Number(stored.toopaevadNadalas) >= 1
        ? Math.min(7, Number(stored.toopaevadNadalas))
        : 5,
    }
  } catch {
    return defaultSettings()
  }
}

// ─── Module-level store ───────────────────────────────────────────────────────
// Settings are read in several places at once (SettingsPanel, JobDetailPanel,
// NotesPanel, the price calculator). With per-component useState each consumer
// snapshotted localStorage at mount and never saw later writes — so a name typed
// into Seaded while a patient page was open stamped notes as "Tundmatu" until
// the component happened to remount. One shared snapshot, one subscriber list.
let snapshot: WivoSettings = loadSettings()
applyTheme(snapshot.teema, snapshot.omaTeema)
applyTextScale(snapshot.tekstiSuurus)
const listeners = new Set<() => void>()

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

function getSnapshot(): WivoSettings {
  return snapshot
}

/** Non-hook read, for the sync layer which runs outside React's render. */
export function getSettingsSnapshot(): WivoSettings {
  return snapshot
}

// The stylesheet keys off <html data-theme>, so applying is a one-liner. Done
// here rather than in a component effect so the theme is right before first paint.
//
// A custom theme needs one more thing: its colours do not exist in the bundled
// stylesheet, so they are injected as a <style> element. Injected from HERE for
// the same reason the attribute is — a component effect runs after the first
// paint, and the whole app would flash the default theme on every launch.
//
// The element is reused rather than recreated. Dropping and re-adding it on
// every keystroke of the colour editor makes the browser recompute styles for
// the whole document each time, which is visible as lag while dragging a
// colour picker.
function applyTheme(theme: ThemeKey, custom?: CustomTheme) {
  document.documentElement.dataset.theme = theme
  const css = theme === 'oma' && custom ? customThemeCss(custom) : ''
  // This module is imported by pure-logic modules (lib/finance, lib/jobCosts)
  // whose tests run without a DOM beyond a `documentElement` stub. The line
  // above is all such a host can do, and a custom theme is not a thing that
  // exists there — so stop, rather than making every one of those suites
  // depend on a full document.
  if (typeof document.getElementById !== 'function') return
  let el = document.getElementById(CUSTOM_STYLE_ID)
  if (!css) { el?.remove(); return }
  if (!el) {
    el = document.createElement('style')
    el.id = CUSTOM_STYLE_ID
    document.head.appendChild(el)
  }
  if (el.textContent !== css) el.textContent = css
}

// Drives `#root { zoom: var(--ui-scale) }` in styles/index.css.
//
// Deliberately NOT a root font-size: the UI sets ~200 text sizes in hard pixels
// (text-[10px] and friends), which a font-size scale leaves untouched — half the
// app would grow and the dense half, the half people actually complain about,
// would not.
//
// Also deliberately not Electron's webFrame zoom, which was the first attempt:
// it needs a preload bridge, and a bridge that is missing (stale preload, app
// opened in a browser tab during dev) fails silently, so the setting looks dead.
// A CSS variable is applied by the same document that renders the UI — it cannot
// be half-installed. #root compensates its own width/height for the zoom so the
// shell still measures exactly one viewport.
function applyTextScale(scale: number) {
  document.documentElement.style.setProperty('--ui-scale', String(clampTextScale(scale)))
}

// ─── Clinic sync ──────────────────────────────────────────────────────────────
// The clinic-owned half of these settings lives in Postgres (migration 019).
// localStorage stays as a cache so the app renders real values on the very first
// paint and keeps working offline; the DB is the authority once it answers.
//
// The push side is registered by ClinicSettingsSync rather than imported, so
// this store keeps working — writing to localStorage only — before login, in
// the setup wizard, and if the settings table has not been migrated yet.
type ClinicPusher = (patch: ClinicPatch) => void
let clinicPusher: ClinicPusher | null = null

export function setClinicPusher(fn: ClinicPusher | null): void {
  clinicPusher = fn
}

/** DB → local. Applies remote clinic config without echoing it back as a write. */
export function applyClinicRow(row: Partial<ClinicSettingsRow>): void {
  const prev = snapshot
  const next: WivoSettings = {
    ...prev,
    // Seeded here too, because this REPLACES the list. Doing it only while
    // reading localStorage meant the clinic row — which arrives a moment later
    // and knows nothing about a type added in this version — quietly removed it
    // again, and the wizard never showed it.
    ...(row.work_types
      ? {
          tooTuubid: (() => {
            const list = workTypeList(row.work_types, prev.tooTuubid, false)
            return seedMissingTypes(list, prev.eemaldatudTuubid)
          })(),
        }
      : {}),
    // Absent on every row written before 1.34 — keep whatever is local rather
    // than blanking the list on the first sync after an upgrade.
    ...(Array.isArray(row.visit_types) && row.visit_types.length > 0
      ? { visiidiTyybid: (row.visit_types as VisitType[]).filter(type => type?.nimi && type?.hex) }
      : {}),
    // Unlike the two above, an EMPTY array is honoured: a clinic that deleted
    // every public service must not have them reappear from local cache on the
    // next sync. Only a missing column is ignored.
    ...(Array.isArray(row.public_services)
      ? { avalikudTeenused: (row.public_services as PublicService[]).filter(svc => svc?.id) }
      : {}),
    ...(row.materials ? { materjalid: strList(row.materials, prev.materjalid) } : {}),
    ...(row.material_prices ? { materialPrices: row.material_prices } : {}),
    ...(row.material_costs ? { materialCosts: row.material_costs } : {}),
    ...(row.machines ? { masinad: strList(row.machines, prev.masinad) } : {}),
    ...(row.pricing ?? {}),
    // Cleaned, like the option library: a row before sql/151 has none (off).
    autoArve: row.pricing ? normaliseAutoInvoice((row.pricing as { autoArve?: unknown }).autoArve) : prev.autoArve,
    // Cleaned like the local copy. A row written by a version before 2.2.0
    // has no library: what is here is kept, and written back on the next
    // price change, rather than wiped.
    toothChart: row.pricing ? (isToothChartMode((row.pricing as { toothChart?: unknown }).toothChart) ? (row.pricing as { toothChart: 28 | 32 }).toothChart : undefined) : prev.toothChart,
    // The case catalog as the clinic saved it; a row without one keeps none.
    caseCatalog: row.pricing && (row.pricing as { caseCatalog?: unknown }).caseCatalog && typeof (row.pricing as { caseCatalog?: unknown }).caseCatalog === 'object'
      ? normaliseCatalog((row.pricing as { caseCatalog?: unknown }).caseCatalog)
      : row.pricing ? undefined : prev.caseCatalog,
    ...(row.pricing && Array.isArray((row.pricing as { tooValikud?: unknown }).tooValikud)
      ? { tooValikud: normaliseOptions((row.pricing as { tooValikud?: unknown }).tooValikud) }
      : { tooValikud: prev.tooValikud }),
    ...(row.payroll ?? {}),
    // `laboratory` is absent on every row written before 1.33 — those are all
    // labs, so undefined must read as TRUE, not as false.
    ...(row.features
      ? {
          kliinilineRezhiim: !!row.features.clinical,
          laboriRezhiim: row.features.laboratory ?? true,
          // Absent on every row written before sql/140: on.
          automaatneViide: row.features.auto_reference ?? true,
          hinnangud: row.features.ratings ?? false,
          vastuvotuPaevad: row.features.received_reminder_days ?? 3,
          // Only a default the owner chose in the 2026 look counts (THEME_LOOK).
          kliinikuTeema: clinicDefaultTheme(row.features),
        }
      : {}),
    // Merged onto what is already loaded, never taken whole: a row written
    // before a permission existed would otherwise set it to undefined, and an
    // undefined switch is only safe by accident.
    ...(row.email ? { epost: { ...prev.epost, ...row.email } } : {}),
    ...(row.calendar ?? {}),
    // Cleaned (sql/185 reads the same keys); a row without them keeps what is here.
    ...(row.calendar && 'labHours' in row.calendar ? { labHours: normaliseLabHours(row.calendar.labHours) } : {}),
    ...(row.calendar && 'stepHours' in row.calendar ? { stepHours: normaliseStepHours(row.calendar.stepHours) } : {}),
  }
  // H: someone who never chose a theme follows the clinic's default.
  if (personalTheme === 'none') next.teema = next.kliinikuTeema ?? defaultTheme()
  persistLocal(next)
}

/** The clinic-owned columns as they currently stand locally. */
export function clinicSliceOf(s: WivoSettings = snapshot): Omit<ClinicSettingsRow, 'clinic_id' | 'pipeline_stages'> {
  const { pipeline_stages: _ignored, ...rest } = toClinicRow(s, [])
  return rest
}

/**
 * The clinic's default theme from its features column, or none: only one the
 * owner chose in the 2026 look counts (`default_theme_look`), so a default set
 * before it moved nobody away from Wivo (Kevin, 2026-12-14).
 */
export function clinicDefaultTheme(features: { default_theme?: unknown; default_theme_look?: unknown } | null | undefined): ThemeKey | undefined {
  return features?.default_theme_look === THEME_LOOK && isThemeKey(features.default_theme) ? features.default_theme : undefined
}

/**
 * The theme stored on the person's profile, applied when they sign in (2.3.2).
 * Never pushed back: it came from there. A theme this build cannot draw is
 * left alone, and so is the local one. `null`: never chosen in the 2026 look
 * (themePrefOf reads a choice made before it as none: the one-time move).
 */
export function applyThemeFromProfile(theme: string | null): void {
  if (theme === null) {
    // Never chosen (H): the clinic's default, else Wivo.
    personalTheme = 'none'
    const fallback = snapshot.kliinikuTeema ?? defaultTheme()
    if (fallback !== snapshot.teema) persistLocal({ ...snapshot, teema: fallback })
    return
  }
  personalTheme = 'set'
  if (!isThemeKey(theme) || theme === snapshot.teema) return
  persistLocal({ ...snapshot, teema: theme })
}

function persistLocal(next: WivoSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  applyTheme(next.teema, next.omaTeema)
  applyTextScale(next.tekstiSuurus)
  // New object identity every write — useSyncExternalStore compares by reference
  snapshot = next
  listeners.forEach(fn => fn())
}

function persist(next: WivoSettings, columns?: ClinicColumn[]) {
  persistLocal(next)
  if (!clinicPusher || !columns?.length) return
  // Only the sections that changed. Sending the whole row would make the person
  // editing calendar hours overwrite a price a colleague changed a second ago
  // with their own stale copy of it.
  const full = toClinicRow(next, [])
  const patch: ClinicPatch = {}
  for (const c of columns) {
    if (c === 'pipeline_stages') continue   // owned by the pipeline store
    Object.assign(patch, { [c]: full[c] })
  }
  clinicPusher(patch)
}

export function useSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot)

  // Every setter goes through persist(), which is what notifies subscribers and
  // what forwards the clinic-owned columns to the database.
  const setSettings = useCallback((fn: (prev: WivoSettings) => WivoSettings, columns?: ClinicColumn[]) => {
    persist(fn(snapshot), columns)
  }, [])

  const save = useCallback((next: WivoSettings) => {
    persist(next, [...CLINIC_COLUMNS])
  }, [])

  const setMaterialPrice = useCallback(
    (material: string, field: keyof MaterialPricing, value: number) => {
      setSettings(prev => {
        const next: WivoSettings = {
          ...prev,
          materialPrices: {
            ...prev.materialPrices,
            [material]: {
              ...(prev.materialPrices[material] ?? EMPTY_MATERIAL),
              [field]: value,
            },
          },
        }
        return next
      }, ['material_prices'])
    },
    [setSettings]
  )

  const setMaterialCost = useCallback(
    (material: string, field: keyof MaterialPricing, value: number) => {
      setSettings(prev => ({
        ...prev,
        materialCosts: {
          ...prev.materialCosts,
          [material]: { ...(prev.materialCosts[material] ?? EMPTY_MATERIAL), [field]: value },
        },
      }), ['material_costs'])
    },
    [setSettings]
  )

  const setDesignFee = useCallback((fee: number) => {
    setSettings(prev => ({ ...prev, designFee: fee }), ['pricing'])
  }, [setSettings])

  const setDefaultMachine = useCallback((machine: string) => {
    setSettings(prev => ({ ...prev, defaultMachine: machine }), ['pricing'])
  }, [setSettings])

  /** The clinic's default theme (H): the owner's choice, for everyone who never chose one. */
  const setKliinikuTeema = useCallback((teema: ThemeKey | undefined) => {
    setSettings(prev => ({ ...prev, kliinikuTeema: teema, ...(personalTheme === 'none' ? { teema: teema ?? defaultTheme() } : {}) }), ['features'])
  }, [setSettings])

  const setTeema = useCallback((teema: ThemeKey) => {
    personalTheme = 'set'
    setSettings(prev => ({ ...prev, teema }))
    // On the person's profile too (2.3.2), so it follows them to other
    // computers and the phone. The local copy above is what paints now.
    setThemePref(teema)
  }, [setSettings])

  /**
   * One token at a time, because that is how the editor is used.
   *
   * `undefined` clears a token, which is NOT the same as setting it to the base
   * theme's colour: a cleared token follows the base theme afterwards, so
   * switching the theme you started from keeps working. A copied value would
   * freeze it at whatever it happened to be when you touched it.
   */
  const setOmaTeemaToken = useCallback((key: string, hex: string | undefined) => {
    setSettings(prev => {
      const next = { ...(prev.omaTeema ?? {}) }
      if (hex === undefined) delete next[key]
      else next[key] = hex
      return { ...prev, omaTeema: normaliseCustomTheme(next) }
    })
  }, [setSettings])

  /** Replaces the lot — used by "start from this theme" and by reset. */
  const setOmaTeema = useCallback((theme: CustomTheme | undefined) => {
    setSettings(prev => ({
      ...prev,
      omaTeema: theme === undefined ? undefined : normaliseCustomTheme(theme),
    }))
  }, [setSettings])

  const toggleRiba = useCallback(() => {
    setSettings(prev => ({ ...prev, ribaLaiendatud: !prev.ribaLaiendatud }))
  }, [setSettings])

  const setFixedCosts = useCallback((costs: FixedCost[]) => {
    setSettings(prev => ({ ...prev, fixedCostsPerJob: costs }), ['pricing'])
  }, [setSettings])

  const setYldkulud = useCallback((items: Overhead[]) => {
    setSettings(prev => ({ ...prev, yldkulud: items }), ['pricing'])
  }, [setSettings])

  const setKapslimasinad = useCallback((items: string[]) => {
    setSettings(prev => ({ ...prev, kapslimasinad: items }), ['pricing'])
  }, [setSettings])

  /** The option library, whole (Settings → Prices → Options). */
  const setTooValikud = useCallback((items: WorkOption[]) => {
    setSettings(prev => ({ ...prev, tooValikud: items }), ['pricing'])
  }, [setSettings])

  /** Settings → Case setup → Tooth chart (clinic-wide). */
  const setToothChart = useCallback((mode: 28 | 32) => {
    setSettings(prev => ({ ...prev, toothChart: mode }), ['pricing'])
  }, [setSettings])

  /** One treatment plan setting (Settings -> Patient price list), in `pricing`. */
  const setPlanSetting = useCallback(<K extends PlanSettingKey>(key: K, value: WivoSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }), ['pricing'])
  }, [setSettings])

  /** The lab's working hours (Settings -> Calendar & mode); null: calendar hours. */
  const setLabHours = useCallback((hours: LabHours | null) => {
    setSettings(prev => ({ ...prev, labHours: hours }), ['calendar'])
  }, [setSettings])

  /** "Usually takes" per step, whole (Settings -> Calendar & mode). */
  const setStepHours = useCallback((hours: Record<string, number>) => {
    setSettings(prev => ({ ...prev, stepHours: hours }), ['calendar'])
  }, [setSettings])

  /**
   * The clinic's case lists, whole (Settings -> Case setup, Settings ->
   * Materials and Machines, 2.4.3): the catalog and the two columns older
   * builds read, together (withCaseLists).
   */
  const setCaseCatalog = useCallback((catalog: CaseCatalog) => saveCaseLists(catalog), [])

  /**
   * A work type from the catalogue (shared/pricing/workTypeCatalogue), with
   * the options its groups need that the library does not have yet. Appended;
   * no existing type or option is touched. A name already on the list is
   * refused here too (the catalogue numbers it before it gets this far).
   */
  const addCatalogueType = useCallback((type: WorkType, newOptions: WorkOption[]) => {
    setSettings(prev => {
      if (prev.tooTuubid.some(x => x.nimi.toLowerCase() === type.nimi.toLowerCase())) return prev
      const have = new Set(prev.tooValikud.map(o => o.id))
      return {
        ...prev,
        tooTuubid: [...prev.tooTuubid, type],
        tooValikud: [...prev.tooValikud, ...newOptions.filter(o => !have.has(o.id))],
      }
    }, ['work_types', 'pricing'])
  }, [setSettings])

  const setLisateenused = useCallback((items: ExtraService[]) => {
    setSettings(prev => ({ ...prev, lisateenused: items }), ['pricing'])
  }, [setSettings])

  const setPaneeliSuund = useCallback((suund: 'side' | 'bottom' | 'fullscreen') => {
    setSettings(prev => ({ ...prev, paneeliSuund: suund }))
  }, [setSettings])

  const setTekstiSuurus = useCallback((scale: number) => {
    setSettings(prev => ({ ...prev, tekstiSuurus: clampTextScale(scale) }))
  }, [setSettings])

  // ── Editable option lists ──────────────────────────────────────────────────
  // Trimmed and de-duplicated case-insensitively: "Pro2" and "pro2 " as two
  // separate buttons would look like a bug, not a choice.
  type ListKey = 'masinad' | 'materjalid'

  // Since 2.4.3 these are the clinic's one materials / machines list (shared/case/caseLists):
  // a name added is an entry, a name taken off is hidden (old jobs keep it), a rename renames the entry.
  const listKind = (key: ListKey): 'materials' | 'machines' => (key === 'materjalid' ? 'materials' : 'machines')

  const addOption = useCallback((key: ListKey, value: string) => {
    addToCaseList(listKind(key), value)
  }, [])

  const removeOption = useCallback((key: ListKey, value: string) => {
    const kind = listKind(key)
    const lists = caseListsOf(snapshot)
    const label = kind === 'materials' ? materialLabel : MACHINE_OPS.label
    saveCaseLists({ ...lists, [kind]: (lists[kind] as { archived?: boolean }[]).map(e => (label(e as never) === value ? { ...e, archived: true } : e)) } as CaseCatalog)
  }, [])

  const renameOption = useCallback((key: ListKey, from: string, to: string) => {
    const v = to.trim()
    if (!v || v === from) return
    const kind = listKind(key)
    const lists = caseListsOf(snapshot)
    saveCaseLists(kind === 'materials'
      ? { ...lists, materials: lists.materials.map(m => (materialLabel(m) === from ? { ...m, manufacturer: '', product: v } : m)) }
      : { ...lists, machines: lists.machines.map(m => (MACHINE_OPS.label(m) === from ? { ...m, label: v } : m)) })
  }, [])

  const resetOptions = useCallback((key: ListKey) => {
    // Wivo's starting names shown again; whatever else the clinic has is hidden, never removed.
    const kind = listKind(key)
    const def = defaultSettings()[key]
    const lists = caseListsOf(snapshot)
    const hiddenAll = { ...lists, [kind]: (lists[kind] as { archived?: boolean }[]).map(e => ({ ...e, archived: true })) } as CaseCatalog
    let next = hiddenAll
    for (const name of def) next = addToList(next, kind, name)?.lists ?? next
    saveCaseLists(next)
  }, [])

  // Generic numeric setter for the calendar/pricing fields — one function beats
  // ten near-identical ones, and every write still goes through persist().
  const setNumber = useCallback(<K extends keyof WivoSettings>(key: K, value: number) => {
    const col = COLUMN_OF[key as string]
    setSettings(prev => ({ ...prev, [key]: value } as WivoSettings), col ? [col] : undefined)
  }, [setSettings])

  // Same shape again, for a setting that is text (the invoice prefix, the VAT exemption's reference).
  const setText = useCallback(<K extends keyof WivoSettings>(key: K, value: string) => {
    const col = COLUMN_OF[key as string]
    setSettings(prev => ({ ...prev, [key]: value } as WivoSettings), col ? [col] : undefined)
  }, [setSettings])

  // Same shape as setNumber, for the feature flags. Goes through COLUMN_OF so
  // the flag lands in the right jsonb column and syncs to the clinic.
  const setFlag = useCallback(<K extends keyof WivoSettings>(key: K, value: boolean) => {
    const col = COLUMN_OF[key as string]
    setSettings(prev => ({ ...prev, [key]: value } as WivoSettings), col ? [col] : undefined)
  }, [setSettings])

  /**
   * Patch the mail settings. Merged, never replaced: the caller sends the one
   * field it changed, and a permission it did not mention keeps its value
   * rather than becoming undefined — which for a switch would read as "off" by
   * luck rather than by decision.
   */
  const setEpost = useCallback((patch: Partial<MailSettings>) => {
    setSettings(prev => ({ ...prev, epost: { ...prev.epost, ...patch } }), ['email'])
  }, [setSettings])

  /** Automatic invoicing (sql/151): merged, like the mail settings. */
  const setAutoArve = useCallback((patch: Partial<AutoInvoicePolicy>) => {
    setSettings(prev => ({ ...prev, autoArve: { ...prev.autoArve, ...patch } }), ['pricing'])
  }, [setSettings])

  // ── Work types (name + colour) ─────────────────────────────────────────────
  // Separate from the string lists above because a type carries a colour, and
  // that colour is what every calendar fill and legend swatch is keyed on.
  const addWorkType = useCallback((nimi: string, hex: string) => {
    const n = nimi.trim()
    if (!n) return
    setSettings(prev => {
      const exists = prev.tooTuubid.some(type => type.nimi.toLowerCase() === n.toLowerCase())
      return exists ? prev : { ...prev, tooTuubid: [...prev.tooTuubid, { nimi: n, hex }] }
    }, ['work_types'])
  }, [setSettings])

  const removeWorkType = useCallback((nimi: string) => {
    setSettings(prev => ({
      ...prev,
      tooTuubid: prev.tooTuubid.filter(type => type.nimi !== nimi),
      // Deleting the seeded type is what ends the seeding. Without this it
      // would be back on the next sync, and there would be no way to refuse it.
      // Deleting a seeded type is what stops it coming back. Without this it
      // would return on the next sync and could never be refused.
      eemaldatudTuubid: (() => {
        const seeded = seededTypeOf(prev.tooTuubid.find(type => type.nimi === nimi))
        return seeded && !prev.eemaldatudTuubid.includes(seeded)
          ? [...prev.eemaldatudTuubid, seeded]
          : prev.eemaldatudTuubid
      })(),
    }), ['work_types'])
  }, [setSettings])

  const updateWorkType = useCallback((nimi: string, patch: Partial<WorkType>) => {
    setSettings(prev => ({
      ...prev,
      tooTuubid: prev.tooTuubid.map(type => {
        if (type.nimi !== nimi) return type
        const next = { ...type, ...patch }
        const renamedTo = next.nimi.trim() || type.nimi
        // Pin the picture BEFORE the name stops resolving to it. Images match
        // on the slugified name, so renaming "Implantkroon" to anything else
        // silently dropped its picture — the picture was never a property of
        // the name, it only defaulted from it. Only when the type has no
        // explicit file already, and only on an actual rename.
        const pinned = !next.pilt && renamedTo !== type.nimi
          ? workTypeImageFile(type.nimi)
          : null
        return {
          ...next,
          nimi: renamedTo,
          ...(pinned ? { pilt: pinned } : {}),
        }
      })
    }), ['work_types'])
  }, [setSettings])

  // Order is the match order — "Implantkroon" must stay above "Kroon" or every
  // implant crown resolves to the plain crown colour.
  const moveWorkType = useCallback((nimi: string, dir: 'up' | 'down') => {
    setSettings(prev => {
      const i = prev.tooTuubid.findIndex(type => type.nimi === nimi)
      const j = dir === 'up' ? i - 1 : i + 1
      if (i < 0 || j < 0 || j >= prev.tooTuubid.length) return prev
      const next = [...prev.tooTuubid]
      ;[next[i], next[j]] = [next[j], next[i]]
      return { ...prev, tooTuubid: next }
    }, ['work_types'])
  }, [setSettings])

  const resetWorkTypes = useCallback(() => {
    setSettings(prev => ({ ...prev, tooTuubid: DEFAULT_WORK_TYPES.map(type => ({ ...type })) }), ['work_types'])
  }, [setSettings])

  // Price is just another field on the type — 0 or blank clears it back to
  // per-tooth pricing rather than storing a zero-euro job.
  const setTooHind = useCallback((nimi: string, price: number | null) => {
    setSettings(prev => ({
      ...prev,
      tooTuubid: prev.tooTuubid.map(type =>
        type.nimi === nimi
          ? (price == null || price <= 0
              ? { ...type, hind: undefined }
              : { ...type, hind: price })
          : type)
    }), ['work_types'])
  }, [setSettings])

  const setKasutajaNimi = useCallback((nimi: string) => {
    setSettings(prev => {
      const next = { ...prev, kasutajaNimi: nimi }
      return next
    })
  }, [])

  // Visit types reuse the work-type row editor, so they need the same four
  // operations. Kept separate rather than generalised: the work-type versions
  // carry price and image concerns a visit type has no use for.
  const addVisitType = useCallback((nimi: string, hex: string) => {
    const n = nimi.trim()
    if (!n) return
    setSettings(prev => (
      prev.visiidiTyybid.some(type => type.nimi.toLowerCase() === n.toLowerCase())
        ? prev
        : { ...prev, visiidiTyybid: [...prev.visiidiTyybid, { nimi: n, hex }] }
    ), ['visit_types'])
  }, [])

  const removeVisitType = useCallback((nimi: string) => {
    setSettings(prev => (
      { ...prev, visiidiTyybid: prev.visiidiTyybid.filter(type => type.nimi !== nimi) }
    ), ['visit_types'])
  }, [])

  // Renaming does NOT rewrite the visits already carrying the old name — an
  // issued appointment record is not restated by an edit to a picklist. Those
  // visits fall back to grey, which is honest: the type they name is gone.
  const updateVisitType = useCallback((nimi: string, patch: Partial<VisitType>) => {
    setSettings(prev => (
      { ...prev, visiidiTyybid: prev.visiidiTyybid.map(type => type.nimi === nimi ? { ...type, ...patch } : type) }
    ), ['visit_types'])
  }, [])

  const moveVisitType = useCallback((nimi: string, dir: 'up' | 'down') => {
    setSettings(prev => {
      const i = prev.visiidiTyybid.findIndex(type => type.nimi === nimi)
      const j = dir === 'up' ? i - 1 : i + 1
      if (i < 0 || j < 0 || j >= prev.visiidiTyybid.length) return prev
      const next = [...prev.visiidiTyybid]
      ;[next[i], next[j]] = [next[j], next[i]]
      return { ...prev, visiidiTyybid: next }
    }, ['visit_types'])
  }, [])

  // ─── Avalikud teenused ─────────────────────────────────────────────────────
  // Sama kuju mis visiiditüüpide mutaatoritel. Eraldi hoitud, sest see nimekiri
  // läheb veebilehele: iga muudatus siin on AVALDAMINE, mitte sisemine seade.

  const addPublicService = useCallback((nimi: string) => {
    const n = nimi.trim()
    if (!n) return
    setSettings(prev => {
      // Slug tuletatakse ainult LOOMISEL. Ümbernimetamine ei tohi id-d muuta,
      // muidu jäävad juba tehtud broneeringud orvuks.
      const base = slugify(n) || 'teenus'
      let id = base
      for (let i = 2; prev.avalikudTeenused.some(svc => svc.id === id); i++) id = `${base}-${i}`
      const next = {
        ...emptyPublicService(id, prev.avalikudTeenused.length + 1),
        nimi: n,
      }
      return { ...prev, avalikudTeenused: [...prev.avalikudTeenused, next] }
    }, ['public_services'])
  }, [])

  const removePublicService = useCallback((id: string) => {
    setSettings(prev => (
      { ...prev, avalikudTeenused: prev.avalikudTeenused.filter(svc => svc.id !== id) }
    ), ['public_services'])
  }, [])

  const updatePublicService = useCallback((id: string, patch: Partial<PublicService>) => {
    setSettings(prev => ({
      ...prev,
      // SPREAD the stored object — never rebuild field by field. See HANDOFF.md:
      // that trap silently deleted every WorkType field added after 1.7.13.
      avalikudTeenused: prev.avalikudTeenused.map(svc => (svc.id === id ? { ...svc, ...patch } : svc)),
    }), ['public_services'])
  }, [])

  const movePublicService = useCallback((id: string, dir: 'up' | 'down') => {
    setSettings(prev => {
      const i = prev.avalikudTeenused.findIndex(svc => svc.id === id)
      const j = dir === 'up' ? i - 1 : i + 1
      if (i < 0 || j < 0 || j >= prev.avalikudTeenused.length) return prev
      const next = [...prev.avalikudTeenused]
      ;[next[i], next[j]] = [next[j], next[i]]
      // Järjekord on salvestatud väli, mitte massiivi asend — veeb sorteerib
      // selle järgi ja massiivi asend ei jõua sinna.
      return { ...prev, avalikudTeenused: next.map((svc, n) => ({ ...svc, jarjekord: n + 1 })) }
    }, ['public_services'])
  }, [])

  const resetVisitTypes = useCallback(() => {
    setSettings(prev => (
      { ...prev, visiidiTyybid: DEFAULT_VISIT_TYPES.map(type => ({ ...type })) }
    ), ['visit_types'])
  }, [])

  return {
    settings, save, setMaterialPrice, setMaterialCost, setDesignFee, setDefaultMachine, setKasutajaNimi,
    setTeema, setKliinikuTeema, setOmaTeema, setOmaTeemaToken, toggleRiba, setNumber, setFlag, setText, setTekstiSuurus, setFixedCosts, setLisateenused, setYldkulud, setKapslimasinad, setTooValikud, setCaseCatalog, setToothChart, setLabHours, setStepHours, setPlanSetting, addCatalogueType, setPaneeliSuund,
    addOption, removeOption, renameOption, resetOptions,
    setEpost, setAutoArve,
    addWorkType, removeWorkType, updateWorkType, moveWorkType, resetWorkTypes,
    addVisitType, removeVisitType, updateVisitType, moveVisitType, resetVisitTypes,
    addPublicService, removePublicService, updatePublicService, movePublicService,
    setTooHind,
  }
}

// ─── Work-type colour helpers, bound to the live settings ─────────────────────
// Components must read colours through this hook rather than importing the
// config directly: the hook subscribes to the settings store, so a recoloured
// type repaints the calendar and its legend in the same render. That is exactly
// what went wrong before 1.7.13 — the legend was drawn from hardcoded rules and
// disagreed with what the user had configured.
export function useVisitTypes() {
  const settings = useSyncExternalStore(subscribe, getSnapshot)
  const types = settings.visiidiTyybid
  return {
    types,
    hex: (tyyp: string | null | undefined) => visitTypeHexIn(tyyp, types),
  }
}

export function useWorkTypes() {
  const settings = useSyncExternalStore(subscribe, getSnapshot)
  const types = settings.tooTuubid

  return {
    types,
    resolve: (too: string | null | undefined) => resolveWorkType(too, types),
    hex: (too: string | null | undefined) => workTypeHexIn(too, types),
    label: (too: string | null | undefined) => workTypeLabelIn(too, types),
    present: (toos: (string | null | undefined)[]) => workTypesPresentIn(toos, types),
  }
}

/** The clinic's tooth chart: 28 teeth (the default) or 32 (Settings → Case setup). */
export function useToothChart(): 28 | 32 {
  const settings = useSyncExternalStore(subscribe, getSnapshot)
  return settings.toothChart ?? 28
}

/** The clinic's treatment plan settings, each missing one at its default (shared/plan). */
export function usePlanSettings(): PlanSettings {
  const settings = useSyncExternalStore(subscribe, getSnapshot)
  return planSettingsOf(settings)
}

/** The clinic's case catalog, with the defaults for every section it has not saved. */
/** The clinic's case lists, hidden entries included (Settings -> Case setup, 2.4.3; shared/case/caseLists). */
export function useCaseCatalog(): CaseCatalog {
  const settings = useSyncExternalStore(subscribe, getSnapshot)
  return caseListsOf(settings)
}

/**
 * The lists the case editor offers (2.4.3): the clinic's own, in its order,
 * hidden entries kept so an old job's choice shows as chosen (and Wivo's
 * catalogue, hidden, for jobs that chose from it before). Add Job, the phone's
 * New job and the job page's case read this.
 */
export function useEditorCatalog(): CaseCatalog {
  const settings = useSyncExternalStore(subscribe, getSnapshot)
  return editorCatalogOf(settings)
}

type ListsSource = Pick<WivoSettings, 'caseCatalog' | 'materjalid' | 'masinad'>
const NO_CATALOG = {}
type ListsEntry = { materjalid: readonly string[]; masinad: readonly string[]; lists: CaseCatalog; editor?: CaseCatalog }
const listsCache = new WeakMap<object, ListsEntry>()
function cached(s: ListsSource): ListsEntry {
  const key = s.caseCatalog ?? NO_CATALOG
  const hit = listsCache.get(key)
  if (hit && hit.materjalid === s.materjalid && hit.masinad === s.masinad) return hit
  const entry = { materjalid: s.materjalid, masinad: s.masinad, lists: clinicLists(s.caseCatalog, s.materjalid ?? [], s.masinad ?? []) }
  listsCache.set(key, entry)
  return entry
}

/** Pure, memoised per saved catalog and columns, so a render loop gets the same object. */
export function caseListsOf(s: ListsSource): CaseCatalog {
  return cached(s).lists
}

/** The editor's lists (editorLists over caseListsOf), memoised the same way. */
export function editorCatalogOf(s: ListsSource): CaseCatalog {
  const c = cached(s)
  return (c.editor ??= editorLists(c.lists))
}

/** @deprecated 2.4.3: the stored catalog read safely, without the clinic's columns. Use caseListsOf. */
export function caseCatalogOf(s: Pick<WivoSettings, 'caseCatalog'>): CaseCatalog {
  return normaliseCatalog(s.caseCatalog)
}

/**
 * The settings with these case lists saved, and the columns to send: the
 * catalog (pricing), the shown materials and machines (materials, machines),
 * and where a material or machine was renamed, its prices and capsule mark
 * under the new name (material_prices, material_costs, pricing).
 */
export function withCaseLists(prev: WivoSettings, lists: CaseCatalog): { next: WivoSettings; columns: ClinicColumn[] } {
  const before = caseListsOf(prev)
  const stored = forStorage(lists)
  const columns: ClinicColumn[] = ['pricing', 'materials', 'machines']
  const renamed = <T extends { id: string }>(a: readonly T[], b: readonly T[], label: (e: T) => string): [string, string][] =>
    b.flatMap(e => {
      const was = a.find(x => x.id === e.id)
      return was && label(was) !== label(e) ? [[label(was), label(e)] as [string, string]] : []
    })
  const move = <V>(rec: Record<string, V>, pairs: [string, string][]): Record<string, V> | null => {
    let out: Record<string, V> | null = null
    for (const [from, to] of pairs) {
      if (rec[from] === undefined || rec[to] !== undefined) continue
      out ??= { ...rec }
      out[to] = out[from]
      delete out[from]
    }
    return out
  }
  const matPairs = renamed(before.materials, lists.materials, materialLabel)
  const machPairs = renamed(before.machines, lists.machines, MACHINE_OPS.label)
  let next: WivoSettings = { ...prev, caseCatalog: stored.caseCatalog, materjalid: stored.materials, masinad: stored.machines }
  const prices = move(prev.materialPrices, matPairs)
  if (prices) { next = { ...next, materialPrices: prices }; columns.push('material_prices') }
  const costs = move(prev.materialCosts, matPairs)
  if (costs) { next = { ...next, materialCosts: costs }; columns.push('material_costs') }
  if (machPairs.length > 0 && prev.kapslimasinad.some(k => machPairs.some(([from]) => from === k))) {
    next = { ...next, kapslimasinad: prev.kapslimasinad.map(k => machPairs.find(([from]) => from === k)?.[1] ?? k) }
  }
  if (machPairs.length > 0 && machPairs.some(([from]) => from === prev.defaultMachine)) {
    next = { ...next, defaultMachine: machPairs.find(([from]) => from === prev.defaultMachine)![1] }
  }
  return { next, columns }
}

/**
 * "Add to your list?" (a value typed under "Other..." in Add Job or Edit job,
 * 2.4.3), and Settings -> Materials / Machines' add: the value on the clinic's
 * list (shown again if it was hidden), saved. The entry's id and the lists
 * as saved, or null.
 */
export function addToCaseList(kind: ListKind, value: string, systemId?: string | null): { id: string; lists: CaseCatalog } | null {
  const out = addToList(caseListsOf(snapshot), kind, value, systemId)
  if (!out) return null
  saveCaseLists(out.lists)
  return out
}

/** The clinic's case lists saved, whole: locally at once, and the changed columns to the clinic (withCaseLists). */
export function saveCaseLists(lists: CaseCatalog): void {
  const { next, columns } = withCaseLists(snapshot, lists)
  persist(next, columns)
}

/**
 * The quote inputs, pulled out of settings into the plain shape `quoteJob`
 * takes. Every caller must build the book through THIS function: two callers
 * assembling it by hand is how the job form and the repricer drifted apart in
 * the first place.
 */
export function priceBookOf(s: WivoSettings = snapshot): PriceBook {
  return {
    workTypes: s.tooTuubid,
    materialPrices: s.materialPrices,
    hambaHind: s.hambaHind,
    kiirtooKordaja: s.kiirtooKordaja,
    designFee: s.designFee,
    mudeliHind: s.mudeliHind,
    options: s.tooValikud,
  }
}

/** Back-compat single number, used where the breakdown is not needed. */
export function workTypePrice(
  too: string | null | undefined,
  types: WorkType[],
  teeth = 0
): number | null {
  return workTypePriceFor(too, types, teeth)?.amount ?? null
}
