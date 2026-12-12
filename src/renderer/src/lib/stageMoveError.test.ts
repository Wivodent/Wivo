/**
 * Why a move was refused, said for the move tried (Dentiks 2.4.2: a
 * step-by-step job dragged on the board told even the owner "Only the people
 * on the stage this job is at … can move it"):
 *   - a step-by-step (flow) job: its steps are marked done on its page;
 *   - the target stage switched off on the job: say so, how to switch it on,
 *     and "Turn on and move" for whoever may;
 *   - the target stage not on the job at all: say so, Edit flow;
 *   - only a real "not your stage" refusal says the current text.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))

import { explainStageMove, isFlowRefusal, targetStateOf, type StageMoveLookups, type TargetState } from './stageMoveError'
import { en } from '@shared/i18n/en'
import { et } from '@shared/i18n/et'
import { ru } from '@shared/i18n/ru'
import { lv } from '@shared/i18n/lv'
import { t } from './i18n'

const verdictRefused = { code: '42501', message: 'You may not move this job from design to milling' }
const flowRefused = { code: '55000', message: "This job's steps are marked done one by one" }

type Answer<T> = T | null | 'throw'
const lookups = (o: { flow?: Answer<boolean>; target?: Answer<TargetState>; mayEdit?: boolean | 'throw' } = {}): StageMoveLookups & { asked: string[] } => {
  const asked: string[] = []
  const give = <T,>(a: Answer<T> | undefined, fallback: T | null): T | null => {
    if (a === 'throw') throw new Error('offline')
    return a === undefined ? fallback : a
  }
  return {
    asked,
    isFlow: async job => { asked.push(`flow ${job}`); return give(o.flow, false) },
    target: async (job, stage) => { asked.push(`target ${job} ${stage}`); return give(o.target, 'on') },
    mayEditStages: async job => {
      asked.push(`edit ${job}`)
      if (o.mayEdit === 'throw') throw new Error('offline')
      return o.mayEdit ?? false
    },
  }
}

describe('explainStageMove', () => {
  it('a step-by-step job refused by the database (55000): mark done on its page, with Open job; nothing looked up', async () => {
    const l = lookups()
    expect(await explainStageMove(flowRefused, 'job', 'milling', l)).toEqual({
      message: t('workflow.moveFlowJob'), kind: 'flow', switchedOff: false, mayTurnOn: false, openJob: true,
    })
    expect(l.asked).toEqual([])
    expect(en['workflow.moveFlowJob']).toBe("This job's steps are marked done one by one. Open the job and press Mark done on the current step.")
  })

  it('a flow job refused with the stage words: still the flow explanation, never "not your stage"', async () => {
    const r = await explainStageMove(verdictRefused, 'job', 'milling', lookups({ flow: true, target: 'on' }))
    expect(r.kind).toBe('flow')
    expect(r.message).not.toBe(t('workflow.moveNotOnStage'))
    expect(r.openJob).toBe(true)
  })

  it('the target is switched off, and I may edit the stages: say so and how, offer to turn it on and to open the job', async () => {
    const l = lookups({ target: 'off', mayEdit: true })
    expect(await explainStageMove(verdictRefused, 'job', 'milling', l)).toEqual({
      message: t('workflow.stageSwitchedOff'), kind: 'switchedOff', switchedOff: true, mayTurnOn: true, openJob: true,
    })
    expect(l.asked).toEqual(['flow job', 'target job milling', 'edit job'])
    expect(en['workflow.stageSwitchedOff']).toContain(en['flow.edit'])
  })

  it('switched off, and I may not edit the stages: the reason, no Turn on button', async () => {
    expect(await explainStageMove(verdictRefused, 'job', 'milling', lookups({ target: 'off', mayEdit: false })))
      .toMatchObject({ kind: 'switchedOff', mayTurnOn: false })
    expect((await explainStageMove(verdictRefused, 'job', 'milling', lookups({ target: 'off', mayEdit: 'throw' }))).mayTurnOn).toBe(false)
  })

  it('the job has no such stage (the owner too is refused): say so, Edit flow, never "not your stage"', async () => {
    const r = await explainStageMove(verdictRefused, 'job', 'milling', lookups({ target: 'absent' }))
    expect(r).toEqual({ message: t('workflow.moveStageNotOnJob'), kind: 'notOnJob', switchedOff: false, mayTurnOn: false, openJob: true })
    expect(en['workflow.moveStageNotOnJob']).toContain(en['flow.edit'])
  })

  it('the target is there and on: the real "not your stage" refusal keeps its text', async () => {
    const r = await explainStageMove(verdictRefused, 'job', 'milling', lookups({ target: 'on' }))
    expect(r).toEqual({ message: t('workflow.moveNotOnStage'), kind: 'notOnStage', switchedOff: false, mayTurnOn: false, openJob: false })
  })

  it('cannot tell (lookup failed or refused): the general explanation, never "not your stage"', async () => {
    for (const l of [lookups({ target: null }), lookups({ target: 'throw' }), lookups({ flow: 'throw', target: null })]) {
      const r = await explainStageMove(verdictRefused, 'job', 'milling', l)
      expect(r.message).toBe(t('workflow.moveRefused'))
      expect(r).toMatchObject({ kind: 'other', mayTurnOn: false, openJob: false })
    }
  })

  it('any other error: told as describeError tells it, nothing looked up', async () => {
    const l = lookups({ target: 'off', mayEdit: true })
    expect((await explainStageMove({ code: '42501', message: 'Moving from design to milling is not allowed' }, 'job', 'milling', l)).message)
      .toBe(t('workflow.moveAgainstRule'))
    expect((await explainStageMove({ code: '42501', message: 'No permission to move jobs' }, 'job', 'milling', l)).message)
      .toBe(t('app.noPermission'))
    expect(l.asked).toEqual([])
  })
})

describe('the pieces', () => {
  it('isFlowRefusal: only the database\'s 55000 "one by one"', () => {
    expect(isFlowRefusal(flowRefused)).toBe(true)
    expect(isFlowRefusal({ code: '55000', message: 'object in use' })).toBe(false)
    expect(isFlowRefusal(verdictRefused)).toBe(false)
    expect(isFlowRefusal(null)).toBe(false)
  })

  it('targetStateOf: no row is absent; off only when every row of the stage is skipped', () => {
    expect(targetStateOf([])).toBe('absent')
    expect(targetStateOf([{ skipped_at: '2026-12-10' }])).toBe('off')
    expect(targetStateOf([{ skipped_at: '2026-12-10' }, { skipped_at: null }])).toBe('on')
    expect(targetStateOf([{ skipped_at: null }])).toBe('on')
  })

  it('the new texts are in every language, and name the buttons as the app does', () => {
    for (const lang of [en, et, ru, lv] as Record<string, string>[]) {
      for (const k of ['workflow.moveFlowJob', 'workflow.moveStageNotOnJob', 'workflow.openJob', 'workflow.stageSwitchedOff']) {
        expect(lang[k], k).toBeTruthy()
      }
      expect(lang['workflow.moveFlowJob']).toContain(lang['flow.done'])
      expect(lang['workflow.moveStageNotOnJob']).toContain(lang['flow.edit'])
      expect(lang['workflow.stageSwitchedOff']).toContain(lang['flow.edit'])
    }
  })
})
