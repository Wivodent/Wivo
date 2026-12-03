/**
 * The patient's history in the case editor (Add Job and Edit job, Kevin
 * 2026-12-03): the patient card's "Mouth today" (Patients/mouthToday: every
 * job of the patient, the tooth history entries of sql/184 and the hand
 * marks) drawn faded under the case being made, each tooth's history in its
 * menu, and what was recorded handed to the editor as facts.
 *
 * Only what was made and what was recorded, never advice (Wivo is not a
 * medical device): "an implant is recorded on 26 (job TF-26-0002)", "36 is
 * recorded missing", "13 has a crown from TF-26-0003". The editor pre-fills
 * from these facts and the person confirms or changes every one of them:
 *
 *   - a recorded implant: a crown made on it is an implant crown, with the
 *     implant details as that job recorded them (a notice says so; Undo);
 *   - a recorded missing tooth: marked missing on the new case, so 2.4.2's
 *     question ("implant crown or bridge pontic?") comes when work is put
 *     on it;
 *   - recorded finished work on a tooth: "Replace the existing crown?"; Yes
 *     links the new item to the old one (CaseItem.replaces).
 *
 * Only the patient's own jobs, by patient id (never by name), and only for
 * someone who may read patients (useCaseHistory). Everything here is keyed
 * by the patient's id, so another patient's facts are never used.
 */
import { implantsOf, teethOf, type ImplantSpec, type ReplacedWork, type Restoration } from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import type { Job } from '@/types/job'
import type { ManualToothStatus } from '@/types/teeth'
import { mouthToday, type MouthKind, type ToothEntry } from '../../Patients/mouthToday'
import type { ToothChain } from '@/lib/toothHistory'
import type { HistoryLayer } from './chartModel'
import { hasSpec, type RecordedFacts, type RecordedImplant } from './recordedFacts'

// The editor's pre-fills live apart (recordedFacts): the Network's editor reads them without the patient card's reads.
export * from './recordedFacts'

/** One line of a tooth's history in its menu: a job's work, a history entry (sql/184), or the hand mark. */
export type HistoryLine =
  | { source: 'job'; entry: ToothEntry }
  | { source: 'entry'; chain: ToothChain }
  | { source: 'mark'; staatus: ManualToothStatus; markus: string | null }

export interface CaseHistory {
  patientId: string
  /** The faded layer under the case. */
  layer: HistoryLayer
  /** Each tooth's history, newest first (the hand mark first: it always wins). */
  lines: Map<number, HistoryLine[]>
  /** What the layer shows, for its legend. */
  shown: Set<MouthKind>
  facts: RecordedFacts
  /** Nothing recorded for this patient. */
  empty: boolean
  /** The jobs, entries and marks have all been read (the missing teeth are marked only then). */
  ready: boolean
}

/** Finished work a new item may replace: what sits on a tooth (no appliance, denture or bar). */
const REPLACEABLE: ReadonlySet<Restoration> = new Set([
  'crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary', 'bridge', 'implant_crown', 'implant_bridge',
])

/** The item's id in its job (mouthToday's key is `<job id>:<item id or index>`). */
const itemIdOf = (e: ToothEntry): string => e.item.id || e.key.slice(e.job.id.length + 1)

export function buildCaseHistory({ patientId, jobs, types, marks, doneStageKey, chains = [], ready = true }: {
  patientId: string
  /** The patient's jobs (linked by id), the one being edited left out. */
  jobs: readonly Job[]
  types: readonly WorkType[]
  /** The patient's hand marks (patient_teeth). */
  marks: ReadonlyMap<number, { staatus: ManualToothStatus; markus: string | null }>
  doneStageKey: string
  /** The patient's tooth history, folded (toothChains). */
  chains?: readonly ToothChain[]
  ready?: boolean
}): CaseHistory {
  const own = jobs.filter(j => j.patient_id === patientId)
  const mouth = mouthToday(own, types, new Map([...marks].map(([t, m]) => [t, m.staatus])), doneStageKey, chains)

  // Each tooth's lines: jobs and entries by day, newest first; the hand mark on top.
  const lines = new Map<number, HistoryLine[]>()
  const dated = new Map<number, { day: string; line: HistoryLine }[]>()
  const push = (t: number, day: string, line: HistoryLine) => dated.set(t, [...(dated.get(t) ?? []), { day, line }])
  for (const [t, entries] of mouth.history) for (const entry of entries) push(t, entry.job.kuupaev ?? '', { source: 'job', entry })
  for (const chain of chains) if (!chain.struck) push(chain.fdi, chain.current.happened_on.slice(0, 10), { source: 'entry', chain })
  for (const [t, list] of dated) {
    // Stable: a tooth's job entries keep mouthToday's order among themselves.
    lines.set(t, [...list].sort((a, b) => b.day.localeCompare(a.day)).map(x => x.line))
  }
  for (const [t, m] of marks) lines.set(t, [{ source: 'mark', staatus: m.staatus, markus: m.markus }, ...(lines.get(t) ?? [])])

  // The facts: what each tooth shows today.
  const implants = new Map<number, RecordedImplant>()
  const replaceable = new Map<number, ReplacedWork & { day: string | null }>()
  for (const item of mouth.kase.items) {
    for (const t of teethOf(item)) {
      const entries = mouth.history.get(t) ?? []
      const today = entries.find(e => e.current)
      // A job's implant teeth, or a history entry that says "implant" (an implant bridge's pontics are not implants).
      const isImplant = implantsOf(item).includes(t) || (item.id.startsWith('hist:') && mouth.kinds.get(item.id) === 'implant')
      if (isImplant) {
        // The newest job that recorded the implant's details on this tooth.
        const named = entries.find(e => implantsOf(e.item).includes(t) && hasSpec(e.item.implantSpecs?.[String(t)]))
        const from = named ?? today ?? null
        implants.set(t, {
          spec: named ? { ...named.item.implantSpecs![String(t)] } : null,
          jobId: from?.job.id ?? null, jobCode: from?.job.job_code ?? null,
        })
      }
      if (today && today.done && REPLACEABLE.has(today.item.restoration ?? 'other')) {
        replaceable.set(t, {
          jobId: today.job.id, itemId: itemIdOf(today), teeth: [t], restoration: today.item.restoration ?? 'other',
          jobCode: today.job.job_code ?? null, day: today.job.kuupaev ?? null,
        })
      }
    }
  }

  // Faded: the kinds' own colours, drawn light by the chart.
  const layer: HistoryLayer = { kase: mouth.kase, colors: mouth.colors }
  const empty = mouth.kase.items.length === 0 && mouth.kase.missing.length === 0 && lines.size === 0
  return {
    patientId, layer, lines, shown: mouth.shown, empty, ready,
    facts: { patientId, implants, replaceable, missing: [...mouth.kase.missing] },
  }
}
