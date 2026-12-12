/**
 * The patient-facing service catalogue.
 *
 * WHY THIS IS NOT `WorkType`
 *   `work_types` is the LABORATORY's catalogue and it cannot carry this job:
 *
 *   - Its ORDER is match order. `resolveWorkType()` walks the list and the first
 *     hit wins, which is why "Implantkroon" must sit above "Kroon". Reordering it
 *     to please a marketing page would recolour the calendar and reprice jobs.
 *   - It carries `kulud` — cost, i.e. margin. Keeping the public catalogue in a
 *     different column means the public query never names that column at all.
 *     A structural guarantee beats a filtering discipline.
 *   - The relationship is n:m. Whitening and hygiene involve no lab work; `IBT`
 *     and `Retainer` are lab vocabulary no patient shops for; "one implant" is a
 *     surgical visit plus a temporary plus an `Implantkroon`.
 *   - `WorkType.hind` is what the LAB charges the clinic. The patient price
 *     includes chair time and the clinic's margin. Two different numbers.
 *
 * WHY IT LIVES IN `shared/portal/` AND NOT `shared/pricing/`
 *   So that "the public surface never imports a PriceBook" is visible in the
 *   directory listing rather than only in a comment. Nothing in here may import
 *   from `../pricing/priceBook.ts`.
 *
 * The `shared/` contract applies: no dependencies at all. See shared/README.md.
 */

/** One visit in the GENERIC plan. Identical for every patient, always. */
export interface PublicPlanStep {
  pealkiri: string
  kirjeldus?: string
  /** Chair time for this visit. */
  kestusMin?: number
  /** Typical wait BEFORE this step — healing, lab turnaround. */
  ootaegPaevad?: number
  /** Which Dentas appointment type books this particular visit. */
  dentasService?: string

  // -- Treatment plans only (docs/PLAN-TREATMENT-PLAN.md 5.1). Never public:
  //    toPublicCatalogue copies none of them (publicQuote.test.ts checks).
  /** What happens at this step, for the plan's visit chips and visit type. */
  liik?: PlanStepKind
  /** The wait before it is the material's lab days plus its extra days (a fit after a scan), in working days. */
  ootabLaborit?: boolean
  /** The treatment's price is paid at this step. One per treatment; none marked = the last step. */
  arveldab?: boolean

  // -- The service editor's visits table (2026-12-04). Never public either.
  /** The clinic's own calendar visit type (clinic_settings.visit_types, by name): the type a booked plan visit gets. */
  tyyp?: string
  /** The wait before this step with its unit; `ootaegPaevad` is kept in step (in days) for older builds and the website. */
  ootaeg?: PlanWait
  /** The share of the treatment's price paid at this step, %. A treatment's steps add up to 100; none set: `arveldab` (100 % there). */
  tasuProtsent?: number
  /** This visit's lab work is made by a partner: its wait depends on the partner picked in the plan. */
  partnerilt?: boolean
}

/** A wait's unit: hours (a same-day print), days, weeks, months. */
export const WAIT_UNITS = ['hours', 'days', 'weeks', 'months'] as const
export type WaitUnit = (typeof WAIT_UNITS)[number]
export interface PlanWait { n: number; unit: WaitUnit }

/** A wait in calendar days, as the website and older builds read it (`ootaegPaevad`): hours are the same day. */
export function waitInDays(w: PlanWait | null | undefined): number {
  if (!w || !Number.isFinite(w.n) || w.n <= 0) return 0
  const n = Math.round(w.n)
  return w.unit === 'months' ? n * 30 : w.unit === 'weeks' ? n * 7 : w.unit === 'days' ? n : 0
}

/** A step's wait with its unit: its own, else its days (older lists), else none. */
export function stepWait(s: Pick<PublicPlanStep, 'ootaeg' | 'ootaegPaevad'>): PlanWait | null {
  if (s.ootaeg && Number.isFinite(s.ootaeg.n) && s.ootaeg.n > 0 && (WAIT_UNITS as readonly string[]).includes(s.ootaeg.unit)) {
    return { n: Math.round(s.ootaeg.n), unit: s.ootaeg.unit }
  }
  const d = Number(s.ootaegPaevad)
  return Number.isFinite(d) && d > 0 ? { n: Math.round(d), unit: 'days' } : null
}

// -- Treatment plans (docs/PLAN-TREATMENT-PLAN.md 5.1) --------------------------
//
// The clinic's own entries, and only those: Wivo ships no treatment, no step,
// no wait and no material. A new clinic's list has no plan part at all.

/** The languages a patient reads a plan in (the options view and the PDF). */
export const PLAN_LANGS = ['en', 'et', 'ru', 'lv'] as const
export type PlanLang = (typeof PLAN_LANGS)[number]
/** The patient's words in each language; a missing one falls back to `nimi`. */
export type PlanNames = Partial<Record<PlanLang, string>>

/**
 * What one unit of the price is: a tooth, a bridge (span) unit, a jaw, the
 * whole mouth once, once (a treatment), or an implant. The service editor
 * offers Treatment ('item'), Tooth, Implant and Span unit ('bridge'); a jaw
 * and the mouth stay readable for lists saved before.
 */
export const PLAN_UNIT_KINDS = ['tooth', 'bridge', 'arch', 'mouth', 'item', 'implant'] as const
export type PlanUnitKind = (typeof PLAN_UNIT_KINDS)[number]

/** How the mouth map draws a planned item: dashed outline, red cross, screw, dot, nothing. */
export const PLAN_MARKS = ['restoration', 'extraction', 'implant', 'surface', 'none'] as const
export type PlanMark = (typeof PLAN_MARKS)[number]

export const PLAN_STEP_KINDS = ['treatment', 'surgery', 'scan', 'fit', 'check', 'other'] as const
export type PlanStepKind = (typeof PLAN_STEP_KINDS)[number]

/** One material a treatment can be made in, with its patient price per unit. */
export interface PlanMaterial {
  /** Stable key: plan items keep it. */
  key: string
  nimi: string
  nimed?: PlanNames
  /** Patient price per unit of the treatment's `kind`. */
  hind: number
  teeb: 'in_house' | 'partner'
  /** The partner organisation (an active partnership, partner_orgs()). Never shown to a patient. */
  partnerOrg?: string
  /** Working days from the scan to "ready". */
  laboriPaevad: number
  /** The partner's transport and slack, shown as "+4 days". */
  lisaPaevad: number
  /** A shade is asked for. */
  toon: boolean
  /** Hidden from new plans, kept for old ones. */
  arhiivis?: boolean
}

/** A service's patient words in one language. */
export interface ServiceWords {
  nimi?: string
  kategooria?: string
  luhikirjeldus?: string
  hinnaMarkus?: string
}

/** A framework (a bar) the treatment can be made on, with its patient price (the plan builder's item). */
export interface PlanFramework {
  key: string
  nimi: string
  nimed?: PlanNames
  hind: number
  /** Priced once per bar (default), per implant under it, or per unit of its span. */
  yhik: 'bar' | 'implant' | 'span'
  arhiivis?: boolean
}

/** A service's part in treatment plans. Absent: not offered in plans. */
export interface PublicServicePlan {
  /** Offered in the builder's list. */
  pakutav: boolean
  kind: PlanUnitKind
  marks: PlanMark
  /** Add Job's kind of restoration (shared/case RESTORATIONS), for the map and the job made later. */
  restoration?: string
  /** The work type a job from this treatment gets (work types are keyed by name). */
  workType?: string
  /** The price per unit when there is no material and no calculator price. */
  hind?: number
  nimed?: PlanNames
  /** Empty: one price. */
  materjalid: PlanMaterial[]
  /** The frameworks (bars) it can be made on; empty or absent: none offered. */
  raamid?: PlanFramework[]
  /** The job a plan item makes (section 4 of the editor): Add Job's mouth-map style for it. */
  kaardiStiil?: 'restoration' | 'implant' | 'bridge'
  /** Whitening (smile illustration, 2026-12-04): the shade on a plan item is the target the natural teeth are drawn in. */
  valgendus?: boolean
}

/**
 * How much proof the booking demands before it is accepted.
 *
 * Default is `'puudub'` because Dentas takes a payment at booking time, and a
 * payment is a stronger filter than an identity check: proving who you are costs
 * an abuser nothing, paying costs them money. Raise it only for a service that
 * genuinely needs an isikukood before the patient arrives — which is data
 * minimisation, not caution.
 */
export type PublicConfirmation = 'puudub' | 'kood' | 'smart-id'

/**
 * Volume pricing for the patient calculator: six crowns cost less each than one.
 *
 * The SEMANTICS deliberately match `shared/pricing/workTypes.ts` `tierFor` —
 * highest `alates` at or below the quantity wins — but the type is redeclared
 * here rather than imported. `shared/portal/` must not reach into the lab price
 * book: that separation is what keeps the clinic's margin out of a file the
 * public surface imports, and it is worth one duplicated four-line interface.
 */
export interface PublicPriceTier {
  /** From this many teeth onward. */
  alates: number
  /** Price PER TOOTH at that quantity. Patient price. */
  hind: number
}

/** One thing the patient can add on: a shade, a material, a guarantee. */
export interface PublicAddOn {
  id: string
  nimi: string
  /** Added ONCE per job, not per tooth, unless `hambaKohta`. */
  hind: number
  hambaKohta?: boolean
  kirjeldus?: string
}

export interface PublicCalculatorPricing {
  /** Patient price for ONE tooth. VAT included per the service's kmSisaldub. */
  hambaHind: number
  astmed?: PublicPriceTier[]
  lisad?: PublicAddOn[]
  /**
   * Most teeth this service can be calculated for. Above it the calculator
   * stops giving a number and says to get in touch — a full-arch case is not
   * something a website should price, and a calculator that confidently prices
   * 28 crowns is worse than one that admits its limit.
   */
  maxHambaid?: number
}

export interface PublicService {
  /**
   * Stable slug — the URL key, and the join key to Dentas.
   *
   * Never regenerated from `nimi`. Renaming a service for the website must not
   * silently orphan every booking that referenced it.
   */
  id: string
  /** Patient vocabulary: "Hambaimplantaat (üks hammas)", not "Implantkroon". */
  nimi: string
  luhikirjeldus?: string
  kategooria?: string
  /** Lets the existing coloured-row settings editor be reused unchanged. */
  hex?: string

  /** Published. `false` = draft, invisible to the website. */
  avalik: boolean
  /** Display order — deliberately NOT `work_types`' match order. */
  jarjekord: number

  // ── Price, always a range ────────────────────────────────────────────────
  hinnaAlates: number
  hinnaKuni: number
  /**
   * Recorded as a fact rather than left to habit. Estonian consumer pricing
   * shows what the consumer pays, so this should normally be true — but a page
   * that is wrong about it is a complaint, so it is stored, not assumed.
   */
  kmSisaldub: boolean
  hinnaMarkus?: string

  // ── The generic treatment plan ───────────────────────────────────────────
  samm: PublicPlanStep[]
  /**
   * Free text on purpose: "u 4 kuud".
   *
   * Summing `ootaegPaevad` gives "127 päeva", which is false precision on a
   * marketing page. The desktop preview OFFERS the computed figure; the owner
   * writes what actually goes on the site.
   */
  kestusKokkuTekst?: string
  /**
   * How long the booked appointment takes, minutes. THE booking duration.
   *
   * On the service itself because most services are one visit: "Visiit — 30
   * min" should not require inventing a treatment plan, naming a step and
   * marking it bookable just to say thirty. That was the original design and it
   * was wrong — the common case paid for the rare one.
   *
   * A multi-visit treatment can still take its duration from the bookable plan
   * step; `bookingDuration()` prefers this field and falls back to that, so
   * both ways keep working and only one of them has to be filled in.
   */
  kestusMin?: number

  /** 0-based index into `samm` — which visit the website actually books. */
  broneeritavSamm: number
  dentasServiceId?: string

  /**
   * Per-tooth pricing, for the website calculator. Absent = this service is
   * quoted as a RANGE only and the calculator will not offer it.
   *
   * Optional on purpose. "Hügieen" has one price and nothing to calculate;
   * "Kroon" is priced per tooth and is exactly what a patient wants to add up
   * before they ring anybody. Forcing every service to be calculable would mean
   * inventing per-tooth prices for services that do not have them.
   */
  kalkulaator?: PublicCalculatorPricing

  // ── Tiered friction ──────────────────────────────────────────────────────
  kinnitus: PublicConfirmation

  /**
   * The patient's words in the other languages (the service editor's ET / EN /
   * RU / LV tabs): `nimi`, `kategooria`, `luhikirjeldus` and `hinnaMarkus`
   * above are the clinic's own language. Plans read the name from here first.
   */
  keeled?: Partial<Record<PlanLang, ServiceWords>>

  /**
   * INTERNAL ONLY. Never serialised outward.
   *
   * Nested under one key so the allowlist mapper has exactly one thing to not
   * reach into, rather than a scattering of fields someone must remember.
   */
  sisemine?: {
    /** `WorkType.nimi` values, for the desktop sanity check only. */
    labWorkTypes?: string[]
    markus?: string
  }

  /**
   * INTERNAL. The service's part in treatment plans (docs/PLAN-TREATMENT-PLAN.md
   * 5.1): never public. The allowlist mapper copies nothing from it, and
   * patient_price_list() (sql/174) gives it to treatment_plans.read holders.
   */
  raviplaan?: PublicServicePlan
}

/** A brand-new service, ready for the settings editor to fill in. */
export function emptyPublicService(id: string, jarjekord: number): PublicService {
  return {
    id,
    nimi: '',
    avalik: false,          // never publish by accident
    jarjekord,
    hinnaAlates: 0,
    hinnaKuni: 0,
    kmSisaldub: true,
    samm: [],
    // 30 minutes: the length of an ordinary appointment, and a number the owner
    // will correct rather than one they must discover they need to supply.
    kestusMin: 30,
    broneeritavSamm: 0,
    kinnitus: 'puudub',
  }
}

/**
 * A URL- and Dentas-safe slug.
 *
 * Estonian letters are folded rather than dropped: "Hügieen" must not become
 * "hgieen". Called only when CREATING a service — never on rename, see `id`.
 */
export function slugify(nimi: string): string {
  const map: Record<string, string> = {
    'ä': 'a', 'ö': 'o', 'ü': 'u', 'õ': 'o', 'š': 's', 'ž': 'z',
    'Ä': 'a', 'Ö': 'o', 'Ü': 'u', 'Õ': 'o', 'Š': 's', 'Ž': 'z',
  }
  return nimi
    .trim()
    .toLowerCase()
    .split('')
    .map(c => map[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
