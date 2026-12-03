/**
 * The patient's mouth today (the board PatientMouth, Kevin 2026-12-01): one
 * case built from every job the patient has, for the same mouth map Add Job
 * and the job page draw.
 *
 * - For each tooth the latest job's work wins (by the day it came in, then
 *   when it was made): a 2026 bridge over 21 replaces the 2019 crown there.
 * - Appliances (a guard, a tray, a wax-up) lie over teeth and take none.
 * - A shared framework (a bar, docs/PLAN-FRAMEWORK.md) lies under its items
 *   and takes none either: it is drawn as a line under the teeth its items
 *   still show, in the colour of its first item, and only while one does.
 * - A job not finished yet is "in production": its work is drawn in the
 *   planned colour.
 * - Teeth missing in a job's case (case_meta) are missing until later work
 *   is made on them.
 * - A hand mark (patient_teeth) always wins, as on the old chart: missing makes the
 *   tooth missing, healthy clears it, treated ("Ravi olemas": work made
 *   elsewhere) shows it as treated.
 *
 * - A tooth history entry with a state (sql/184: "Crown, metal-ceramic ·
 *   2019 · imported", or "missing") takes its tooth from its day on, as a
 *   job would; a later job wins it back. Its newest correction counts; a
 *   struck one counts for nothing.
 *
 * mouthOn(date, …) is the same map as it was on a day (the time slider,
 * docs/PLAN-PATIENT-CARD.md 8): only jobs received by then (finished only
 * if they were finished by then), history entries dated by then, and hand
 * marks set by then (a mark's last change, patient_teeth.updated_at: when
 * it was set before, Wivo does not know).
 *
 * Only what was made and what was marked: nothing here recommends a
 * treatment (Wivo is not a medical device).
 */
import {
  OVERLAY, UNDER, barIds, caseOfJob, csv, implantsOf, isFramework, parseTeeth, ponticsOf, teethOf,
  type CaseItem, type CaseState, type Restoration,
} from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import type { Job } from '../../types/job'
import type { ManualToothStatus } from '../../types/teeth'
import { stateKind, type ToothChain } from '../../lib/toothHistory'

/** The legend's kinds, in its order. */
export const MOUTH_KINDS = ['crown', 'veneer', 'inlay', 'implant', 'bridge', 'denture', 'treated', 'planned', 'missing'] as const
export type MouthKind = (typeof MOUTH_KINDS)[number]

/** Chart colours: data, the same in every theme (as the items' colours in Add Job). */
export const MOUTH_COLOR: Record<Exclude<MouthKind, 'missing'>, string> = {
  crown: '#b8580f', veneer: '#6d4fd8', inlay: '#9b3fa8', implant: '#0b7487',
  bridge: '#0f7a5c', denture: '#c0336d', treated: '#7a5b18', planned: '#2563c4',
}

export function kindOf(r: Restoration | undefined): Exclude<MouthKind, 'treated' | 'planned' | 'missing'> {
  switch (r) {
    case 'veneer': return 'veneer'
    case 'inlay': case 'onlay': case 'partial_crown': return 'inlay'
    case 'implant_crown': case 'implant_bridge': case 'bar': return 'implant'
    case 'bridge': return 'bridge'
    case 'denture_full': case 'denture_partial': return 'denture'
    default: return 'crown'
  }
}

/** A finished job: on the pipeline's last step, handed over, or fitted. */
export function jobFinished(job: Pick<Job, 'status' | 'delivery_status' | 'fitted_at'>, doneStageKey: string): boolean {
  return job.status === doneStageKey || job.delivery_status === 'yle_antud' || !!job.fitted_at
}

/** The day a finished job was finished: done date, fitted, handed over; null when Wivo has none. */
export function finishedDay(job: Pick<Job, 'valmis_kuupaev' | 'fitted_at' | 'delivered_at'>): string | null {
  const d = job.valmis_kuupaev ?? job.fitted_at ?? job.delivered_at ?? null
  return d ? d.slice(0, 10) : null
}

/**
 * Finished by the end of `day`: finished now, and its finishing day is not
 * later. A finished job with no day recorded counts as finished from the day
 * it came in (Wivo cannot tell when).
 */
export function jobFinishedOn(job: Job, doneStageKey: string, day: string): boolean {
  if (!jobFinished(job, doneStageKey)) return false
  return (finishedDay(job) ?? job.kuupaev ?? '') <= day
}

/** One job's part in one tooth's history. */
export interface ToothEntry {
  /** The item's id in the mouth's case (`<job id>:<item id>`). */
  key: string
  job: Job
  item: CaseItem
  done: boolean
  /** It is what the tooth shows today (the latest work on it). */
  current: boolean
}

export interface MouthToday {
  kase: CaseState
  /** Each item's colour, by its kind; planned work in the planned colour. */
  colors: Map<string, string>
  /** What each item is, for the legend and the tooth's line. */
  kinds: Map<string, MouthKind>
  /** Every job's work on each tooth, newest first (appliances too). */
  history: Map<number, ToothEntry[]>
  /** The kinds the map shows, for the legend. */
  shown: Set<MouthKind>
}

const order = (a: Job, b: Job): number =>
  (a.kuupaev ?? '').localeCompare(b.kuupaev ?? '') || (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id)

/** The id of the item that carries the teeth marked "treated" by hand. */
export const MARKED_TREATED = 'mark:ravi'

/** The restoration a history entry's state draws as (its colour comes from the state). */
const STATE_RESTORATION: Record<Exclude<MouthKind, 'planned' | 'missing'>, Restoration> = {
  crown: 'crown', veneer: 'veneer', inlay: 'inlay', implant: 'implant_crown', bridge: 'bridge',
  denture: 'denture_partial', treated: 'other',
}

/** A hand mark with the time it was last set (patient_teeth.updated_at). */
export interface DatedMark { staatus: ManualToothStatus; updated_at?: string | null }

export function mouthToday(
  jobs: readonly Job[], types: readonly WorkType[], marks: ReadonlyMap<number, ManualToothStatus>, doneStageKey: string,
  /** The tooth history (sql/184), folded (toothChains); absent: none. */
  chains: readonly ToothChain[] = [],
): MouthToday {
  return buildMouth(null, jobs, types, new Map([...marks].map(([t, staatus]) => [t, { staatus }])), doneStageKey, chains)
}

/**
 * The mouth as it was at the end of `day` (YYYY-MM-DD): the time slider.
 * The same rules as mouthToday, on what had happened by then.
 */
export function mouthOn(
  day: string, jobs: readonly Job[], types: readonly WorkType[], marks: ReadonlyMap<number, DatedMark>, doneStageKey: string,
  chains: readonly ToothChain[] = [],
): MouthToday {
  return buildMouth(day, jobs, types, marks, doneStageKey, chains)
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Every day before today something happened to the mouth, oldest first: a
 * job came in or was finished, a history entry, a hand mark set, a visit on
 * a tooth. The slider's stops (today is the last, apart).
 */
export function mouthDays(input: {
  jobs: readonly Job[]; chains?: readonly ToothChain[]; marks?: ReadonlyMap<number, DatedMark>
  visits?: readonly { algus: string; teeth?: number[] | null }[]; today: string
}): string[] {
  const days = new Set<string>()
  const add = (d: string | null | undefined) => {
    const x = (d ?? '').slice(0, 10)
    if (DAY.test(x) && x < input.today) days.add(x)
  }
  for (const j of input.jobs) { add(j.kuupaev); add(finishedDay(j)) }
  for (const c of input.chains ?? []) for (const v of c.versions) add(v.happened_on)
  for (const m of (input.marks ?? new Map<number, DatedMark>()).values()) add(m.updated_at)
  for (const v of input.visits ?? []) if ((v.teeth ?? []).length) add(v.algus)
  return [...days].sort()
}

function buildMouth(
  day: string | null, jobs: readonly Job[], types: readonly WorkType[], marks: ReadonlyMap<number, DatedMark>, doneStageKey: string,
  chains: readonly ToothChain[],
): MouthToday {
  const by = (d: string | null | undefined): boolean => {
    if (day == null) return true
    const x = (d ?? '').slice(0, 10)
    return x !== '' && x <= day
  }
  type Owner = { key: string } | 'missing'
  const owner = new Map<number, Owner>()
  const items = new Map<string, { item: CaseItem; done: boolean; kind?: MouthKind }>()
  const history = new Map<number, ToothEntry[]>()
  // The bars, apart: each with its items' keys in the mouth's case.
  const bars: { key: string; item: CaseItem; on: string[] }[] = []

  // Jobs and history entries in the order they happened; the later one takes the tooth.
  type Event = { at: string; made: string; id: string } & ({ job: Job } | { chain: ToothChain })
  const events: Event[] = []
  for (const job of [...jobs].sort(order)) if (by(job.kuupaev)) events.push({ at: job.kuupaev ?? '', made: job.created_at ?? '', id: job.id, job })
  for (const chain of chains) {
    const v = chain.current
    if (chain.struck || !v.state || !by(v.happened_on)) continue
    events.push({ at: v.happened_on.slice(0, 10), made: chain.versions[0].created_at, id: chain.id, chain })
  }
  // Stable: jobs keep their order (by day, then when made) among themselves.
  events.sort((a, b) => a.at.localeCompare(b.at) || a.made.localeCompare(b.made) || a.id.localeCompare(b.id))

  for (const e of events) {
    if ('chain' in e) {
      const v = e.chain.current
      const t = e.chain.fdi
      if (v.state === 'missing') { owner.set(t, 'missing'); continue }
      if (v.state === 'healthy') { owner.delete(t); continue }
      const kind = stateKind(v.state!)
      if (!kind) continue
      const key = `hist:${e.chain.id}`
      items.set(key, { item: { id: key, too: v.material ?? '', hambad: String(t), restoration: STATE_RESTORATION[kind] }, done: true, kind })
      owner.set(t, { key })
      continue
    }
    const job = e.job
    const kase = caseOfJob(job, types)
    const done = day == null ? jobFinished(job, doneStageKey) : jobFinishedOn(job, doneStageKey, day)
    for (const t of kase.missing) owner.set(t, 'missing')
    kase.items.forEach((item, n) => {
      const key = `${job.id}:${item.id || n}`
      const teeth = teethOf(item)
      for (const t of teeth) {
        const list = history.get(t) ?? []
        list.push({ key, job, item, done, current: false })
        history.set(t, list)
      }
      if (item.restoration && OVERLAY.has(item.restoration)) return
      if (isFramework(item) || UNDER.has(item.restoration ?? 'other')) {
        const at = new Map(kase.items.map((x, i) => [x.id, `${job.id}:${x.id || i}`]))
        bars.push({ key, item, on: barIds(item).map(id => at.get(id)).filter((k): k is string => !!k) })
        return
      }
      items.set(key, { item, done })
      for (const t of teeth) owner.set(t, { key })
    })
  }

  // The hand marks win (on a past day: only those set by then).
  const treated: number[] = []
  for (const [t, m] of marks) {
    if (day != null && !by(m.updated_at)) continue
    const mark = m.staatus
    if (mark === 'puudub') owner.set(t, 'missing')
    else if (mark === 'terve') owner.delete(t)
    else { owner.delete(t); treated.push(t) }
  }

  const kept = new Map<string, number[]>()
  const missing: number[] = []
  for (const [t, o] of owner) {
    if (o === 'missing') missing.push(t)
    else kept.set(o.key, [...(kept.get(o.key) ?? []), t])
  }

  const out: CaseItem[] = []
  const colors = new Map<string, string>()
  const kinds = new Map<string, MouthKind>()
  const shown = new Set<MouthKind>()
  for (const [key, { item, done, kind: fixed }] of items) {
    const teeth = kept.get(key)
    if (!teeth?.length) continue
    const on = new Set(teeth)
    out.push({
      ...item, id: key, hambad: csv(teeth),
      pontics: csv(ponticsOf(item).filter(t => on.has(t))) || undefined,
      implantaadid: csv(implantsOf(item).filter(t => on.has(t))) || undefined,
    })
    const kind: MouthKind = fixed ?? (done ? kindOf(item.restoration) : 'planned')
    kinds.set(key, kind)
    colors.set(key, MOUTH_COLOR[kind as Exclude<MouthKind, 'missing'>])
    shown.add(kind)
  }
  // A bar under the teeth its items still show (none: not drawn), in its first item's colour.
  for (const { key, item, on } of bars) {
    const shownOn = on.filter(k => colors.has(k))
    const teeth = teethOf(item).filter(t => { const o = owner.get(t); return !!o && o !== 'missing' && shownOn.includes(o.key) })
    if (shownOn.length === 0 || teeth.length === 0) continue
    out.push({ ...item, id: key, hambad: csv(teeth), framework: { ...item.framework, on: shownOn } })
    kinds.set(key, kinds.get(shownOn[0])!)
    colors.set(key, colors.get(shownOn[0])!)
  }
  if (treated.length) {
    out.push({ id: MARKED_TREATED, too: '', hambad: csv(treated), restoration: 'other' })
    kinds.set(MARKED_TREATED, 'treated')
    colors.set(MARKED_TREATED, MOUTH_COLOR.treated)
    shown.add('treated')
  }
  if (missing.length) shown.add('missing')

  // Newest first; the entry a tooth shows today marked.
  for (const [t, list] of history) {
    list.reverse()
    const o = owner.get(t)
    const today = o && o !== 'missing' ? o.key : null
    for (const e of list) e.current = e.key === today
  }

  return { kase: { items: out, missing: parseTeeth(csv(missing)) }, colors, kinds, history, shown }
}
