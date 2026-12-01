/**
 * The patient's mouth today (the board PatientMouth, Kevin 2026-12-01): one
 * case built from every job the patient has, for the same mouth map Add Job
 * and the job page draw.
 *
 * - For each tooth the latest job's work wins (by the day it came in, then
 *   when it was made): a 2026 bridge over 21 replaces the 2019 crown there.
 * - Appliances (a guard, a tray, a wax-up) lie over teeth and take none.
 * - A job not finished yet is "in production": its work is drawn in the
 *   planned colour.
 * - Teeth missing in a job's case (case_meta) are missing until later work
 *   is made on them.
 * - A hand mark (patient_teeth) always wins, as on the old chart: missing makes the
 *   tooth missing, healthy clears it, treated ("Ravi olemas": work made
 *   elsewhere) shows it as treated.
 *
 * Only what was made and what was marked: nothing here recommends a
 * treatment (Wivo is not a medical device).
 */
import {
  OVERLAY, caseOfJob, csv, implantsOf, parseTeeth, ponticsOf, teethOf,
  type CaseItem, type CaseState, type Restoration,
} from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import type { Job } from '../../types/job'
import type { ManualToothStatus } from '../../types/teeth'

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

export function mouthToday(
  jobs: readonly Job[], types: readonly WorkType[], marks: ReadonlyMap<number, ManualToothStatus>, doneStageKey: string,
): MouthToday {
  const sorted = [...jobs].sort(order)
  type Owner = { key: string } | 'missing'
  const owner = new Map<number, Owner>()
  const items = new Map<string, { item: CaseItem; job: Job; done: boolean }>()
  const history = new Map<number, ToothEntry[]>()

  for (const job of sorted) {
    const kase = caseOfJob(job, types)
    const done = jobFinished(job, doneStageKey)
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
      items.set(key, { item, job, done })
      for (const t of teeth) owner.set(t, { key })
    })
  }

  // The hand marks win.
  const treated: number[] = []
  for (const [t, mark] of marks) {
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
  for (const [key, { item, done }] of items) {
    const teeth = kept.get(key)
    if (!teeth?.length) continue
    const on = new Set(teeth)
    out.push({
      ...item, id: key, hambad: csv(teeth),
      pontics: csv(ponticsOf(item).filter(t => on.has(t))) || undefined,
      implantaadid: csv(implantsOf(item).filter(t => on.has(t))) || undefined,
    })
    const kind: MouthKind = done ? kindOf(item.restoration) : 'planned'
    kinds.set(key, kind)
    colors.set(key, MOUTH_COLOR[kind as Exclude<MouthKind, 'missing'>])
    shown.add(kind)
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
