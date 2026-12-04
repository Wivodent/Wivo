/**
 * The words a plan uses (docs/PLAN-TREATMENT-PLAN.md 1 and 14): "treatment
 * plan", "builder", "price calculator". Never "generator", "AI", "suggested",
 * "recommended by Wivo", "best", in any language. "Doctor recommends" is the
 * one allowed form, and it always carries the doctor's name.
 *
 * And the patient's words for a treatment or a material: the clinic's own
 * name in the plan's language, else its `nimi`.
 */
import type { PlanLang, PlanNames } from '../portal/publicService'

/** What no plan text may say, in en, et, ru and lv (lower case, matched anywhere in a word). */
export const FORBIDDEN_PLAN_WORDS: readonly RegExp[] = [
  // en
  /generat/i, /\bAI\b/, /suggest/i, /recommended by wivo/i, /\bbest\b/i,
  // et: genereeri-, tehisintellekt, soovita- (but "arst soovitab" is the allowed form, checked below), parim
  /genereeri/i, /tehisintellekt/i, /\bTI\b/, /parim/i, /wivo soovita/i,
  // ru: генерир-, ИИ, искусственн- интеллект, предлага- / предложен- (suggest), лучш- (best), рекомендует wivo
  /генерир/i, /(^|[^\p{L}])ИИ(?!\p{L})/u, /искусственн/i, /предлага/i, /предложен/i, /лучш/i, /рекомендует wivo/i, /wivo рекоменд/i,
  // lv: ģenerē-, mākslīg- intelekt-, iesaka/ieteikt (suggest), labākais (best), wivo iesaka
  /ģenerē/i, /mākslīg/i, /ieteik/i, /labāk/i, /wivo iesak/i,
]

/** The forbidden words in a text, empty when it is clean. */
export function forbiddenWords(text: string): string[] {
  return FORBIDDEN_PLAN_WORDS.filter(re => re.test(text)).map(re => re.source)
}

/** The patient's word for a treatment or material in a language; the clinic's `nimi` when it gave none. */
export function nameIn(names: PlanNames | null | undefined, lang: PlanLang, fallback: string): string {
  const own = names?.[lang]?.trim()
  return own || fallback
}

/** The languages a name is missing in (the doctor is told before presenting, release 2). */
export function missingNames(names: PlanNames | null | undefined, langs: readonly PlanLang[]): PlanLang[] {
  return langs.filter(l => !names?.[l]?.trim())
}

/**
 * A name that already starts with a doctor's title ("Dr. Meeme Luks",
 * "Dr.Meeme Luks", "dr Kask", "Д-р Иванов", "врач Петров"): the title is not
 * added again, in any language. "Drew" is a name, not a title.
 */
const DOCTOR_TITLE = /^\s*(dr|doctor|doktor|dokter|д-р|др|доктор|врач)(\.|\s|$)/iu

export function hasDoctorTitle(name: string | null | undefined): boolean {
  return !!name && DOCTOR_TITLE.test(name)
}

/** The doctor's name with the title the language adds ("Dr. {name}"), unless the name already has one. */
export function withDoctorTitle(name: string, titled: (name: string) => string): string {
  const n = name.trim()
  return hasDoctorTitle(n) ? n : titled(n)
}
