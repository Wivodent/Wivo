/**
 * Old jobs that are linked to no patient (Kevin's decision 1, 2026-12-01).
 * Nothing is linked or merged by name on its own any more:
 * - exactly one patient with the job's written name → a suggestion; a person
 *   opens that patient and ticks which of the jobs are theirs;
 * - no patient with that name → a person may make one, then tick;
 * - two or more patients with that name → left unlinked; each patient's
 *   card offers them, and a person decides there.
 * The link itself is link_patient_jobs (sql/166): only the ticked jobs, and
 * one audit entry.
 */
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'

// As the database compares them (sql/166: lower(btrim(...))).
const fold = (s: string | null | undefined): string => (s ?? '').trim().toLowerCase()

/** Jobs linked to nobody, with a name written on them. */
export const unlinkedJobs = (jobs: readonly Job[]): Job[] => jobs.filter(j => !j.patient_id && fold(j.patsient) !== '')

export interface LinkGroup<P extends Pick<Patient, 'id' | 'nimi'> = Pick<Patient, 'id' | 'nimi'>> {
  /** The name as first written. */
  name: string
  jobs: Job[]
  /** Patients with exactly this name (case and spaces aside). */
  candidates: P[]
  kind: 'one' | 'none' | 'many'
}

/** The unlinked jobs by written name, each with who it could be; most jobs first. */
export function linkGroups<P extends Pick<Patient, 'id' | 'nimi'>>(jobs: readonly Job[], patients: readonly P[]): LinkGroup<P>[] {
  const groups = new Map<string, { name: string; jobs: Job[] }>()
  for (const j of unlinkedJobs(jobs)) {
    const k = fold(j.patsient)
    const g = groups.get(k) ?? { name: j.patsient.trim(), jobs: [] }
    g.jobs.push(j)
    groups.set(k, g)
  }
  return [...groups.entries()].map(([k, g]) => {
    const candidates = patients.filter(p => fold(p.nimi) === k)
    return { ...g, candidates, kind: candidates.length === 1 ? 'one' as const : candidates.length === 0 ? 'none' as const : 'many' as const }
  }).sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name))
}

/** For one patient's card: the unlinked jobs written with their name, and whether another patient has that name too. */
export function oldJobsFor(patient: Pick<Patient, 'id' | 'nimi'>, jobs: readonly Job[], patients: readonly Pick<Patient, 'id' | 'nimi'>[]): { jobs: Job[]; sharedName: boolean } {
  const k = fold(patient.nimi)
  if (!k) return { jobs: [], sharedName: false }
  return {
    jobs: unlinkedJobs(jobs).filter(j => fold(j.patsient) === k).sort((a, b) => (b.kuupaev ?? '').localeCompare(a.kuupaev ?? '')),
    sharedName: patients.some(p => p.id !== patient.id && fold(p.nimi) === k),
  }
}
