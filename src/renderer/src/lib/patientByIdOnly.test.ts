/**
 * Privacy, 2026-12-01: one patient's screens, invoices and copies hold only
 * that patient's rows. A name or a reference never pulls in a row that is
 * linked, by id, to someone else (the export bug that put other patients' jobs
 * into one patient's PDF, and the same mistake found beside it).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unbilledCandidates } from './invoiceCandidates'
import type { Job } from '../types/job'

const job = (id: string, patient_id: string | null, patsient: string): Job =>
  ({ id, patient_id, patsient, customer_id: null, kuupaev: '2026-11-01', valmis_kuupaev: null, too: 'Kroon', hambad: '21', hind: 100, disain_hind: 0,
    extras: [], revisions: [], work_items: [{ id: 'i', too: 'Kroon', hambad: '21' }] } as unknown as Job)
const book = {
  workTypes: [{ nimi: 'Kroon', hex: '#111', hind: 100, hinnaTyyp: 'hammas' }],
  materialPrices: {}, hambaHind: 0, kiirtooKordaja: 1.5, designFee: 0, mudeliHind: 0, options: [],
} as never

describe('a patient invoice offers only that patient\'s work', () => {
  const jobs = [job('mine', 'p-anna', 'Anna Aavik'), job('other-anna', 'p-anna-2', 'Anna Aavik'), job('unlinked', null, 'Anna Aavik'), job('else', 'p-x', 'Someone')]
  it('by id; by name only a job linked to nobody, never one linked to another patient of the same name', () => {
    const keys = unbilledCandidates(jobs, { billTo: 'patient', customerId: null, patientId: 'p-anna', patientName: 'Anna Aavik' }, new Set(), book, [])
      .map(c => c.job_id)
    expect(keys).toContain('mine')
    expect(keys).toContain('unlinked')
    expect(keys).not.toContain('other-anna')
    expect(keys).not.toContain('else')
  })
  it('typed name with no patient picked: still never a job linked to a patient', () => {
    const keys = unbilledCandidates(jobs, { billTo: 'patient', customerId: null, patientId: null, patientName: 'anna aavik' }, new Set(), book, []).map(c => c.job_id)
    expect(keys).toEqual(['unlinked'])
  })
})

describe('the patient picker never guesses between two of the same name', async () => {
  const { onlyOne } = await import('../components/Patients/PatientPicker')
  it('one match links; two do not', () => {
    expect(onlyOne([{ id: 'a' }])).toEqual({ id: 'a' })
    expect(onlyOne([{ id: 'a' }, { id: 'b' }])).toBeUndefined()
    expect(onlyOne([])).toBeUndefined()
  })
})

describe('id first wherever one patient is shown', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')
  it("the patient card's invoices: by id, or a patient invoice linked to nobody by name", () => {
    expect(read('components/Patients/PatientProfile.tsx'))
      .toContain('|| (!inv.patient_id && !inv.customer_id && inv.patsient.trim().toLowerCase() === patient.nimi.trim().toLowerCase()))')
  })
  it("a visit's jobs: by id when the visit is linked; by name only between unlinked rows", () => {
    const cal = read('components/CalendarView/CalendarView.tsx')
    expect(cal).toContain('? j.patient_id === v.patient_id')
    expect(cal).toContain(": !j.patient_id && (j.patsient ?? '').trim().toLowerCase() === key)")
  })
  it('the patient card goes by id only (decision 1); the visits panel keeps its guard (a name only when patient_id is null)', () => {
    expect(read('components/Patients/derive.ts')).toContain('return jobs.filter(j => j.patient_id === p.id)')
    expect(read('components/Patients/VisitsPanel.tsx')).toContain('|| (!v.patient_id && v.patsient.trim().toLowerCase() === key))')
  })
})

describe('old jobs are never linked by name on their own (decision 1)', async () => {
  const { linkGroups, oldJobsFor } = await import('../components/Patients/linkJobs')
  const j = (id: string, patsient: string, patient_id: string | null = null) => ({ id, patsient, patient_id, kuupaev: '2026-01-01' }) as unknown as Job
  const jobs = [j('a', 'Anna Aavik'), j('b', ' anna aavik'), j('c', 'Mari Tamm'), j('d', 'Mari Tamm'), j('e', 'Juku'), j('f', 'Anna Aavik', 'p1')]
  const patients = [{ id: 'p1', nimi: 'Anna Aavik' }, { id: 'm1', nimi: 'Mari Tamm' }, { id: 'm2', nimi: 'mari tamm' }]
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

  it('one patient with the name: a suggestion; none: make one; two or more: left unlinked', () => {
    const g = Object.fromEntries(linkGroups(jobs, patients).map(x => [x.name.toLowerCase(), x]))
    expect(g['anna aavik'].kind).toBe('one')
    expect(g['anna aavik'].jobs.map(x => x.id)).toEqual(['a', 'b'])
    expect(g['mari tamm'].kind).toBe('many')
    expect(g['mari tamm'].candidates).toHaveLength(2)
    expect(g['juku'].kind).toBe('none')
  })

  it('the card offers the unlinked jobs with its name, and says when another patient shares it', () => {
    expect(oldJobsFor(patients[0], jobs, patients).sharedName).toBe(false)
    expect(oldJobsFor(patients[0], jobs, patients).jobs.map(x => x.id).sort()).toEqual(['a', 'b'])
    expect(oldJobsFor(patients[1], jobs, patients).sharedName).toBe(true)
  })

  it('the bulk "link to patients" is gone; linking is one RPC that takes the ticked jobs, none ticked to start', () => {
    const hooks = read('hooks/usePatients.ts')
    expect(hooks).not.toMatch(/useBackfillPatients/)
    expect(hooks).not.toMatch(/from\('jobs'\)\.update\(\{ patient_id/)
    expect(hooks).toContain("supabase.rpc('link_patient_jobs', { p_patient: patientId, p_jobs: jobIds })")
    expect(read('components/Patients/LinkOldJobs.tsx')).toContain('useState<Set<string>>(new Set())')
  })
})

describe('the remaining name matches go by id (decision 2)', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')
  it('"Open patient" on the job page, the dashboard, the day timeline and fun facts: no patient found by name', () => {
    expect(read('components/JobDetail/JobReadView.tsx')).toContain('const linkedPatientId = job.patient_id && patients.some(p => p.id === job.patient_id) ? job.patient_id : null')
    for (const f of ['components/JobDetail/JobReadView.tsx', 'components/Dashboard/useDashboardStats.ts', 'components/Overview/DayTimeline.tsx', 'lib/funFacts.ts', 'lib/debtors.ts']) {
      expect(read(f), f).not.toMatch(/nimi\.trim\(\)\.toLowerCase\(\)|byName|patientByName/)
    }
    expect(read('lib/debtors.ts')).toContain("job.patient_id ? `patsient:${job.patient_id}` : `job:${job.id}`")
  })
})
