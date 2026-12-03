/**
 * Add Job opened from a treatment plan's scan visit (docs/PLAN-TREATMENT-PLAN.md
 * 8.4): the case, the patient, the deadline and the notes it starts with, and
 * the draft rule of "New job on 21" kept: a draft is never overwritten
 * unexpectedly. The same plan job resumes as it was; a blank draft gives way;
 * any other draft opens as it was ("Start over" then gives the plan's job).
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createEmptyNewJobState, newJobStateFrom, type NewJobStateInit } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'

vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }) }))
const { openingState, isBlankDraft } = await import('./useNewJobWizard')

const TYPES = [{ nimi: 'Kroon' }, { nimi: 'Sild' }] as unknown as WorkType[]
const PLAN: NewJobStateInit = {
  patient: { name: 'Anna Tamm', patientId: 'p1' },
  case: { items: [{ id: 'e21', too: 'Kroon', hambad: '21,22', restoration: 'crown', shade: { base: 'A2' } }], missing: [] },
  description: 'contact light', requireShade: [], seedKey: 'plan:plan-1:v2:e21', deadline: '2027-03-25', time: '17:00',
}
const draftOf = (state: ReturnType<typeof createEmptyNewJobState>) => ({ id: 'draft-1', v: 4 as const, savedAt: '2026-12-02T10:00:00Z', state })

describe('Add Job from a plan: what it opens with', () => {
  it('no draft: the plan\'s job, not marked as restored', () => {
    const o = openingState(null, TYPES, PLAN)
    expect(o.restored).toBe(false)
    expect(o.state.case?.items.map(i => i.id)).toEqual(['e21'])
    expect(o.state.patient).toEqual({ name: 'Anna Tamm', patientId: 'p1' })
    expect(o.state.description).toBe('contact light')
    expect([o.state.deadline, o.state.time]).toEqual(['2027-03-25', '17:00'])
    expect(o.state.seedKey).toBe(PLAN.seedKey)
    // A draft of its own (2.4.2), never another case's.
    expect(o.id).toBeTruthy()
    expect(o.id).not.toBe('draft-1')
  })

  it('a blank draft gives way to the plan\'s job', () => {
    const blank = createEmptyNewJobState({})
    expect(isBlankDraft(blank)).toBe(true)
    const o = openingState(draftOf(blank), TYPES, PLAN)
    expect(o.restored).toBe(false)
    expect(o.state.seedKey).toBe(PLAN.seedKey)
  })

  it('the same plan job, closed and opened again: resumed as it was, the doctor\'s own deadline kept', () => {
    const mine = { ...newJobStateFrom(PLAN), deadline: '2027-03-24', notes: 'my edit' }
    const o = openingState(draftOf(mine), TYPES, PLAN)
    expect(o.restored).toBe(true)
    expect(o.state.deadline).toBe('2027-03-24')
    expect(o.state.notes).toBe('my edit')
    expect(o.seededDeadline).toBeNull()
    // It keeps writing to its own draft.
    expect(o.id).toBe('draft-1')
  })

  it('another job\'s draft (another patient, or the same patient\'s own) is not overwritten: no case, deadline or patient from the plan', () => {
    for (const other of [
      { ...createEmptyNewJobState({}), patient: { name: 'Ben Berg', patientId: 'p2' }, description: 'his job' },
      { ...createEmptyNewJobState({}), patient: { name: 'Anna Tamm', patientId: 'p1' }, description: 'her other job', deadline: '2027-01-05' },
    ]) {
      const o = openingState(draftOf(other), TYPES, PLAN)
      expect(o.restored).toBe(true)
      expect(o.state.patient).toEqual(other.patient)
      expect(o.state.description).toBe(other.description)
      expect(o.state.case?.items ?? []).toEqual([])
      expect(o.state.seedKey).toBeUndefined()
      expect(o.state.deadline).toBe(other.deadline)
    }
  })

  it('"Start over" and the reset after creating give the plan\'s job; the wizard links only its own seed', () => {
    const wiz = readFileSync(join(__dirname, 'useNewJobWizard.ts'), 'utf8')
    expect(wiz).toContain('const fresh = newJobStateFrom(init)')
    const shell = readFileSync(join(__dirname, '../NewJobWizard.tsx'), 'utf8')
    // The seed key as it was when Create was pressed goes to afterCreate, after the insert and the share.
    expect(shell).toContain('const madeSeed = wizard.state.seedKey')
    expect(shell.indexOf('await shareJob(job.id, share)')).toBeLessThan(shell.indexOf('await afterCreate(job, madeSeed)'))
    expect(shell.indexOf('await createJob.mutateAsync')).toBeLessThan(shell.indexOf('await afterCreate(job, madeSeed)'))
    // The plan's partner only on the plan's own job.
    expect(shell).toContain('const seededHere = !!seedKey && wizard.state.seedKey === seedKey')
    // 2.4.2 one draft per case: a plan's job skips the drafts list and opens its own draft, or a new one.
    expect(shell).toContain('props.seedKey ? { id: draftOfSeed(props.seedKey)?.id ?? null }')
    expect(wiz).toContain('openingState(draftId ? readDraft(draftId) : null, types, init)')
  })
})
