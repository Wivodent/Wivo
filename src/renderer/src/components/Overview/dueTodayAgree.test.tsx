/**
 * Overview's three answers to "what is due today" agree (Kevin, 2026-12-14):
 * the Due today tile, Today's plan ("n jobs due") and the Due today list.
 * One definition (lib/deadlines): due today = not done, due date today;
 * overdue = not done, due before now. They once said 0, "1 job due" and two
 * jobs at 16:00 on the same screen.
 *
 * The real OverviewView, drawn at 12:00 on Monday 14 December 2026, on:
 *   a  due today 09:00, open: due today, and late (earlier today)
 *   b  due today 16:00, open: due today
 *   c  due today 10:00, done: not due (finished work)
 *   d  due yesterday 16:00, open: overdue, not due today
 *   e  due tomorrow 10:00, open, with a remake due today 15:00, open: the remake is due today
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@/lib/i18n'
import type { Job } from '../../types/job'

// Vite defines it in the app; the Overview's status bar prints it.
vi.stubGlobal('__APP_VERSION__', 'test')

const STAGES = [
  { key: 'disain', label: 'Design', hex: '#7c6cd8' },
  { key: 'freesimine', label: 'Milling', hex: '#2b8a9a' },
  { key: 'valmis', label: 'Ready', hex: '#3a9a5b' },
]
vi.mock('../../context/PipelineContext', () => ({
  usePipeline: () => ({ stages: STAGES, stageMap: Object.fromEntries(STAGES.map(s => [s.key, s])), doneStageKey: 'valmis' }),
}))
vi.mock('../../hooks/usePatients', () => ({ usePatients: () => ({ data: [] }) }))
vi.mock('../../hooks/useVisits', () => ({ useVisits: () => ({ data: [] }) }))
vi.mock('../../hooks/useInvoices', () => ({ usePayments: () => ({ data: [] }), useInvoices: () => ({ data: [] }) }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ displayName: 'Kevin' }) }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => false, sees: () => true }) }))
vi.mock('../../stores/useSettings', () => ({
  useSettings: () => ({ settings: { kliinilineRezhiim: false, laboriRezhiim: true, ajajoonAlgus: 8, ajajoonLopp: 18, materialPrices: {} } }),
  useWorkTypes: () => ({ hex: () => '#888888' }),
  useVisitTypes: () => ({ hex: () => '#888888' }),
}))
vi.mock('recharts', () => {
  const Box = ({ children }: { children?: unknown }) => children ?? null
  return { PieChart: Box, Pie: Box, Cell: () => null, ResponsiveContainer: Box }
})

const job = (id: string, valmis_aeg: string, status: string, over: Partial<Job> = {}): Job => ({
  id, job_code: `TF-${id}`, patsient: `Patient ${id.toUpperCase()}`, too: 'Crown', hambad: '11',
  status, valmis_aeg, kuupaev: '2026-12-01', work_items: [{ id: `${id}1`, too: 'Crown', hambad: '11' }],
  revisions: [], ...over,
} as unknown as Job)

const JOBS = [
  job('a', '2026-12-14T09:00:00', 'disain'),
  job('b', '2026-12-14T16:00:00', 'freesimine'),
  job('c', '2026-12-14T10:00:00', 'valmis'),
  job('d', '2026-12-13T16:00:00', 'disain'),
  job('e', '2026-12-15T10:00:00', 'disain', {
    revisions: [{ id: 'r1', ts: '2026-12-10T10:00:00', note: 'Remake', deadline: '2026-12-14T15:00:00', status: 'disain' }],
  } as Partial<Job>),
]

describe('Overview: the tile, Today\'s plan and the Due today list agree', () => {
  beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-14T12:00:00')) })
  afterAll(() => { vi.useRealTimers() })

  it('three due today (a, the remake, b), finished work and other days left out; a in red', async () => {
    const { OverviewView } = await import('./OverviewView')
    const html = renderToStaticMarkup(<OverviewView jobs={JOBS} loading={false} onJobClick={() => {}} onNavigate={() => {}} />)

    // The tile: its label, then its number.
    const tile = html.slice(html.indexOf(t('overview.dueToday')))
    expect(tile.match(/>(\d+)</)?.[1]).toBe('3')

    // Today's plan.
    const plan = html.match(/data-day-plan-count="">([^<]*)</)?.[1]
    expect(plan).toBe(t('overview.dueJobJobs', { totalJobs: 3 }))

    // The list: the same three, earliest first; the one due before now in the late colour.
    const list = html.match(/<ul[^>]*data-due-today="">([\s\S]*?)<\/ul>/)?.[1] ?? ''
    const rows = [...list.matchAll(/<li>[\s\S]*?<\/li>/g)].map(m => m[0])
    expect(rows).toHaveLength(3)
    expect(rows.map(r => r.match(/>(\d\d:\d\d)</)?.[1])).toEqual(['09:00', '15:00', '16:00'])
    expect(rows[0]).toContain('text-late-ink')
    expect(rows[1]).not.toContain('text-late-ink')
    expect(list).toContain('TF-a')
    expect(list).toContain('TF-e')
    expect(list).toContain('TF-b')
    expect(list).not.toContain('TF-c')
    expect(list).not.toContain('TF-d')

    // Overdue: not done and due before now — yesterday's d and this morning's a.
    expect(html).toContain(t('overview.overdueJobIsJobsAre', { stats: { overdue: [1, 2] }, overdueCount: 2 }))
  })
})
