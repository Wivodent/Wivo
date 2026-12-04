/**
 * Smile preview v1 (Kevin, 2026-12-04): the illustrated face the teeth are
 * drawn in. 36 illustrations: women and men, under 50 and 50+, six skin
 * tones, men also with a short beard.
 *
 * The default comes from the patient's sex and age (under 50 / 50+); with no
 * sex (or "other") or no birth date the doctor picks. The doctor picks the
 * skin tone and the beard with one click; the default tone is the middle one.
 *
 * GDPR: a skin tone chosen to look like a patient can reveal ethnic origin
 * (Art. 9). The face is NEVER stored on the patient, never searched, counted
 * or sent to a partner: it is kept only in the plan's presentation settings
 * and in the presented snapshot (docs/PLAN-SMILE-PREVIEW.md 11).
 */

export const FACE_TONES = [1, 2, 3, 4, 5, 6] as const
export type FaceTone = (typeof FACE_TONES)[number]
export type FaceSex = 'female' | 'male'
/** The age band: the illustration of under 50 (40) or of 50+ (65). */
export type FaceAge = 40 | 65

export interface SmileFace {
  sex: FaceSex
  age: FaceAge
  tone: FaceTone
  /** Men only. */
  beard: boolean
}

export const DEFAULT_TONE: FaceTone = 3

/** As far as the patient's data goes: the sex and the age band, each null when the doctor must pick. */
export interface FaceDefault { sex: FaceSex | null; age: FaceAge | null }

/** Whole years between a birth date and a day (YYYY-MM-DD); null when either is missing or wrong. */
export function ageOn(birth: string | null | undefined, day: string): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(birth ?? '')
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(day)
  if (!b || !d) return null
  const years = Number(d[1]) - Number(b[1]) - (d[2] + d[3] < b[2] + b[3] ? 1 : 0)
  return years >= 0 && years < 130 ? years : null
}

export function faceDefault(patient: { sex?: string | null; synniaeg?: string | null }, day: string): FaceDefault {
  const sex = patient.sex === 'female' || patient.sex === 'male' ? patient.sex : null
  const age = ageOn(patient.synniaeg, day)
  return { sex, age: age === null ? null : age < 50 ? 40 : 65 }
}

/** The face the picture uses: the doctor's choice, else the default; null while sex or age is unknown. */
export function faceOf(choice: Partial<SmileFace> | null | undefined, def: FaceDefault): SmileFace | null {
  const sex = choice?.sex ?? def.sex
  const age = choice?.age ?? def.age
  if (!sex || !age) return null
  const tone = choice?.tone && (FACE_TONES as readonly number[]).includes(choice.tone) ? choice.tone : DEFAULT_TONE
  return { sex, age, tone, beard: sex === 'male' && !!choice?.beard }
}

/** The illustration's file name: female-40-tone3, male-65-tone5-beard. */
export function faceName(f: SmileFace): string {
  return `${f.sex}-${f.age}-tone${f.tone}${f.sex === 'male' && f.beard ? '-beard' : ''}`
}

/** A stored choice read back: only known values, anything else dropped. */
export function parseFace(v: unknown): Partial<SmileFace> {
  if (!v || typeof v !== 'object') return {}
  const o = v as Record<string, unknown>
  const out: Partial<SmileFace> = {}
  if (o.sex === 'female' || o.sex === 'male') out.sex = o.sex
  if (o.age === 40 || o.age === 65) out.age = o.age
  if (typeof o.tone === 'number' && (FACE_TONES as readonly number[]).includes(o.tone)) out.tone = o.tone as FaceTone
  if (typeof o.beard === 'boolean') out.beard = o.beard
  return out
}
