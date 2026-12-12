/**
 * What the patient's history records, as the case editor uses it
 * (caseHistory builds it; Kevin 2026-12-03). Pure and free of any read:
 * the editor (useCaseEditor) runs in the Wivo Network too, which must never
 * carry the clinic's client, so nothing here reaches the patient card's
 * reads (Patients/mouthToday, lib/toothHistory).
 *
 * Facts, never advice: "an implant is recorded on 26", "13 has a crown from
 * TF-26-0003", "36 is recorded missing". The editor pre-fills from them and
 * the person confirms or changes every one.
 */
import {
  OVERLAY, chartOrder, implantsOf, teethOf,
  type CaseItem, type CaseState, type ImplantSpec, type ReplacedWork, type Restoration,
} from '@shared/case'
import type { NewJobState } from '@shared/wizard'

/** A recorded implant on a tooth: its details as the newest job that names them recorded them. */
export interface RecordedImplant {
  /** The implant details; null when no job recorded any (an implant from a history entry, an old job). */
  spec: ImplantSpec | null
  jobId: string | null
  jobCode: string | null
}

/** What was recorded about the patient's teeth, for the editor's pre-fills. Keyed by the patient. */
export interface RecordedFacts {
  patientId: string
  implants: Map<number, RecordedImplant>
  /** The finished work each tooth shows today (a job's item): what "Replace the existing crown?" links to. */
  replaceable: Map<number, ReplacedWork & { day: string | null }>
  /** Teeth recorded missing today. */
  missing: number[]
}

/** A crown asked for on a tooth with a recorded implant becomes an implant crown. */
const ON_IMPLANT: ReadonlySet<Restoration> = new Set(['crown', 'temporary'])

/** Implant details that say something. */
export const hasSpec = (s: ImplantSpec | undefined | null): s is ImplantSpec =>
  !!s && Object.values(s).some(v => v !== undefined && v !== null && String(v).trim() !== '')

/** The recorded work these teeth would replace, one entry per earlier item (its teeth among these). */
export function replaceTargets(facts: RecordedFacts | null | undefined, teeth: readonly number[]): (ReplacedWork & { day: string | null })[] {
  if (!facts) return []
  const out = new Map<string, ReplacedWork & { day: string | null }>()
  for (const t of chartOrder(teeth)) {
    const w = facts.replaceable.get(t)
    if (!w) continue
    const k = `${w.jobId}:${w.itemId}`
    const had = out.get(k)
    out.set(k, had ? { ...had, teeth: [...had.teeth, t] } : { ...w, teeth: [t] })
  }
  return [...out.values()]
}

/** Of these teeth, those with a recorded implant, when the work asked for is a crown (it becomes an implant crown). */
export function implantTeeth(facts: RecordedFacts | null | undefined, teeth: readonly number[], r: Restoration): number[] {
  if (!facts || !ON_IMPLANT.has(r)) return []
  return chartOrder(teeth.filter(t => facts.implants.has(t)))
}

/**
 * The items just made, with what was recorded: each implant tooth with no
 * implant details of its own gets those the recorded implant has (system,
 * platform, connection …); `replaces` (confirmed) goes on each made item
 * that has one of its teeth. Pure; the same case back when nothing applies.
 */
export function withRecorded(kase: CaseState, made: readonly string[], facts: RecordedFacts | null | undefined, replaces: readonly ReplacedWork[] = []): CaseState {
  if (made.length === 0 || (!facts && replaces.length === 0)) return kase
  const ids = new Set(made)
  let changed = false
  const items = kase.items.map(item => {
    if (!ids.has(item.id)) return item
    let out: CaseItem = item
    if (facts && (item.restoration === 'implant_crown' || item.restoration === 'implant_bridge')) {
      const specs = { ...(item.implantSpecs ?? {}) }
      let filled = false
      for (const t of implantsOf(item)) {
        const rec = facts.implants.get(t)
        if (!rec?.spec || hasSpec(specs[String(t)])) continue
        specs[String(t)] = { ...rec.spec }
        filled = true
      }
      if (filled) out = { ...out, implantSpecs: specs }
    }
    const mine = replaces
      .map(r => ({ ...r, teeth: r.teeth.filter(t => teethOf(item).includes(t)) }))
      .filter(r => r.teeth.length > 0)
      .map(({ jobId, itemId, teeth, restoration, jobCode }) => ({ jobId, itemId, teeth, restoration, jobCode: jobCode ?? null }))
    if (mine.length > 0) out = { ...out, replaces: [...(out.replaces ?? []), ...mine] }
    if (out !== item) changed = true
    return out
  })
  return changed ? { ...kase, items } : kase
}

/** The teeth an implant crown made here took its details from a recorded implant, for the notice. */
export function filledFrom(before: CaseState, after: CaseState, made: readonly string[]): number[] {
  const out: number[] = []
  for (const id of made) {
    const a = after.items.find(i => i.id === id)
    const b = before.items.find(i => i.id === id)
    if (!a) continue
    for (const t of implantsOf(a)) {
      if (hasSpec(a.implantSpecs?.[String(t)]) && !hasSpec(b?.implantSpecs?.[String(t)])) out.push(t)
    }
  }
  return chartOrder(out)
}

/** Every link to earlier work taken off (a change of patient). The same case back when there is none. */
export function stripReplaces(kase: CaseState): CaseState {
  if (!kase.items.some(i => i.replaces)) return kase
  return { ...kase, items: kase.items.map(i => { if (!i.replaces) return i; const { replaces: _r, ...rest } = i; return rest }) }
}

/** The recorded missing teeth to mark on a case: not marked yet, and on no item of it. */
export function missingToMark(kase: CaseState, facts: RecordedFacts): number[] {
  const used = new Set(kase.items.filter(i => !OVERLAY.has(i.restoration ?? 'other')).flatMap(teethOf))
  return chartOrder(facts.missing.filter(t => !kase.missing.includes(t) && !used.has(t)))
}

/**
 * Add Job's patient changed (or was unlinked): what the previous patient's
 * history put on the case goes, so nothing of theirs stays on another
 * patient's job: the teeth it marked missing (those still marked) and every
 * link to their jobs. Pure; the same state back when the patient is the same.
 */
export function forgetOtherPatient(prev: NewJobState, next: NewJobState): NewJobState {
  const before = prev.patient?.patientId ?? null
  const after = next.patient?.patientId ?? null
  if (before === after) return next
  const seed = next.historySeed
  const kase = next.case
  if (!kase) return seed ? { ...next, historySeed: undefined } : next
  const seeded = seed && seed.patientId !== after ? new Set(seed.missing) : null
  let out = stripReplaces(kase)
  if (seeded) out = { ...out, missing: out.missing.filter(t => !seeded.has(t)) }
  if (out === kase && !seeded) return next
  return { ...next, case: out, historySeed: seeded ? undefined : seed }
}
