/**
 * What a patient is told a service costs, and how long it takes.
 *
 * WHY NOT `quoteJob()`
 *   `quoteJob` answers "what does THIS JOB cost the clinic" and returns ONE
 *   number, from a `PriceBook` full of lab rates. This answers "what does THIS
 *   SERVICE cost a patient" and returns a RANGE. Routing the second through the
 *   first would mean faking every input — no teeth, no material, no rush flag —
 *   and, the real objection, putting a `PriceBook` in scope on the public path.
 *
 *   Keeping them apart means the public code CANNOT import margin. That is a
 *   stronger property than any amount of care, and it is why this file lives in
 *   `shared/portal/` and imports nothing from `shared/pricing/`.
 *
 * ONE IMPLEMENTATION, THREE CALLERS
 *   the edge function, the desktop preview in Seaded, and the tests. What the
 *   owner sees while editing is rendered by the same functions the website uses,
 *   so the two cannot drift.
 *
 * THE HONESTY RULE, INHERITED FROM `quoteJob`
 *   A service whose price cannot be stated is NOT PUBLISHED. It is never shown
 *   as "0 €". `publishProblems()` is this file's `Quote.unpriced`.
 *
 * THE `.ts` EXTENSION BELOW IS LOAD-BEARING — DO NOT "TIDY" IT AWAY
 *   Deno requires an extension on relative imports, and this file is imported by
 *   the Supabase edge function. The rest of `shared/` can stay extensionless
 *   because nothing outside the bundler imports it; `shared/portal/` cannot.
 *   Vite and `moduleResolution: "bundler"` accept the extension happily, so
 *   both worlds are satisfied by writing it.
 */
import type { PlanUnitKind, PlanWait, PublicPlanStep, PublicService } from './publicService.ts'

// The same as publicService's waitInDays and stepWait. Copied, not imported:
// only type imports may cross into this file (the Edge Function bundles it
// and the app's TypeScript refuses a value import ending in .ts).
// feedback.test.ts checks the two pairs agree.
const UNITS: readonly string[] = ['hours', 'days', 'weeks', 'months']
export function waitInDays(w: PlanWait | null | undefined): number {
  if (!w || !Number.isFinite(w.n) || w.n <= 0) return 0
  const n = Math.round(w.n)
  return w.unit === 'months' ? n * 30 : w.unit === 'weeks' ? n * 7 : w.unit === 'days' ? n : 0
}
export function stepWait(s: Pick<PublicPlanStep, 'ootaeg' | 'ootaegPaevad'>): PlanWait | null {
  if (s.ootaeg && Number.isFinite(s.ootaeg.n) && s.ootaeg.n > 0 && UNITS.includes(s.ootaeg.unit)) {
    return { n: Math.round(s.ootaeg.n), unit: s.ootaeg.unit }
  }
  const d = Number(s.ootaegPaevad)
  return Number.isFinite(d) && d > 0 ? { n: Math.round(d), unit: 'days' } : null
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Whole euros without cents, cents only where there are some; a non-breaking space between thousands and before the sign. */
function eurText(n: number): string {
  const v = round2(n)
  const [whole, cents] = v.toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return `${grouped}${cents === '00' ? '' : `.${cents}`}\u00a0€`
}

/** '1200–1900 €' or '450 €'. Formatted here so no caller invents its own. */
function formatRange(alates: number, kuni: number): string {
  const eur = (n: number) => `${round2(n).toFixed(2).replace(/\.00$/, '')} €`
  return alates === kuni ? eur(kuni) : `${eur(alates).replace(' €', '')}–${eur(kuni)}`
}

/** The website's word for one unit of a per-unit price (the website's language, Estonian). */
const UNIT_WORD: Partial<Record<PlanUnitKind, string>> = {
  tooth: 'hammas', implant: 'implantaat', bridge: 'sillalüli', arch: 'lõug',
}

/**
 * A service's ONE price (the service editor's "Price", 2026-12-04): what one
 * unit costs, priced per treatment, tooth, implant or span unit, with its
 * materials' own full prices and its volume tiers. The lowest and the
 * highest unit price; null when no price is set. Lists saved before it have
 * only the website's range (`hinnaAlates`–`hinnaKuni`) and, for a per-tooth
 * service, the calculator's price: those are read the same way.
 */
export function onePrice(s: PublicService): { unit: PlanUnitKind; lowest: number; highest: number } | null {
  const plan = s.raviplaan
  const calc = s.kalkulaator
  const base = plan?.hind !== undefined && Number.isFinite(plan.hind) && plan.hind > 0
    ? plan.hind
    : calc && Number.isFinite(calc.hambaHind) && calc.hambaHind > 0 ? calc.hambaHind : null
  const unit: PlanUnitKind = plan?.hind !== undefined && plan.hind > 0 ? plan.kind : calc && calc.hambaHind > 0 ? 'tooth' : plan?.kind ?? 'item'
  const prices = [
    ...(base !== null ? [base] : []),
    ...(base !== null ? (calc?.astmed ?? []).map(t => t.hind) : []),
    ...(plan?.materjalid ?? []).filter(m => !m.arhiivis).map(m => m.hind),
  ].filter(p => Number.isFinite(p) && p > 0)
  if (!prices.length) return null
  return { unit, lowest: round2(Math.min(...prices)), highest: round2(Math.max(...prices)) }
}

export interface PublicPrice {
  alates: number
  kuni: number
  kmSisaldub: boolean
  /** Pre-formatted, so the Framer component never does money formatting. */
  tekst: string
  markus?: string
  /** A per-unit price: the unit's word ("hammas"); absent: the price is for the treatment. */
  yhik?: string
}

/**
 * What the website says a service costs. A per-unit price is "alates 1 200 € /
 * hammas" (A5: never "1200–24000 €", the price of a whole mouth); a treatment
 * priced once is its price, or "alates" its lowest when its materials differ;
 * a list saved before the one price shows its range as before.
 */
export function publicPriceRange(s: PublicService): PublicPrice {
  const one = onePrice(s)
  const markus = s.hinnaMarkus?.trim() ? { markus: s.hinnaMarkus.trim() } : {}
  if (one && (s.raviplaan?.hind !== undefined || s.kalkulaator)) {
    const word = UNIT_WORD[one.unit]
    const tekst = word
      ? `alates ${eurText(one.lowest)} / ${word}`
      : one.lowest === one.highest ? eurText(one.lowest) : `alates ${eurText(one.lowest)}`
    return { alates: one.lowest, kuni: word ? one.lowest : one.highest, kmSisaldub: s.kmSisaldub, tekst, ...markus, ...(word ? { yhik: word } : {}) }
  }
  const alates = round2(s.hinnaAlates)
  const kuni = round2(s.hinnaKuni)
  return { alates, kuni, kmSisaldub: s.kmSisaldub, tekst: formatRange(alates, kuni), ...markus }
}

export interface PublicPlanSummary {
  /** Derived from the list, never stored — two facts drift, one does not. */
  visiite: number
  /** Total chair time across every visit, minutes. 0 when unstated. */
  toolisAegMin: number
  /**
   * What the site shows for elapsed time. The owner's own words when given;
   * otherwise a deliberately vague computed fallback, never "127 päeva".
   */
  kestusTekst: string
  sammud: { pealkiri: string; kirjeldus?: string; kestusMin?: number; ootaegTekst?: string }[]
}

/** "u 2 nädalat" / "u 4 kuud" — vague on purpose. A plan is not a promise. More than one visit is never "ühe visiidiga" (A4). */
function vagueDuration(days: number, visits = 1): string {
  if (days <= 0) return visits > 1 ? `${visits} visiidiga` : 'ühe visiidiga'
  if (days < 14) return `u ${days} päeva`
  if (days < 60) return `u ${Math.round(days / 7)} nädalat`
  return `u ${Math.round(days / 30)} kuud`
}

/** A wait as the website says it: "u 3 kuud pärast eelmist", "samal päeval" for hours. */
function waitText(w: PlanWait): string {
  if (w.unit === 'hours') return 'samal päeval'
  return `${vagueDuration(waitInDays(w))} pärast eelmist`
}

/**
 * The whole treatment's time in calendar days: the waits, and a working day
 * between visits that have none (the plan's split counts them the same way).
 */
export function totalDays(samm: PublicService['samm']): number {
  return (samm ?? []).reduce((n, x, i) => {
    if (i === 0) return n
    const w = stepWait(x)
    return n + (w ? waitInDays(w) : 1)
  }, 0)
}

export function publicPlanSummary(s: PublicService): PublicPlanSummary {
  const sammud = s.samm ?? []
  const waits = sammud.reduce((n, x) => n + waitInDays(stepWait(x)), 0)
  return {
    visiite: sammud.length,
    toolisAegMin: sammud.reduce((n, x) => n + (x.kestusMin ?? 0), 0),
    kestusTekst: s.kestusKokkuTekst?.trim() || vagueDuration(waits, sammud.length),
    sammud: sammud.map(x => {
      const w = stepWait(x)
      return {
        pealkiri: x.pealkiri,
        ...(x.kirjeldus?.trim() ? { kirjeldus: x.kirjeldus.trim() } : {}),
        ...(x.kestusMin ? { kestusMin: x.kestusMin } : {}),
        ...(w ? { ootaegTekst: waitText(w) } : {}),
      }
    }),
  }
}

/**
 * How long to book for. One answer, asked in one place.
 *
 * The service's own duration wins; the bookable plan step is the fallback for
 * treatments that were set up before the field existed, and for genuine
 * multi-visit plans where the length lives with the visit. 0 means the website
 * cannot offer a time at all — and refusing beats guessing a chair length.
 */
export function bookingDuration(s: Pick<PublicService, 'kestusMin' | 'samm' | 'broneeritavSamm'>): number {
  const own = Number(s.kestusMin)
  if (Number.isFinite(own) && own > 0) return Math.round(own)
  const step = Number(s.samm?.[s.broneeritavSamm]?.kestusMin)
  return Number.isFinite(step) && step > 0 ? Math.round(step) : 0
}

/** Why a service cannot go on the website yet, as codes the app translates (A6: the screen says the reason, not "1 issue"). */
export type PublishIssue = 'no_id' | 'no_name' | 'no_price' | 'range_inverted' | 'no_length' | 'bookable_missing'

export function publishIssues(s: PublicService): PublishIssue[] {
  const out: PublishIssue[] = []
  if (!s.id?.trim()) out.push('no_id')
  if (!s.nimi?.trim()) out.push('no_name')
  const one = onePrice(s)
  const hasOne = !!one && (s.raviplaan?.hind !== undefined || !!s.kalkulaator)
  if (!hasOne && !(s.hinnaAlates > 0)) out.push('no_price')
  if (!hasOne && s.hinnaAlates > 0 && s.hinnaKuni < s.hinnaAlates) out.push('range_inverted')
  // A treatment plan is NOT required. Most services are one visit — "Visiit,
  // 30 min, 200 €" is a complete offer. What IS required is a duration,
  // because that is what gets booked.
  if (bookingDuration(s) <= 0) out.push('no_length')
  if ((s.samm ?? []).length > 0 && (s.broneeritavSamm < 0 || s.broneeritavSamm >= s.samm.length)) out.push('bookable_missing')
  return out
}

/**
 * Why this service cannot go on the website yet. Empty = publishable. In the
 * website's language (the edge function's log and the old screen); the app
 * shows `publishIssues` in its own.
 *
 * The same discipline as `Quote.unpriced`: refuse to publish rather than publish
 * something wrong. A price of 0 is treated as "not set", because on a dental
 * price list it always is.
 */
export function publishProblems(s: PublicService): string[] {
  const name = s.nimi || 'Teenus'
  const words: Record<PublishIssue, string> = {
    no_id: 'Teenusel puudub tunnus.',
    no_name: 'Teenusel puudub nimi.',
    no_price: `${name}: hind puudub.`,
    range_inverted: `${name}: ülemine hind on alumisest väiksem.`,
    no_length: `${name}: visiidi kestus on määramata.`,
    bookable_missing: `${name}: broneeritav samm osutab olematule visiidile.`,
  }
  return publishIssues(s).map(i => words[i])
}

// ─── The public DTO ──────────────────────────────────────────────────────────

export interface PublicServiceDTO {
  id: string
  nimi: string
  luhikirjeldus?: string
  kategooria?: string
  hex?: string
  hind: PublicPrice
  plaan: PublicPlanSummary
  broneeritav: boolean
  kinnitus: 'puudub' | 'kood' | 'smart-id'
}

export interface PublicCatalogueDTO {
  clinic: { nimi: string; telefon?: string; email?: string }
  services: PublicServiceDTO[]
}

/**
 * The allowlist mapper — the second of three guards against leaking margin.
 *
 * Built field by field ON PURPOSE. A deny-list ("delete the cost fields") fails
 * open the moment someone adds a field; this fails closed. A new property on
 * `PublicService` is private until a human writes a line here.
 *
 * The FIRST guard is stronger and lives in the edge function: it selects only
 * `public_services` from `clinic_settings`, so `work_types`, `material_costs`
 * and `pricing` are never even fetched. The THIRD is `publicQuote.test.ts`.
 *
 * Unpublishable services are dropped silently rather than half-rendered — see
 * `publishProblems`. The desktop editor is where a human is told why.
 */
export function toPublicCatalogue(
  services: PublicService[],
  clinic: { nimi: string; telefon?: string | null; email?: string | null },
): PublicCatalogueDTO {
  const published = (services ?? [])
    .filter(s => s.avalik && publishProblems(s).length === 0)
    .sort((a, b) => a.jarjekord - b.jarjekord)

  return {
    clinic: {
      nimi: clinic.nimi,
      ...(clinic.telefon ? { telefon: clinic.telefon } : {}),
      ...(clinic.email ? { email: clinic.email } : {}),
    },
    services: published.map(s => ({
      id: s.id,
      nimi: s.nimi,
      ...(s.luhikirjeldus?.trim() ? { luhikirjeldus: s.luhikirjeldus.trim() } : {}),
      ...(s.kategooria?.trim() ? { kategooria: s.kategooria.trim() } : {}),
      ...(s.hex ? { hex: s.hex } : {}),
      hind: publicPriceRange(s),
      plaan: publicPlanSummary(s),
      broneeritav: !!s.dentasServiceId,
      kinnitus: s.kinnitus,
    })),
  }
}
