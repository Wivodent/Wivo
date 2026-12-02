/**
 * One tooth's timeline on Mouth & history (docs/PLAN-PATIENT-CARD.md, the
 * board PatientMouth): its jobs, its visits (sql/182) and its history entries
 * (sql/184, notes and the history from before Wivo), newest first, in one
 * list. On a day chosen with the time slider, only what had happened by then.
 * Pure: the card draws what this returns.
 */
import type { Visit } from '../../types/visit'
import type { ToothEntry } from './mouthToday'
import { shownVersion, type ToothChain } from '../../lib/toothHistory'

export type TimelineItem =
  | { kind: 'job'; day: string; at: string; entry: ToothEntry }
  | { kind: 'visit'; day: string; at: string; visit: Visit }
  | { kind: 'history'; day: string; at: string; chain: ToothChain }

const dayOf = (s: string | null | undefined): string => (s ?? '').slice(0, 10)

/** The day of a timeline item, to compare with the slider's day. */
const onOrBefore = (d: string, day: string | null): boolean => day == null || (d !== '' && d <= day)

export function toothTimeline(input: {
  entries: readonly ToothEntry[]
  visits?: readonly Visit[]
  chains?: readonly ToothChain[]
  /** The slider's day (YYYY-MM-DD); null: today, everything. */
  day?: string | null
}): TimelineItem[] {
  const day = input.day ?? null
  const items: TimelineItem[] = [
    ...input.entries.map(entry => ({ kind: 'job' as const, day: dayOf(entry.job.kuupaev), at: entry.job.created_at ?? '', entry })),
    ...(input.visits ?? []).map(visit => ({ kind: 'visit' as const, day: dayOf(visit.algus), at: visit.algus, visit })),
    ...(input.chains ?? []).map(chain => ({ kind: 'history' as const, day: dayOf(shownVersion(chain).happened_on), at: chain.versions[0].created_at, chain })),
  ]
  return items
    .filter(i => onOrBefore(i.day, day))
    // On a past day, a history entry shows as it was then: corrections written later are not yet there.
    .map(i => (i.kind === 'history' && day != null ? { ...i, chain: chainAsOf(i.chain, day) } : i))
    .filter(i => i.kind !== 'history' || i.chain.versions.length > 0)
    .sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at))
}

/** The chain as it stood at the end of `day`: only versions written by then (when none was, the first stays). */
export function chainAsOf(chain: ToothChain, day: string): ToothChain {
  const versions = chain.versions.filter((v, i) => i === 0 || dayOf(v.created_at) <= day)
  const current = versions[versions.length - 1]
  return { ...chain, versions, current, corrected: versions.length > 1, struck: current.struck }
}
