/**
 * What the patient sees of a plan (docs/PLAN-TREATMENT-PLAN.md 8.3, 8.6): the
 * options in the doctor's order, each with its plain-language lines, its
 * total, the monthly amount when the clinic's own instalments are on, and
 * "{doctor} recommends" where the doctor set it. Used by the options view, the
 * PDF and the `presented` snapshot, so all three say the same.
 *
 * Built from an allowlist: the output types have no field for who makes the
 * work, the lab note, the lab days or a changed price, so none can reach the
 * patient (4.3, Q8). The lines are the clinic's own patient words for each
 * treatment and material in the plan's language, plus the teeth; the title
 * and sub-line are the doctor's own words. Wivo adds no benefit, claim or
 * ranking: the options keep the order they are given in.
 */
import { teethLabel } from '../case/teeth'
import type { PlanLang, PlanNames, PublicService } from '../portal/publicService'
import type { PlanItemLike, PlanOptionLike, PlanSettings } from './types'
import { optionTotals } from './totals'
import { paymentSchedule } from './schedule'
import { nameIn, withDoctorTitle } from './wording'
import { pt } from './patientText'

type Names = PlanNames & { nimi?: string }

/** An item as the patient view reads it: the arithmetic's fields and the words. Nothing else is read. */
export interface PatientItemInput extends PlanItemLike {
  names: Names
  material_names: Names | null
  arch: 'upper' | 'lower' | 'both' | null
}

export interface PatientOptionInput extends PlanOptionLike {
  id: string
  label: string
  title: string | null
  subtitle: string | null
  doctor_recommends: boolean
  items: PatientItemInput[]
}

/** One option as the patient sees it. */
export interface PatientOptionView {
  id: string
  label: string
  /** The doctor's title, else "Option A". */
  heading: string
  /** The doctor's sub-line. */
  subtitle: string | null
  lines: string[]
  treatment: number
  discount: number
  total: number
  /** The clinic's own interest-free instalments, when on: the months and the amount the schedule will use. */
  monthly: { months: number; amount: number } | null
  /** "Dr. Kask recommends", only where the doctor set it. */
  recommends: string | null
}

export interface PatientViewContext {
  lang: PlanLang
  services: readonly PublicService[]
  settings: Pick<PlanSettings, 'planInstalments' | 'planPayAllDiscountPct'>
  /** The deposit the plan asks for (the plan's own, else the clinic's default). */
  deposit: number
  /** The plan's doctor, as the clinic writes the name. */
  doctorName: string | null
}

const serviceOf = (services: readonly PublicService[], id: string): PublicService | undefined => services.find(s => s.id === id)

/**
 * The patient's word for an item's treatment: the word copied onto the item
 * in this language, else the price list's current word in it, else the
 * clinic's own name (only after the doctor confirmed the missing list).
 */
export function treatmentWord(item: Pick<PatientItemInput, 'names' | 'service_id'>, services: readonly PublicService[], lang: PlanLang): string {
  const s = serviceOf(services, item.service_id)
  const fallback = item.names.nimi?.trim() || s?.nimi || item.service_id
  return nameIn(item.names, lang, nameIn(s?.raviplaan?.nimed, lang, fallback))
}

/** The patient's word for an item's material, as `treatmentWord`; null without a material. */
export function materialWord(item: Pick<PatientItemInput, 'material_names' | 'material_key' | 'service_id'>, services: readonly PublicService[], lang: PlanLang): string | null {
  if (!item.material_key) return null
  const m = serviceOf(services, item.service_id)?.raviplaan?.materjalid.find(x => x.key === item.material_key)
  const fallback = item.material_names?.nimi?.trim() || m?.nimi || ''
  const word = nameIn(item.material_names, lang, nameIn(m?.nimed, lang, fallback))
  return word || null
}

/** Whether the prices include VAT: every treatment does, none does, or some do (then each line says so). */
export function vatOf(options: readonly Pick<PatientOptionInput, 'items'>[], services: readonly PublicService[]): 'included' | 'added' | 'mixed' {
  const flags = new Set(options.flatMap(o => o.items).map(i => serviceOf(services, i.service_id)?.kmSisaldub !== false))
  if (flags.size > 1) return 'mixed'
  return flags.has(false) ? 'added' : 'included'
}

/** One plain-language line: "Crown 21, 22, zirconia"; "Denture, upper jaw"; "Whitening". */
export function patientLine(item: PatientItemInput, services: readonly PublicService[], lang: PlanLang, markVat = false): string {
  let line = treatmentWord(item, services, lang)
  if (item.teeth.length) line += ` ${teethLabel(item.teeth)}`
  if (item.arch) line += `, ${pt(lang, item.arch === 'upper' ? 'upperJaw' : item.arch === 'lower' ? 'lowerJaw' : 'bothJaws')}`
  const material = materialWord(item, services, lang)
  if (material) line += `, ${material}`
  if (markVat && serviceOf(services, item.service_id)?.kmSisaldub === false) line += ` (${pt(lang, 'vatAdded')})`
  return line
}

/** "Dr. Kask recommends" (the doctor's name always; "Your doctor" when the name is not known). */
export function recommendsText(lang: PlanLang, doctorName: string | null | undefined): string {
  const name = doctorName?.trim()
  return pt(lang, 'doctorRecommends', { doctor: name ? patientDoctor(lang, name) : pt(lang, 'theDoctor') })
}

/** "Dr. Kask" in the plan's language; a name that already has its title keeps it ("Dr.Meeme Luks", never "Dr. Dr.Meeme Luks"). */
export function patientDoctor(lang: PlanLang, name: string): string {
  return withDoctorTitle(name, n => pt(lang, 'doctor', { name: n }))
}

/** The options as the patient sees them, in the order given (the doctor's). */
export function patientOptions(options: readonly PatientOptionInput[], ctx: PatientViewContext): PatientOptionView[] {
  const markVat = vatOf(options, ctx.services) === 'mixed'
  return options.map(o => {
    const totals = optionTotals(o)
    const months = ctx.settings.planInstalments
    const monthly = months && months > 0 && totals.total > 0
      ? { months, amount: paymentSchedule(o, [], 'instalments', ctx.deposit, ctx.settings).rows.find(r => r.kind === 'instalment')?.amount ?? 0 }
      : null
    return {
      id: o.id,
      label: o.label,
      heading: o.title?.trim() || pt(ctx.lang, 'option', { label: o.label }),
      subtitle: o.subtitle?.trim() || null,
      lines: o.items.map(i => patientLine(i, ctx.services, ctx.lang, markVat)),
      treatment: totals.treatment,
      discount: totals.discount,
      total: totals.total,
      monthly: monthly && monthly.amount > 0 ? monthly : null,
      recommends: o.doctor_recommends ? recommendsText(ctx.lang, ctx.doctorName) : null,
    }
  })
}

/**
 * The clinic's names that have no patient word in this language (8.3): the
 * doctor sees "No Latvian name for: Crown, Zirconia" before presenting, and
 * the clinic's own name is shown only after confirming. Each name once, in
 * the order the items come.
 */
export function missingPatientNames(options: readonly Pick<PatientOptionInput, 'items'>[], services: readonly PublicService[], lang: PlanLang): string[] {
  const out: string[] = []
  const add = (name: string) => { if (name && !out.includes(name)) out.push(name) }
  for (const item of options.flatMap(o => o.items)) {
    const s = serviceOf(services, item.service_id)
    if (!item.names[lang]?.trim() && !s?.raviplaan?.nimed?.[lang]?.trim()) add(item.names.nimi?.trim() || s?.nimi || item.service_id)
    if (item.material_key) {
      const m = s?.raviplaan?.materjalid.find(x => x.key === item.material_key)
      if (!item.material_names?.[lang]?.trim() && !m?.nimed?.[lang]?.trim()) add(item.material_names?.nimi?.trim() || m?.nimi || item.material_key)
    }
  }
  return out
}

/**
 * What was shown, for the `presented` snapshot (5.7): the lines and totals in
 * the language shown, and how (the screen or the PDF). The database adds the
 * plan's rows and hashes the whole.
 */
export function shownForSnapshot(
  views: readonly PatientOptionView[], lang: PlanLang, via: 'screen' | 'pdf', deposit: number,
  /** The smile illustration shown with it (its face, e.g. female-65-tone3); null or absent: none. Recorded here only, never on the patient. */
  illustration?: { face: string } | null,
) {
  return {
    via,
    language: lang,
    deposit,
    ...(illustration ? { illustration } : {}),
    options: views.map(v => ({
      label: v.label, heading: v.heading, subtitle: v.subtitle, lines: v.lines,
      treatment: v.treatment, discount: v.discount, total: v.total, monthly: v.monthly, recommends: v.recommends,
    })),
  }
}
