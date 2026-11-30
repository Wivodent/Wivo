/**
 * Files on the job page say where each came from (2026-11-30, from testing):
 * a chip for the step in that item's colour ("Disain · Veneer 13–11", or
 * Whole job), a link to the thread whose message brought it, and filter chips
 * by step as in Conversation. A partner sees none of it.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@/lib/i18n'

const STAGE_D = 'row-d', STAGE_P = 'row-p'
const file = (id: string, name: string, stage: string | null) => ({
  id, type: 'design', version: 1, supersedes: null, is_active: true, completed: true, size: 2048,
  file_name: name, uploaded_at: '2026-11-30T11:40:00Z', uploaded_by_name: 'Tehnik', uploaded_by_org_name: null,
  job_stage_id: stage, stage_key: stage === STAGE_D ? 'disain' : stage === STAGE_P ? 'print' : null,
})
const FILES = [
  file('f1', 'veneers.stl', STAGE_D),     // sent in the Disain thread
  file('f2', 'margin.jpg', STAGE_D),      // a handover's file: on Disain (done), its message on Print
  file('f3', 'referral.pdf', null),       // the Whole job, sent in the Conversation
  file('f4', 'scan.stl', null),           // the Whole job, added in Files
  { ...file('f5', 'order 1.stl', null), uploaded_by_name: null, from_client: true },  // sent by the Network client (sql/163)
]
const MESSAGES = [
  { id: 'm1', file_id: 'f1', file_name: 'veneers.stl', job_stage_id: STAGE_D, stage_key: 'disain', kind: 'comment' },
  { id: 'm2', file_id: 'f2', file_name: 'margin.jpg', job_stage_id: STAGE_P, stage_key: 'print', kind: 'handover', handover_from: STAGE_D },
  { id: 'm3', file_id: 'f3', file_name: 'referral.pdf', job_stage_id: null, stage_key: null, kind: 'comment' },
]

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({ data: queryKey[0] === 'job_files' ? FILES : undefined, error: null }),
  useQueryClient: () => ({ invalidateQueries: () => {} }),
}))
vi.mock('@/hooks/useJobConversation', () => ({ useConversation: (id: string | null) => ({ data: id ? MESSAGES : [] }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => false }) }))
vi.mock('../../hooks/useRealtimeInvalidate', () => ({ useRealtimeInvalidate: () => {} }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ stageMap: { disain: { label: 'Disain' }, print: { label: 'Printimine' } } }) }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../lib/uploadQueue', () => ({ useJobUploads: () => [], onUploadDone: () => () => {} }))

const { JobFiles, fileOrigin, fileStepChips } = await import('./JobFiles')

const LABEL: Record<string, string> = { disain: 'Disain', print: 'Printimine' }
const node = (id: string, stageKey: string, position: number) =>
  ({ id, rowId: id, stageKey, position, people: [], itemIds: ['V'], skipped: false, doneAt: null })
const view = {
  nodes: [node(STAGE_D, 'disain', 0), node(STAGE_P, 'print', 1)],
  items: [{ id: 'V', color: '#6d4fd8', label: 'Veneer 13–11' }], caseItems: [],
  labels: { stage: (k: string) => ({ label: LABEL[k] ?? k, icon: null }), person: () => null },
  people: [], stageKeys: Object.keys(LABEL), states: new Map(), flow: true,
  nodeName: (n: { stageKey: string }) => `${LABEL[n.stageKey]} · Veneer 13–11`,
} as never

describe('where a file came from', () => {
  it('its step, and the thread of the message that brought it (a handover: the next step\'s thread)', () => {
    expect(fileOrigin(FILES[0], view, MESSAGES as never)).toMatchObject({ thread: STAGE_D, threadStep: 'Disain' })
    expect(fileOrigin(FILES[0], view, MESSAGES as never).node?.stageKey).toBe('disain')
    expect(fileOrigin(FILES[1], view, MESSAGES as never)).toMatchObject({ thread: STAGE_P, threadStep: 'Printimine' })
    expect(fileOrigin(FILES[2], view, MESSAGES as never)).toMatchObject({ node: null, thread: 'job' })
    expect(fileOrigin(FILES[3], view, MESSAGES as never)).toMatchObject({ node: null, thread: null })
    // A message whose node is gone (Edit flow removed it) has no thread to open.
    expect(fileOrigin(FILES[0], view, [{ ...MESSAGES[0], job_stage_id: 'row-gone' }] as never).thread).toBeNull()
  })

  it('the step chips: each step with files, in flow order, with its count', () => {
    expect(fileStepChips(FILES, view).map(c => [c.node.stageKey, c.n])).toEqual([['disain', 2]])
  })

  it('the team sees the step chip in the item\'s colour, Whole job, the thread links and the step filter', () => {
    const html = renderToStaticMarkup(<JobFiles jobId="j1" steps={{ view, onOpenConversation: () => {} }} />)
    expect(html.split('Disain · Veneer 13–11').length - 1).toBe(2)
    expect(html).toMatch(/background:#6d4fd81f;border-color:#6d4fd8/)
    expect(html.split(`>${t('chat.wholeJob')}<`).length - 1).toBeGreaterThanOrEqual(2)
    expect(html).toContain(t('files.fromThread', { step: 'Disain' }))
    expect(html).toContain(t('files.fromThread', { step: 'Printimine' }))
    expect(html).toContain(t('files.fromConversation'))
    expect(html).toContain(`aria-label="${t('files.showStep')}"`)
  })

  it('a file the Network client sent says From client (sql/163)', () => {
    const html = renderToStaticMarkup(<JobFiles jobId="j1" steps={{ view }} />)
    expect(html.split(`>${t('files.fromClient')}<`).length - 1).toBe(1)
    expect(html).toContain(t('files.uploadedBy', { who: t('files.theClient'), when: '' }).split(',')[0].trim())
  })

  it('a partner sees none of it', () => {
    const html = renderToStaticMarkup(<JobFiles jobId="j1" partner steps={{ view }} />)
    expect(html).not.toContain('Veneer 13–11')
    expect(html).not.toContain(t('files.showStep'))
    expect(html).not.toContain(t('files.fromConversation'))
  })
})
