/**
 * A step-by-step (flow) job on the Jobs board (Dentiks 2.4.2): its card has
 * no stage arrows, does not drag, and a drop on another column does not move
 * it; nor does a card whose job is not known yet (its rows not come). Its
 * steps are marked done on the job's page (sql/159).
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Job } from '../../types/job'
import { movableOnBoard, type BoardFlows } from '../../lib/jobFlow'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }))
vi.mock('../../stores/useSettings', () => ({ useSettings: () => ({ settings: {} }), useWorkTypes: () => ({ hex: () => '#123456' }) }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis', stages: [] }) }))
vi.mock('../../hooks/useCustomers', () => ({ useCustomers: () => ({ data: [] }) }))
vi.mock('../../hooks/useClinicProfiles', () => ({ useClinicProfiles: () => ({ data: [] }) }))
vi.mock('../../lib/sound', () => ({ playSound: () => {} }))
vi.mock('./JobCard', () => ({
  JobCard: ({ job, onStageChange }: { job: Job; onStageChange?: unknown }) => <span>{job.id}:{onStageChange ? 'ARROWS' : 'NO-ARROWS'}</span>,
}))
vi.mock('./RevisionBoardCard', () => ({ RevisionBoardCard: () => null }))
vi.mock('./MergedValmisCard', () => ({ MergedValmisCard: ({ job }: { job: Job }) => <span>MERGED-{job.id}</span> }))

const { BoardColumn, dropAction } = await import('./BoardColumn')

const job = (id: string, status = 'disain', extra: Record<string, unknown> = {}) =>
  ({ id, status, patsient: 'Anna', too: 'Kroon', work_items: [], revisions: [], ...extra }) as unknown as Job

const flows: BoardFlows = {
  rows: new Map([['flow', [{ id: 'n1', stageKey: 'disain', position: 0, itemIds: ['w1'], people: [], skipped: false, doneAt: null }]]]),
  asked: new Set(['flow', 'plain']),
}

describe('movableOnBoard', () => {
  it('a flow job: never; a job read and not a flow job: yes', () => {
    expect(movableOnBoard('flow', flows, false)).toBe(false)
    expect(movableOnBoard('flow', flows, true)).toBe(false)
    expect(movableOnBoard('plain', flows, false)).toBe(true)
  })

  it('not known yet (first paint, a job just added): no, so the arrows never show for a moment on a flow job', () => {
    expect(movableOnBoard('plain', undefined, false)).toBe(false)
    expect(movableOnBoard('new', flows, false)).toBe(false)
  })

  it('the rows could not be read: offered, and the database\'s refusal is explained (lib/stageMoveError)', () => {
    expect(movableOnBoard('plain', undefined, true)).toBe(true)
    expect(movableOnBoard('new', flows, true)).toBe(true)
  })
})

describe('dropAction', () => {
  const data = (jobId: string, revId = '') => (k: 'jobId' | 'revId') => (k === 'jobId' ? jobId : revId)
  const movable = (id: string) => id !== 'flow'

  it('a flow job dropped on another column: nothing moves', () => {
    expect(dropAction(data('flow'), false, movable)).toBeNull()
  })

  it('a job that may move: moves; into a closed column: does not', () => {
    expect(dropAction(data('plain'), false, movable)).toEqual({ jobId: 'plain' })
    expect(dropAction(data('plain'), true, movable)).toBeNull()
  })

  it('a revision moves itself, as before; nothing dragged: nothing', () => {
    expect(dropAction(data('flow', 'r1'), true, movable)).toEqual({ jobId: 'flow', revId: 'r1' })
    expect(dropAction(data(''), false, movable)).toBeNull()
  })
})

describe('the board column', () => {
  const column = (jobs: Job[], wide = false) => renderToStaticMarkup(
    <BoardColumn stage={{ key: wide ? 'valmis' : 'disain', label: 'X', hex: '#000' } as never} wide={wide}
      entries={jobs.map(j => ({ type: 'job' as const, job: j }))}
      onJobClick={() => {}} onStageChange={() => {}}
      flows={flows.rows} movable={id => movableOnBoard(id, flows, false)} />,
  )
  const draggableOf = (html: string, marker: string) => {
    const at = html.indexOf(marker)
    const open = html.lastIndexOf('<div', at)
    return /draggable="(true|false)"/.exec(html.slice(open, at))?.[1]
  }

  it('a flow job\'s card: no arrows, not draggable; a plain job\'s: as before', () => {
    const html = column([job('flow'), job('plain')])
    expect(html).toContain('flow:NO-ARROWS')
    expect(html).toContain('plain:ARROWS')
    expect(draggableOf(html, 'flow:NO-ARROWS')).toBe('false')
    expect(draggableOf(html, 'plain:ARROWS')).toBe('true')
  })

  it('a job not known yet: no arrows until its rows have come', () => {
    expect(column([job('new')])).toContain('new:NO-ARROWS')
  })

  it('the Done column\'s merged card of a flow job does not drag either', () => {
    const done = job('flow', 'valmis', { revisions: [{ id: 'r1', status: 'valmis' }] })
    const html = column([done], true)
    expect(draggableOf(html, 'MERGED-flow')).toBe('false')
  })

  it('read only (no onStageChange): nothing moves, flow or not', () => {
    const html = renderToStaticMarkup(
      <BoardColumn stage={{ key: 'disain', label: 'X', hex: '#000' } as never}
        entries={[{ type: 'job', job: job('plain') }]} onJobClick={() => {}}
        flows={flows.rows} movable={() => true} />,
    )
    expect(html).toContain('plain:NO-ARROWS')
  })
})
