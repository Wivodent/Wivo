/**
 * Settings -> Patient price list -> one service (Kevin's test feedback B,
 * 2026-12-04): the editor's arithmetic and bookkeeping, without React.
 *
 * The editor shows each fact once (one price, one booking length, the
 * patient's words per language). Older builds and the website read the older
 * copies of those facts, so every change goes through `inStep`, which keeps
 * them equal:
 *
 * - the top-level `nimi`, `kategooria`, `luhikirjeldus`, `hinnaMarkus` are
 *   the clinic's default language's words (`keeled[lang]`), and
 *   `raviplaan.nimed[lang]` is `keeled[lang].nimi`;
 * - `hinnaAlates` / `hinnaKuni` are the one price's lowest and highest
 *   (`onePrice`), and `kalkulaator.hambaHind` is the price;
 * - the booking length is visit 1's (`kestusMin = samm[0].kestusMin`,
 *   `broneeritavSamm = 0`);
 * - a step's `ootaegPaevad` is its wait in days, and `arveldab` marks the
 *   step paying the largest share, for builds before "Paid here %".
 *
 * Arithmetic only: no wait, visit or price is ever suggested. The doctor
 * decides the treatment; this adds up the clinic's own prices and times.
 */
import {
  stepWait, waitInDays, type PlanLang, type PlanUnitKind, type PublicPlanStep, type PublicService,
  type PublicServicePlan, type ServiceWords,
} from '@shared/portal/publicService'
import { onePrice, publishIssues, type PublishIssue } from '@shared/portal/publicQuote'
import {
  optionTotals, payPctsOf, paymentSchedule, qtyFor, splitIntoVisits, unitPriceFor,
  type OptionTotals, type PaymentSchedule, type PlanSettings, type PlanVisitDraft,
} from '@shared/plan'

/** The editor's language tabs, in the order the clinic reads them. */
export const EDITOR_LANGS: readonly PlanLang[] = ['et', 'en', 'ru', 'lv']

/** The price units the editor offers; a saved jaw or whole mouth stays offered for that service only. */
export const EDITOR_UNITS: readonly PlanUnitKind[] = ['item', 'tooth', 'implant', 'bridge']

/** Units priced per counted thing: the preview's example count applies to them. */
export const COUNTED_UNITS: readonly PlanUnitKind[] = ['tooth', 'implant', 'bridge']

export type WordField = keyof ServiceWords
const WORD_FIELDS: readonly WordField[] = ['nimi', 'kategooria', 'luhikirjeldus', 'hinnaMarkus']

const clean = (w: ServiceWords): ServiceWords =>
  Object.fromEntries(WORD_FIELDS.filter(f => w[f]?.trim()).map(f => [f, w[f]])) as ServiceWords

/**
 * A language's words as the editor shows them: its own entry; else, for the
 * clinic's language, the top-level words; else the plan's name in it.
 */
export function wordsOf(s: PublicService, lang: PlanLang, def: PlanLang): ServiceWords {
  const own = s.keeled?.[lang]
  if (own) return own
  if (lang === def) {
    return clean({ nimi: s.nimi, kategooria: s.kategooria, luhikirjeldus: s.luhikirjeldus, hinnaMarkus: s.hinnaMarkus })
  }
  const planName = s.raviplaan?.nimed?.[lang]
  return planName?.trim() ? { nimi: planName } : {}
}

/** The patch that sets one word in one language (the clinic's language's entry is made first, from what is shown). */
export function setWord(s: PublicService, lang: PlanLang, def: PlanLang, field: WordField, value: string): Partial<PublicService> {
  const keeled = { ...(s.keeled ?? {}) }
  if (!keeled[def]) keeled[def] = wordsOf(s, def, def)
  keeled[lang] = clean({ ...wordsOf(s, lang, def), [field]: value })
  return { keeled }
}

/**
 * The languages whose name is empty (the tab's dot; "Before saving"): only
 * the clinic's own and its patients' languages (Q44, change 3, Kevin
 * 2026-12-04). No list given: the clinic's own only.
 */
export function langsWithoutName(s: PublicService, def: PlanLang, patientLangs: readonly PlanLang[] = [def]): PlanLang[] {
  return EDITOR_LANGS.filter(l => (l === def || patientLangs.includes(l)) && !wordsOf(s, l, def).nimi?.trim())
}

/** The plan part, made when a price or lab field is first set: not offered in the builder until switched on. */
export function planOf(s: PublicService): PublicServicePlan {
  if (s.raviplaan) return s.raviplaan
  const perTooth = !!s.kalkulaator
  return { pakutav: false, kind: perTooth ? 'tooth' : 'item', marks: perTooth ? 'restoration' : 'none', materjalid: [] }
}

/** The one price as the editor shows it: the plan's price, else a list's calculator price; undefined: none yet. */
export function priceOf(s: PublicService): number | undefined {
  const own = s.raviplaan?.hind
  if (own !== undefined && Number.isFinite(own)) return own
  const calc = s.kalkulaator?.hambaHind
  return calc !== undefined && Number.isFinite(calc) && calc > 0 ? calc : undefined
}

/** What one unit of the price is, as the editor shows it. */
export function unitOf(s: PublicService): PlanUnitKind {
  return s.raviplaan?.kind ?? (s.kalkulaator ? 'tooth' : 'item')
}

/** The units offered for this service: the four, and a saved jaw or whole mouth. */
export function unitsFor(s: PublicService): PlanUnitKind[] {
  const k = s.raviplaan?.kind
  return k && !EDITOR_UNITS.includes(k) ? [...EDITOR_UNITS, k] : [...EDITOR_UNITS]
}

/** Each visit's "Paid here" share, % (the clinic's own, else 100 % where it bills). */
export const payShares = (samm: readonly PublicPlanStep[]): number[] => (samm.length ? payPctsOf(samm) : [])

/** The shares add up to: shown live under the column. */
export const paySum = (samm: readonly PublicPlanStep[]): number =>
  Math.round(payShares(samm).reduce((a, b) => a + b, 0) * 100) / 100

/** The steps with one share changed: every share is written out first, so the column reads as it was shown. */
export function setPayShare(samm: readonly PublicPlanStep[], i: number, pct: number | undefined): PublicPlanStep[] {
  const shares = payShares(samm)
  return samm.map((x, n) => ({ ...x, tasuProtsent: n === i ? (pct === undefined ? 0 : Math.min(Math.max(pct, 0), 100)) : shares[n] }))
}

/** "Put the rest on the last visit": the shares made to add up to 100 (arithmetic only). */
export function restOnLast(samm: readonly PublicPlanStep[]): PublicPlanStep[] {
  if (!samm.length) return []
  const shares = payShares(samm)
  const before = shares.slice(0, -1).reduce((a, b) => a + b, 0)
  if (before > 100) return samm.map((x, n) => ({ ...x, tasuProtsent: n === samm.length - 1 ? 100 : 0 }))
  return samm.map((x, n) => ({ ...x, tasuProtsent: n === samm.length - 1 ? Math.round((100 - before) * 100) / 100 : shares[n] }))
}

/** The service with every older copy of a fact equal to the one the editor shows (see the file's comment). */
export function inStep(s: PublicService, def: PlanLang): PublicService {
  let out: PublicService = { ...s }

  // Words: the clinic's language at the top level; the plan's names from the tabs.
  const own = out.keeled?.[def]
  if (own) {
    out = {
      ...out,
      nimi: own.nimi ?? '',
      kategooria: own.kategooria || undefined,
      luhikirjeldus: own.luhikirjeldus || undefined,
      hinnaMarkus: own.hinnaMarkus || undefined,
    }
  }
  if (out.raviplaan && out.keeled) {
    const nimed = { ...(out.raviplaan.nimed ?? {}) }
    for (const l of EDITOR_LANGS) {
      const w = out.keeled[l]
      if (!w) continue
      if (w.nimi?.trim()) nimed[l] = w.nimi
      else delete nimed[l]
    }
    out = { ...out, raviplaan: { ...out.raviplaan, nimed: Object.keys(nimed).length ? nimed : undefined } }
  }

  // Price: the calculator's price is the price; the website's range is the one price's lowest and highest.
  const hind = out.raviplaan?.hind
  if (out.kalkulaator && hind !== undefined && Number.isFinite(hind) && hind > 0 && out.kalkulaator.hambaHind !== hind) {
    out = { ...out, kalkulaator: { ...out.kalkulaator, hambaHind: hind } }
  }
  const one = onePrice(out)
  if (one) out = { ...out, hinnaAlates: one.lowest, hinnaKuni: one.highest }

  // Visits: days kept with each unit's wait; the largest share bills for older builds; visit 1 is booked.
  if (out.samm.length > 0) {
    let samm = out.samm.map(x => {
      if (!x.ootaeg) return x
      const days = waitInDays(stepWait(x))
      return { ...x, ootaegPaevad: days > 0 ? days : undefined }
    })
    if (samm.some(x => typeof x.tasuProtsent === 'number')) {
      const shares = payPctsOf(samm)
      const top = shares.indexOf(Math.max(...shares))
      samm = samm.map((x, n) => ({ ...x, arveldab: n === top && shares[n] > 0 ? true : undefined }))
    }
    out = { ...out, samm, kestusMin: samm[0].kestusMin, broneeritavSamm: 0 }
  }
  return out
}

/** One thing to settle before the service is complete, as the "Before saving" column lists it. */
export type EditorCheck =
  | { code: PublishIssue }
  | { code: 'pay_sum'; sum: number }
  | { code: 'lang_name'; langs: PlanLang[] }
  | { code: 'lab_work_type' }

export function editorChecks(s: PublicService, def: PlanLang, patientLangs: readonly PlanLang[] = [def]): EditorCheck[] {
  const out: EditorCheck[] = publishIssues(s).map(code => ({ code }))
  if (s.samm.length > 1 && s.samm.some(x => typeof x.tasuProtsent === 'number')) {
    const sum = paySum(s.samm)
    if (sum !== 100) out.push({ code: 'pay_sum', sum })
  }
  const missing = langsWithoutName(s, def, patientLangs).filter(l => l !== def || !out.some(c => c.code === 'no_name'))
  if (missing.length) out.push({ code: 'lang_name', langs: missing })
  if (s.samm.some(x => x.ootabLaborit) && !s.raviplaan?.workType) out.push({ code: 'lab_work_type' })
  return out
}

/** The visit whose end the job is made at: the last visit before the first one that waits for the lab (0-based), or null. */
export function jobVisitOf(samm: readonly PublicPlanStep[]): number | null {
  const first = samm.findIndex(x => x.ootabLaborit)
  return first > 0 ? first - 1 : null
}

const FDI = [11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48]

export interface PlanPreview {
  qty: number
  unitPrice: number
  totals: OptionTotals
  visits: PlanVisitDraft[]
  schedule: PaymentSchedule
}

/**
 * The service alone in an example option: its total and what is paid at each
 * visit with the clinic's deposit and starting discount, through the plan's
 * own split and schedule. Null when it has no price yet.
 */
export function planPreview(
  s: PublicService,
  settings: PlanSettings,
  count: number,
  materialKey: string | null,
  start: string,
): PlanPreview | null {
  const kind = unitOf(s)
  const teeth = FDI.slice(0, COUNTED_UNITS.includes(kind) ? Math.min(Math.max(Math.round(count) || 1, 1), FDI.length) : 1)
  const qty = qtyFor(kind, teeth)
  const unitPrice = unitPriceFor(s, materialKey, qty)
  if (unitPrice === null || !(unitPrice > 0)) return null
  const m = materialKey ? s.raviplaan?.materjalid.find(x => x.key === materialKey) : undefined
  const item = {
    id: 'example', service_id: s.id, teeth, material_key: m ? m.key : null,
    lab_days: m?.laboriPaevad ?? 0, extra_days: m?.lisaPaevad ?? 0,
    unit_price: unitPrice, qty, price_override: null,
    made_by: m?.teeb ?? null, partner_org: m?.partnerOrg ?? null,
  }
  const option = { discount_pct: settings.planDiscountPct > 0 ? settings.planDiscountPct : null, discount_amount: null, items: [item] }
  const visits = splitIntoVisits([item], [s], settings, start)
  return { qty, unitPrice, totals: optionTotals(option), visits, schedule: paymentSchedule(option, visits, 'per_visit', settings.planDeposit, settings) }
}

/** A whole treatment's time, rounded as the website rounds it: none, days, weeks or months. */
export function roughTime(days: number): { unit: 'none' | 'day' | 'days' | 'weeks' | 'months'; n: number } {
  if (days <= 0) return { unit: 'none', n: 0 }
  if (days === 1) return { unit: 'day', n: 1 }
  if (days < 14) return { unit: 'days', n: days }
  if (days < 60) return { unit: 'weeks', n: Math.round(days / 7) }
  return { unit: 'months', n: Math.round(days / 30) }
}
