/**
 * Reports -> Step times (docs/PLAN-STATS.md part 1, sql/185) and the ready-date
 * line (part 2, sql/186): the screen states. The owner sees the groups with
 * their medians, "too few to say", the outliers line, the steps waiting now
 * with who; someone with View statistics only sees no person anywhere and no
 * "By person"; working hours not set says so; a database without 185 says
 * "not available yet"; a refusal says who may see it. The job page's line:
 * the date, "at the latest", the amber days after the due date, "not enough
 * history", nothing for a finished job; only owners and admins ask for it.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { format } from 'date-fns'
import { t, dateLocale } from '@/lib/i18n'
import type { StepDurationRow, WaitingStepRow } from '@shared/stats/stepTimes'
import type { ReadyEstimate } from '@shared/schedule/readyEstimate'

const perms = { isOwner: true, isOrgAdmin: false }
const estimateAnswer: { data: ReadyEstimate | null | undefined } = { data: undefined }
const asked: { jobId: string | null; enabled: boolean }[] = []

vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ ...perms, can: () => true }) }))
vi.mock('../../hooks/useClinicProfiles', () => ({ useClinicProfiles: () => ({ data: [{ id: 'mari', full_name: 'Mari Tamm' }] }) }))
vi.mock('../../context/PipelineContext', () => ({ usePipeline: () => ({ stageMap: { disain: { label: 'Design' }, freesimine: { label: 'Milling' } } }) }))
vi.mock('../../lib/stepTimes', () => ({
  useStepDurations: () => ({ data: undefined, isLoading: false }),
  useWaitingSteps: () => ({ data: undefined, isLoading: false }),
  useReadyEstimate: (jobId: string, enabled: boolean) => { asked.push({ jobId, enabled }); return estimateAnswer },
}))

const { StepTimesView } = await import('./StepTimesView')
const { ReadyEstimateText, ReadyEstimateLine } = await import('../JobDetail/ReadyEstimate')

let seq = 0
const row = (o: Partial<StepDurationRow>): StepDurationRow => ({
  node_id: `n${++seq}`, job_id: 'j1', job_code: 'RIG-0042', stage_key: 'disain', kind: 'Crown', item_count: 1, teeth: 1,
  person: 'mari', done_at: '2026-11-10T10:00:00Z', started: true, redone: false,
  work_hours: 2, wait_hours: 0.5, lead_hours: 2.5, work_outlier: false, wait_outlier: false, lead_outlier: false,
  calendar_hours: false, ...o,
})
const ROWS = [
  ...[2, 2, 2, 3, 3].map(w => row({ work_hours: w })),
  row({ work_hours: 90, lead_hours: 91, work_outlier: true, lead_outlier: true }),
  row({ stage_key: 'freesimine', started: false, work_hours: null, lead_hours: 2 }),
]
const WAITING: WaitingStepRow[] = [{
  node_id: 'w1', job_id: 'j2', job_code: 'RIG-0043', stage_key: 'freesimine', kind: 'Crown', item_count: 2, people: ['mari'],
  became_now: '2026-12-01T08:00:00Z', waiting_hours: 30, started: false, due_at: null, calendar_hours: false,
}]
const ok = <T,>(rows: T[]) => ({ state: 'ok' as const, rows })
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const NOW = new Date('2026-11-20T12:00:00')
const view = (data: Parameters<typeof StepTimesView>[0]['data']) =>
  text(renderToStaticMarkup(<StepTimesView window={{ from: '2026-11-01', to: '2026-11-30' }} data={data} now={NOW} />))

describe('Reports -> Step times', () => {
  it('the owner: medians and 80 %, too few to say, the outliers, who waits, the CSV button', () => {
    perms.isOwner = true
    const s = view({ rows: ok(ROWS), trend: ok(ROWS), waiting: ok(WAITING) })
    expect(s).toContain(t('stepTimes.title'))
    expect(s).toContain('Design')
    expect(s).toContain(t('stepTimes.hours', { n: 2 }))
    expect(s).toContain(t('stepTimes.p80', { h: t('stepTimes.hours', { n: 3 }) }))
    expect(s).toContain(t('stepTimes.tooFew', { min: 5 }))
    expect(s).toContain(t('stepTimes.outliers', { n: 1 }))
    expect(s).toContain(t('stepTimes.basis', { n: 7, started: 6 }))
    expect(s).toContain(t('stepTimes.byPerson'))
    expect(s).toContain('RIG-0043')
    expect(s).toContain('Mari Tamm')
    expect(s).toContain(t('stepTimes.exportCsv'))
    expect(s).not.toContain(t('stepTimes.calendarHours'))
  })

  it('View statistics without being an admin: no person, no "By person"', () => {
    perms.isOwner = false
    perms.isOrgAdmin = false
    const anon = ROWS.map(r => ({ ...r, person: null, job_id: null, job_code: null }))
    const s = view({ rows: ok(anon), trend: ok(anon), waiting: ok(WAITING.map(w => ({ ...w, people: null, job_code: null }))) })
    expect(s).not.toContain(t('stepTimes.byPerson'))
    expect(s).not.toContain('Mari Tamm')
    expect(s).not.toContain(t('stepTimes.people'))
    expect(s).toContain('Design')
    perms.isOwner = true
  })

  it('working hours not set: it says the hours are calendar hours', () => {
    const s = view({ rows: ok(ROWS.map(r => ({ ...r, calendar_hours: true }))), trend: ok([]), waiting: ok([]) })
    expect(s).toContain(t('stepTimes.calendarHours'))
    expect(s).toContain(t('stepTimes.nothingWaiting'))
  })

  it('an empty period, a database without step times, a refusal', () => {
    expect(view({ rows: ok([]), trend: ok([]), waiting: ok([]) })).toContain(t('stepTimes.none'))
    expect(view({ rows: { state: 'missing' }, trend: { state: 'missing' }, waiting: { state: 'missing' } })).toContain(t('app.notAvailableYet'))
    expect(view({ rows: { state: 'refused' }, trend: { state: 'refused' }, waiting: { state: 'refused' } })).toContain(t('stepTimes.noPermission'))
  })
})

const est = (o: Partial<ReadyEstimate>): ReadyEstimate => ({
  job_id: 'j1', estimate_at: '2026-12-04T10:00:00', latest_at: '2026-12-08T12:00:00', due_at: '2026-12-02T16:00:00',
  open_steps: 3, from_work: 2, from_lead: 0, from_usual: 1, unknown_steps: 0, calendar_hours: false, ...o,
})
const day = (iso: string) => format(new Date(iso), 'EEE d MMM', { locale: dateLocale })

describe('the job page line', () => {
  it('"Estimated ready: Fri 4 Dec", at the latest, and in amber the days after the due date', () => {
    const html = renderToStaticMarkup(<ReadyEstimateText estimate={est({})} />)
    const s = text(html)
    expect(s).toContain(t('readyEstimate.line', { date: day('2026-12-04T10:00:00') }))
    expect(s).toContain(t('readyEstimate.latest', { date: day('2026-12-08T12:00:00') }))
    expect(s).toContain(t('readyEstimate.late', { n: 2 }))
    expect(html).toContain('amber')
  })

  it('before the due date: no amber; not enough history; nothing for a finished job', () => {
    expect(text(renderToStaticMarkup(<ReadyEstimateText estimate={est({ due_at: '2026-12-10T10:00:00' })} />))).not.toContain(t('readyEstimate.late', { n: 2 }))
    expect(text(renderToStaticMarkup(<ReadyEstimateText estimate={est({ estimate_at: null, unknown_steps: 1 })} />))).toContain(t('readyEstimate.notEnough'))
    expect(renderToStaticMarkup(<ReadyEstimateText estimate={est({ open_steps: 0, estimate_at: null })} />)).toBe('')
  })

  it('only owners and admins ask for it', () => {
    asked.length = 0
    estimateAnswer.data = est({})
    perms.isOwner = false
    perms.isOrgAdmin = false
    expect(renderToStaticMarkup(<ReadyEstimateLine jobId="j1" />)).toBe('')
    expect(asked.at(-1)).toEqual({ jobId: 'j1', enabled: false })
    perms.isOrgAdmin = true
    expect(renderToStaticMarkup(<ReadyEstimateLine jobId="j1" />)).toContain('data-ready-estimate')
    expect(asked.at(-1)).toEqual({ jobId: 'j1', enabled: true })
  })
})
