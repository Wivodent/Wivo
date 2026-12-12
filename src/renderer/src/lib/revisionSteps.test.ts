import { describe, it, expect } from 'vitest'
import { revisionStepOptions, redoStepsFrom, revisionMissing, withStart } from './revisionSteps'

const STAGES = ['skann', 'disain', 'printimine', 'viimistlus', 'valmis']
const step = (stageKey: string, position: number, skipped = false) => ({ stageKey, position, skipped })

describe('where a remake starts and what it redoes', () => {
  it('offers the job\'s own steps in order, each once, without switched-off steps and the done stage', () => {
    const steps = [step('printimine', 3), step('skann', 1), step('disain', 2), step('printimine', 4), step('viimistlus', 5, true), step('valmis', 9)]
    expect(revisionStepOptions(steps, STAGES, 'valmis')).toEqual(['skann', 'disain', 'printimine'])
  })

  it('a job without steps offers the clinic\'s stages', () => {
    expect(revisionStepOptions([], STAGES, 'valmis')).toEqual(['skann', 'disain', 'printimine', 'viimistlus'])
    expect(revisionStepOptions(undefined, STAGES, 'valmis')).toEqual(['skann', 'disain', 'printimine', 'viimistlus'])
  })

  it('back to Scan redoes every step from there; nothing chosen redoes nothing', () => {
    const opts = ['skann', 'disain', 'printimine', 'viimistlus']
    expect(redoStepsFrom(opts, 'skann')).toEqual(opts)
    expect(redoStepsFrom(opts, 'printimine')).toEqual(['printimine', 'viimistlus'])
    expect(redoStepsFrom(opts, null)).toEqual([])
    expect(redoStepsFrom(opts, 'gone')).toEqual([])
  })

  it('a new remake starts at its step: status, start and the steps to redo', () => {
    const r = withStart({ id: 'r', ts: 't', note: 'x', status: 'disain' }, 'printimine', ['skann', 'disain', 'printimine', 'viimistlus'])
    expect(r).toMatchObject({ status: 'printimine', from_step: 'printimine', redo_steps: ['printimine', 'viimistlus'] })
  })
})

describe('a new remake needs a reason and a step to start from', () => {
  const ok = { note: 'chipped', reasons: ['Purunemine'], fromStep: 'skann' }
  it('complete: nothing missing', () => {
    expect(revisionMissing(ok, { isNew: true, hadReason: false })).toEqual([])
  })
  it('no reason, no step: both missing', () => {
    expect(revisionMissing({ ...ok, reasons: [], fromStep: null }, { isNew: true, hadReason: false })).toEqual(['reason', 'fromStep'])
  })
  it('an older remake without a reason or a start can still be edited', () => {
    expect(revisionMissing({ ...ok, reasons: [], fromStep: null }, { isNew: false, hadReason: false })).toEqual([])
    expect(revisionMissing({ ...ok, reasons: [], fromStep: null }, { isNew: false, hadReason: true })).toEqual(['reason'])
  })
})

describe('the remake editor uses it', () => {
  it('saves only when nothing is missing, and a new remake starts at its step', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const src = readFileSync(join(__dirname, '../components/JobDetail/RevisionEditFullscreen.tsx'), 'utf8')
    expect(src).toContain('disabled={saving || missing.length > 0 || missingPrice}')
    expect(src).toContain('withStart(out, form.from_step, stepOptions)')
    // The steps it redoes are step 1's row (lib/revisionEditor startRow), from the same options.
    expect(src).toContain('startRow(stepOptions, doneStageKey, shownStart,')
  })
})
