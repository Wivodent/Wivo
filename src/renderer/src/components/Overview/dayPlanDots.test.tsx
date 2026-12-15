/**
 * Today's plan says what its dots are (Kevin, 2026-12-15): visits and due jobs
 * in their own colours with a legend, and the line under the title counts the
 * same dots ("2 visits · 1 due"). A cancelled visit is no dot and no count; a
 * finished job is a grey dot, not counted as due.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@/lib/i18n'
import type { Job } from '../../types/job'
import type { Visit } from '../../types/visit'

const STAGES = [{ key: 'disain', label: 'Design', hex: '#7c6cd8' }, { key: 'valmis', label: 'Ready', hex: '#3a9a5b' }]
vi.mock('../../context/PipelineContext', () => ({
  usePipeline: () => ({ stages: STAGES, stageMap: Object.fromEntries(STAGES.map(s => [s.key, s])), doneStageKey: 'valmis' }),
}))
vi.mock('../../stores/useSettings', () => ({
  useSettings: () => ({ settings: { ajajoonAlgus: 8, ajajoonLopp: 18 } }),
  useWorkTypes: () => ({ hex: () => '#888888' }),
  useVisitTypes: () => ({ hex: () => '#888888' }),
}))

const job = (id: string, valmis_aeg: string, status: string): Job => ({
  id, job_code: `TF-${id}`, patsient: `Patient ${id}`, too: 'Crown', hambad: '11', status, valmis_aeg, kuupaev: '2026-12-01',
  work_items: [{ id: `${id}1`, too: 'Crown', hambad: '11' }], revisions: [],
} as unknown as Job)
const visit = (id: string, algus: string, staatus: string): Visit => ({
  id, algus, staatus, patsient: `Visitor ${id}`, arst: 'Dr Saar', tyyp: null, kestus_min: 30, markus: null,
} as unknown as Visit)

describe('Today\'s plan: the dots, their legend and their count agree', () => {
  it('two visits and one job due; the cancelled visit and the finished job not counted', async () => {
    const { DayTimeline } = await import('./DayTimeline')
    const day = new Date('2026-12-14T00:00:00')
    const html = renderToStaticMarkup(
      <DayTimeline day={day} now={new Date('2026-12-14T07:00:00')} onDayChange={() => {}} onJobClick={() => {}} patients={[]}
        jobs={[job('a', '2026-12-14T11:00:00', 'disain'), job('b', '2026-12-14T15:00:00', 'valmis')]}
        visits={[visit('v1', '2026-12-14T09:00:00', 'planeeritud'), visit('v2', '2026-12-14T13:30:00', 'toimunud'), visit('v3', '2026-12-14T10:00:00', 'tuhistatud')]} />,
    )
    const count = html.match(/data-day-plan-count="">([^<]*)</)?.[1]
    expect(count).toBe(`${t('overview.visitVisits', { totalVisits: 2 })} · ${t('overview.planDue', { n: 1 })}`)

    const dots = [...html.matchAll(/data-plan-dot="(\w+)"/g)].map(m => m[1])
    expect(dots.sort()).toEqual(['done', 'done', 'due', 'visit'])  // v2 took place, b is finished

    const legend = [...html.matchAll(/data-plan-legend-item="(\w+)"/g)].map(m => m[1])
    expect(legend).toEqual(['visit', 'due', 'done'])  // only the colours there are
    expect(html).not.toContain('Visitor v3')
  })

  it('a laboratory (no visits): the plain "n jobs due", as the Due today tile', async () => {
    const { DayTimeline } = await import('./DayTimeline')
    const html = renderToStaticMarkup(
      <DayTimeline day={new Date('2026-12-14T00:00:00')} now={new Date('2026-12-14T07:00:00')} onDayChange={() => {}} onJobClick={() => {}}
        patients={[]} visits={[]} jobs={[job('a', '2026-12-14T11:00:00', 'disain')]} />,
    )
    expect(html.match(/data-day-plan-count="">([^<]*)</)?.[1]).toBe(t('overview.dueJobJobs', { totalJobs: 1 }))
  })
})
