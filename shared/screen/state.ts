/**
 * What a second screen shows (test finding T2, sql/202): the PC builds it
 * from what Present mode shows, the device checks it before showing anything.
 *
 * The options as the patient reads them (PatientOptionView, which has no
 * field for anything internal), each with its mouth map (the PDF's SVG,
 * shown as a picture, never as markup) and its smile illustration (a PNG
 * data URL), the deposit, the prices' date and the plan's language. No
 * patient name, no other patient data: the screen greets nobody.
 *
 * The device trusts nothing it receives: `parseScreenState` keeps only the
 * fields below, with their types and lengths, or refuses the whole state.
 */
import { PLAN_LANGS, type PlanLang } from '../portal/publicService'
import type { PatientOptionView } from '../plan/patientView'

export interface ScreenOption {
  id: string
  label: string
  heading: string
  subtitle: string | null
  lines: string[]
  total: number
  discount: number
  monthly: { months: number; amount: number } | null
  recommends: string | null
  /** The mouth map, an SVG document (mouthMapSvg); shown only as an <img>. */
  map: string | null
  /** The smile illustration, a PNG data URL with its label stamped in; null when not shown. */
  smile: string | null
}

export interface ScreenState {
  v: 1
  lang: PlanLang
  /** The doctor's name, for "Your options · Dr. Kask" and "{doctor} recommends" (already in the options). */
  doctor: string | null
  options: ScreenOption[]
  deposit: number
  validUntil: string | null
  /** The plan's chosen option, as the PC has it. */
  chosenId: string | null
  /** The PC's page theme (Navy, Foam, Lagoon), so the device looks the same; null: Navy. */
  theme: ScreenTheme | null
}

/** The page themes a second screen may take (the desktop's lib/themeTokens PAGE_THEMES). */
export const SCREEN_THEMES = ['contrast', 'foam', 'lagoon'] as const
export type ScreenTheme = (typeof SCREEN_THEMES)[number]

export interface ScreenStateInput {
  lang: PlanLang
  doctor: string | null
  views: readonly PatientOptionView[]
  maps: readonly (string | null)[]
  smiles: readonly (string | null)[]
  deposit: number
  validUntil: string | null
  chosenId: string | null
  theme: string | null
}

const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY = /^\d{4}-\d{2}-\d{2}$/
const MAX_MAP = 400_000
const MAX_SMILE = 900_000

export function screenStateOf(i: ScreenStateInput): ScreenState {
  return {
    v: 1,
    lang: i.lang,
    doctor: i.doctor,
    options: i.views.map((v, n) => ({
      id: v.id, label: v.label, heading: v.heading, subtitle: v.subtitle, lines: [...v.lines],
      total: v.total, discount: v.discount, monthly: v.monthly, recommends: v.recommends,
      map: i.maps[n] ?? null, smile: i.smiles[n] ?? null,
    })),
    deposit: i.deposit,
    validUntil: i.validUntil,
    chosenId: i.chosenId,
    theme: SCREEN_THEMES.includes(i.theme as ScreenTheme) ? i.theme as ScreenTheme : null,
  }
}

const str = (x: unknown, max: number): string | null => (typeof x === 'string' && x.length <= max ? x : null)
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)

function parseOption(x: unknown): ScreenOption | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const id = str(o.id, 36)
  const label = str(o.label, 2)
  const heading = str(o.heading, 200)
  const total = num(o.total)
  const discount = num(o.discount)
  if (!id || !UUID.test(id) || !label || !/^[A-D]$/.test(label) || heading === null || total === null || discount === null) return null
  if (!Array.isArray(o.lines) || o.lines.length > 60) return null
  const lines = o.lines.map(l => str(l, 400))
  if (lines.some(l => l === null)) return null
  let monthly: ScreenOption['monthly'] = null
  if (o.monthly != null) {
    const m = o.monthly as Record<string, unknown>
    const months = num(m.months)
    const amount = num(m.amount)
    if (months === null || amount === null) return null
    monthly = { months, amount }
  }
  const map = typeof o.map === 'string' && o.map.length <= MAX_MAP && /^<svg[\s>]/.test(o.map) ? o.map : null
  const smile = typeof o.smile === 'string' && o.smile.length <= MAX_SMILE && PNG.test(o.smile) ? o.smile : null
  return {
    id: id.toLowerCase(), label, heading, subtitle: str(o.subtitle, 300), lines: lines as string[],
    total, discount, monthly, recommends: str(o.recommends, 200), map, smile,
  }
}

/** The state as the device may show it, or null: anything unexpected refuses the whole of it. */
export function parseScreenState(x: unknown): ScreenState | null {
  if (!x || typeof x !== 'object') return null
  const s = x as Record<string, unknown>
  if (s.v !== 1 || !PLAN_LANGS.includes(s.lang as PlanLang)) return null
  if (!Array.isArray(s.options) || s.options.length < 1 || s.options.length > 4) return null
  const options = s.options.map(parseOption)
  if (options.some(o => !o)) return null
  const deposit = num(s.deposit)
  if (deposit === null) return null
  const until = str(s.validUntil, 10)
  const chosen = str(s.chosenId, 36)
  return {
    v: 1,
    lang: s.lang as PlanLang,
    doctor: str(s.doctor, 200),
    options: options as ScreenOption[],
    deposit,
    validUntil: until && DAY.test(until) ? until : null,
    chosenId: chosen && UUID.test(chosen) ? chosen.toLowerCase() : null,
    theme: SCREEN_THEMES.includes(s.theme as ScreenTheme) ? s.theme as ScreenTheme : null,
  }
}

/** An SVG map as a picture's address: the browser draws it with no script and no outside request. */
export const svgPicture = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** The token in a QR code's address: 64 hex characters, in the fragment (never sent to the web server). */
export const SCREEN_TOKEN = /^[0-9a-f]{64}$/

/** The address the QR code opens: the clinic's web app, /screen, the token after #. */
export function screenUrl(webApp: string, token: string): string {
  return `${webApp.replace(/\/+$/, '')}/screen#${token}`
}

/** The token from the page's fragment, or null. */
export function screenTokenOf(hash: string): string | null {
  const t = hash.replace(/^#/, '').trim().toLowerCase()
  return SCREEN_TOKEN.test(t) ? t : null
}
