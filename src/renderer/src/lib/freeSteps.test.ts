import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { freeStepLine, freeStepOf, givableBack, isAlreadyTaken } from './freeSteps'
import { describeError } from '../components/Patients/errors'
import { t } from './i18n'
import type { FlowNode } from '@shared/workflow/flow'

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('free steps (sql/213)', () => {
  it('reads a row of free_job_steps', () => {
    expect(freeStepOf({
      stage_id: 's', job_id: 'j', job_code: 'FUL-1', stage_key: 'printimine', teeth: 4, ready: true,
      my_pay: '40.00', requested_by: null, to_answer: false,
    })).toEqual({ stageId: 's', jobId: 'j', jobCode: 'FUL-1', stageKey: 'printimine', teeth: 4, ready: true, myPay: 40, requestedBy: null, toAnswer: false })
    expect(freeStepOf({ stage_id: 's', job_id: 'j', job_code: null, stage_key: 'k', teeth: null, ready: false, my_pay: null, requested_by: 'p', to_answer: true }))
      .toMatchObject({ teeth: 0, myPay: null, requestedBy: 'p', toAnswer: true })
  })

  it('shows my pay before I take it: the step, its teeth, my pay', () => {
    const line = freeStepLine({ teeth: 4, myPay: 40 }, 'Printimine')
    expect(line.startsWith(`Printimine · ${t('freeSteps.teeth', { n: 4 })} · `)).toBe(true)
    expect(line).toMatch(/40/)
    expect(freeStepLine({ teeth: 1, myPay: null }, 'Disain')).toBe(`Disain · ${t('freeSteps.oneTooth')}`)
    expect(freeStepLine({ teeth: 0, myPay: null }, 'QC')).toBe('QC')
  })

  it('gives back only my own step, alone on it, not started', () => {
    const n = (over: Partial<FlowNode>): FlowNode => ({ id: 'x', stageKey: 'k', itemIds: [], people: ['me'], skipped: false, position: 0, ...over })
    const nodes = [
      n({ id: 'a' }),
      n({ id: 'b', startedAt: '2026-12-11T10:00:00Z' }),
      n({ id: 'c', doneAt: '2026-12-11T10:00:00Z' }),
      n({ id: 'd', people: ['me', 'other'] }),
      n({ id: 'e', people: ['other'] }),
      n({ id: 'f', skipped: true }),
    ]
    expect(givableBack(nodes, 'me').map(x => x.id)).toEqual(['a'])
    expect(givableBack(nodes, '')).toEqual([])
  })

  it('someone faster: "already taken", as a plain sentence', () => {
    const e = { code: 'WV005', message: 'This step is already taken' }
    expect(isAlreadyTaken(e)).toBe(true)
    expect(isAlreadyTaken({ code: '42501' })).toBe(false)
    expect(describeError(e)).toBe(t('freeSteps.alreadyTaken'))
  })

  it('is offered on the board, a board card, the phone\'s Home and the job page; the setting is in Stages & templates', () => {
    expect(src('components/Board/Board.tsx')).toContain('<FreeStepsButton')
    expect(src('components/Board/JobCard.tsx')).toContain('<FreeStepsList jobId={job.id}')
    expect(src('mobile/MobileHome.tsx')).toContain('<FreeStepsList onOpenJob={onOpen}')
    const steps = src('components/JobDetail/JobSteps.tsx')
    expect(steps).toContain('<FreeStepsList jobId={job.id} />')
    expect(steps).toContain('<GiveBack ')
    expect(src('components/SettingsPage.tsx')).toContain('<StepTakingCard canEdit={canEditClinic} />')
  })

  it('the bell names the three new notices', () => {
    const bell = src('components/NotificationBell.tsx')
    for (const k of ['step_free', 'step_take_request', 'step_take_answer']) expect(bell).toContain(`n.kind === '${k}'`)
  })
})
