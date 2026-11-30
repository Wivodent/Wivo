/**
 * The job's Conversation, its step threads and the job page's tabs (sql/160,
 * docs/WORK-STEPS-PLAN.md §14), drawn on the server with the hooks mocked: a
 * smoke test that what is drawn says what the messages say.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@/lib/i18n'

const STAGE_D = 'row-d', STAGE_P = 'row-p'
const MESSAGES = [
  { id: 'm1', body: 'Patient wants it brighter than A2.', author_id: 'dl', author_name: 'Dr. Meeme Luks', author_org: null, is_question: false, resolved_at: null,
    created_at: '2026-11-30T09:12:00Z', edited_at: null, mine: false, file_id: null, file_name: null, file_type: null },
  { id: 'm2', body: 'Design done. @Mari-Liis Tamm margin on 12 is thin.', author_id: 'te', author_name: 'Tehnik', author_org: null, is_question: false,
    resolved_at: null, created_at: '2026-11-30T11:40:00Z', edited_at: null, mine: false, file_id: 'f1', file_name: 'veneers.stl', file_type: 'design',
    job_stage_id: STAGE_D, stage_key: 'disain', kind: 'comment', mentions: ['ml'] },
  { id: 'm3', body: 'Margin on 12 is thin, print it slow.', author_id: 'te', author_name: 'Tehnik', author_org: null, is_question: false,
    resolved_at: null, created_at: '2026-11-30T12:00:00Z', edited_at: null, mine: false, file_id: null, file_name: null, file_type: null,
    job_stage_id: STAGE_P, stage_key: 'print', kind: 'handover', handover_from: STAGE_D, handover_from_key: 'disain', mentions: [] },
]
vi.mock('@/hooks/useJobConversation', () => ({
  useConversation: () => ({ data: MESSAGES, isLoading: false }),
  usePostJobMessage: () => ({ mutateAsync: async () => {}, isPending: false }),
}))
vi.mock('@/hooks/usePartners', () => ({ useResolveQuestion: () => ({ mutate: () => {} }) }))
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'ml' } }) }))
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }))
vi.mock('@/lib/uploadQueue', () => ({ useUploadTask: () => null, pendingAttachment: () => null, enqueueUpload: () => '', dismissUpload: () => {} }))
vi.mock('@/lib/restartGuard', () => ({ useHoldRestart: () => {} }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }), useSettings: () => ({ settings: {} }) }))

const { JobConversation, messageCounts } = await import('./JobConversation')
const { JobPageTabs } = await import('../JobDetail/JobPageTabs')

const node = (id: string, stageKey: string, position: number, people: string[], itemIds = ['V']) =>
  ({ id, rowId: id, stageKey, position, people, itemIds, skipped: false, doneAt: position === 0 ? 'x' : null })
const NODES = [node(STAGE_D, 'disain', 0, ['te']), node(STAGE_P, 'print', 1, ['ml']), node('row-l', 'kihtimine', 2, ['an'])]
const PEOPLE = [{ id: 'ml', name: 'Mari-Liis Tamm' }, { id: 'te', name: 'Tehnik' }, { id: 'an', name: 'Anna Lepp' }, { id: 'dl', name: 'Dr. Meeme Luks' }]
const LABEL: Record<string, string> = { disain: 'Disain', print: 'Printimine', kihtimine: 'Kihtimine' }
const view = {
  nodes: NODES, items: [{ id: 'V', color: '#6d4fd8', label: 'Veneer 13–11' }], caseItems: [],
  labels: { stage: (k: string) => ({ label: LABEL[k] ?? k, icon: null }), person: (id: string) => { const p = PEOPLE.find(x => x.id === id); return p ? { name: p.name, named: true } : null } },
  people: PEOPLE, stageKeys: Object.keys(LABEL),
  states: new Map([[STAGE_D, 'done'], [STAGE_P, 'now'], ['row-l', 'waiting']]) as Map<string, 'done' | 'now' | 'waiting' | 'skipped'>,
  flow: true, nodeName: (n: { stageKey: string }) => `${LABEL[n.stageKey]} · Veneer 13–11`,
} as never

describe('the Conversation', () => {
  it('every message with its step chip; filters All · Whole job · each step · @ Me; a mention of me highlighted', () => {
    const html = renderToStaticMarkup(<JobConversation jobId="j" view={view} />)
    expect(html).toContain(t('chat.conversation'))
    for (const chip of [t('chat.all'), t('chat.wholeJob'), 'Disain', 'Printimine', `@ ${t('chat.me')}`]) expect(html).toContain(chip)
    expect(html).toContain('Disain · Veneer 13–11')
    expect(html).toContain('<mark class="rounded px-0.5 font-semibold bg-amber-200 text-ink">@Mari-Liis Tamm</mark>')
    expect(html).toContain(t('chat.handoverFrom', { step: 'Disain' }))
    expect(html).toContain(t('chat.postingTo'))
    expect(html).toContain(t('partners.askAsQuestion'))
  })

  it('a step thread: its head, who else hears of it, the handover first, only its messages', () => {
    const html = renderToStaticMarkup(<JobConversation jobId="j" view={view} stageId={STAGE_P} compact />)
    expect(html).toContain('Printimine · Veneer 13–11')
    expect(html).toContain(t('chat.peopleOnStep'))
    expect(html).toContain(t('chat.stepBefore', { step: 'Disain' }))
    expect(html).toContain(t('chat.stepAfter', { step: 'Kihtimine' }))
    expect(html).toContain('Margin on 12 is thin, print it slow.')
    expect(html).not.toContain('Patient wants it brighter')
    expect(html).not.toContain(t('chat.postingTo'))
  })

  it('counts messages per node for the speech bubbles', () => {
    expect([...messageCounts(MESSAGES as never)]).toEqual([[STAGE_D, 1], [STAGE_P, 1]])
  })
})

describe('the job page tabs', () => {
  it('Details · Conversation · Files · History, with the unread, @ and file counts', () => {
    const html = renderToStaticMarkup(<JobPageTabs tab="details" onTab={() => {}} idBase="x"
      counts={{ unread: 3, mentions: 1, files: 5, history: 4 }} />)
    expect(html.match(/role="tab"/g)).toHaveLength(4)
    expect(html).toContain('aria-selected="true"')
    for (const k of ['jobTabs.details', 'jobTabs.conversation', 'jobTabs.files', 'jobTabs.history'] as const) expect(html).toContain(t(k))
    expect(html).toContain(`aria-label="${t('jobTabs.unread', { n: 3 })}"`)
    expect(html).toContain(`aria-label="${t('jobTabs.mentioned', { n: 1 })}"`)
    expect(html).toContain('>5</span>')
  })
})
