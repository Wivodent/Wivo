/**
 * The job page's order conversation (Kevin, 2026-12-01): a messenger. Ours
 * right, navy (the accent), at most 70 % wide; the client's left, light;
 * what happened (received, fitted, a review answer, a problem) a small
 * centred pill, never a full-width green bar. And the client's conversation
 * is on the job page once: above the tabs; the Conversation tab holds the
 * team's step threads only.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from '@/lib/i18n'
import { orderEvent } from './OrderThread'

const SRC = readFileSync(join(__dirname, 'OrderThread.tsx'), 'utf8')
const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8')

describe('bubbles and pills', () => {
  it('ours right in the accent with white text, theirs left and light, both at most 70 % wide', () => {
    expect(SRC).toContain("<div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>")
    expect(SRC).toContain("max-w-[70%] space-y-2 rounded-2xl px-3 py-2 text-sm ${mine ? 'rounded-br-md bg-accent text-white' : 'rounded-bl-md bg-bg-sidebar text-ink'}")
  })

  it('events are small centred pills, a problem tinted red; no full-width green bars', () => {
    expect(SRC).toContain('mx-auto flex w-fit max-w-[90%] items-center gap-1 rounded-full px-3 py-1 text-center text-xs font-semibold')
    expect(SRC).not.toMatch(/bg-emerald-500\/10|max-w-\[85%\]/)
  })

  it('what each event says', () => {
    expect(orderEvent({ delivery_state: 'received' }, 'Ozola')).toEqual({ text: t('delivery.clientReceived'), problem: false })
    expect(orderEvent({ fit_state: 'fitted' }, 'Ozola')).toEqual({ text: t('feedback.clientFitted'), problem: false })
    expect(orderEvent({ fit_state: 'adjust' }, 'Ozola')?.text).toBe(t('feedback.clientAdjust'))
    expect(orderEvent({ review_of: 'm2', review_state: 'approved' }, 'Ozola')).toEqual({ text: t('orders.reviewApproved'), problem: false })
    expect(orderEvent({ delivery_state: 'problem', delivery_reason: 'damaged' }, 'Ozola')?.problem).toBe(true)
    expect(orderEvent({}, 'Ozola')).toBeNull()
  })

  it('a review answered is said once, in its pill; the bubble says only "waiting"', () => {
    expect(SRC).toContain('{m.needs_review && !answer && (')
  })
})

describe("the client's conversation is on the job page once", () => {
  it('above the tabs (JobOrderThread), once; not in the Conversation tab', () => {
    const panel = read('components/JobDetail/JobDetailPanel.tsx')
    expect(panel.match(/<JobOrderThread /g)).toHaveLength(1)
    const view = read('components/JobDetail/JobReadView.tsx')
    expect(view).not.toMatch(/OrderThread/)
    const tab = view.slice(view.indexOf("{tab === 'conversation' && ("), view.indexOf("{tab === 'files' && ("))
    expect(tab).toContain('<JobConversation ')
  })

  it("the Conversation tab reads job_thread, which holds the team's messages only, never the client's", () => {
    const sql = readFileSync(join(__dirname, '../../../../../sql/160_step_threads.sql'), 'utf8')
    const fn = sql.slice(sql.indexOf('create function public.job_thread('), sql.indexOf('revoke execute on function public.job_thread'))
    expect(fn).toContain('from public.messages m')
    expect(fn).not.toMatch(/client_order_message/)
  })
})
