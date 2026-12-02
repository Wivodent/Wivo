/**
 * Reports -> Step times (docs/PLAN-STATS.md part 1, sql/185): how long each
 * step takes in this lab, by step, by kind of work and (owners and admins
 * only) by person, over the page's period; a small trend; the steps waiting
 * longest now; the steps that took much longer than usual; the CSV (audited).
 *
 * Medians and 80th percentiles of work, wait and lead time, never averages. A
 * group of fewer than 5 shows its count and "too few to say". The lab's own
 * durations only: nothing about a patient, nothing recommended.
 */
import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Download, AlertTriangle, Clock } from 'lucide-react'
import {
  groupSteps, outlierRows, trendsByStep, hoursParts, monthBefore, TOO_FEW,
  type GroupBy, type StepDurationRow, type StepGroup, type Typical, type Trend, type WaitingStepRow,
} from '@shared/stats/stepTimes'
import { useStepDurations, useWaitingSteps, type Loaded } from '../../lib/stepTimes'
import { usePermissions } from '../../hooks/usePermissions'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { usePipeline } from '../../context/PipelineContext'
import { auditedCsvExport } from '../../lib/exportAudit'
import type { CsvColumn } from '@shared/export/csv'
import { t, dateLocale } from '@/lib/i18n'

/** Hours as people read them ("45 min", "3.5 h"). */
export function hoursText(h: number | null): string {
  const p = hoursParts(h)
  if (!p) return '–'
  return p.unit === 'min' ? t('stepTimes.minutes', { n: p.value }) : t('stepTimes.hours', { n: p.value })
}

/** The window's days for the database: 'yyyy-MM-dd' or null (open). */
export interface StepWindow { from: string | null; to: string | null }

interface Props {
  window: StepWindow
  /** Test and preview seam: rows instead of the database. */
  data?: { rows: Loaded<StepDurationRow>; trend: Loaded<StepDurationRow>; waiting: Loaded<WaitingStepRow> }
  /** Test and preview seam: "now", for the trend's month. */
  now?: Date
}

export function StepTimesView({ window: win, data, now = new Date() }: Props) {
  const { isOwner, isOrgAdmin } = usePermissions()
  const admin = isOwner || isOrgAdmin
  const [by, setBy] = useState<GroupBy>('step')
  const [showOutliers, setShowOutliers] = useState(false)
  const thisMonth = format(now, 'yyyy-MM')
  const trendFrom = `${monthBefore(thisMonth, 3)}-01`

  const live = !data
  const periodQ = useStepDurations(win.from, win.to, live)
  const trendQ = useStepDurations(trendFrom, null, live)
  const waitingQ = useWaitingSteps(live)
  const period = data?.rows ?? periodQ.data
  const trendRows = data?.trend ?? trendQ.data
  const waiting = data?.waiting ?? waitingQ.data

  const { stageMap } = usePipeline()
  const { data: profiles = [] } = useClinicProfiles()
  const stepName = (key: string) => stageMap[key]?.label ?? key
  const personName = (id: string | null) => (id ? profiles.find(p => p.id === id)?.full_name || t('stepTimes.formerMember') : '–')

  const rows = period?.state === 'ok' ? period.rows : []
  const groups = useMemo(() => groupSteps(rows, by), [rows, by])
  const trends = useMemo(() => trendsByStep(trendRows?.state === 'ok' ? trendRows.rows : [], thisMonth), [trendRows, thisMonth])
  const outliers = useMemo(() => outlierRows(rows), [rows])
  const shownBy: GroupBy = by === 'person' && !admin ? 'step' : by

  if (live && (periodQ.isLoading || waitingQ.isLoading)) {
    return <p className="text-sm text-page-muted">{t('stepTimes.loading')}</p>
  }
  if (period?.state === 'missing') {
    return <p className="text-sm text-page-muted" data-step-times="missing">{t('app.notAvailableYet')}</p>
  }
  if (period?.state === 'refused') {
    return <p className="text-sm text-page-muted" data-step-times="refused">{t('stepTimes.noPermission')}</p>
  }

  const calendar = rows.length > 0 ? rows[0].calendar_hours : waiting?.state === 'ok' && waiting.rows[0]?.calendar_hours
  const withStart = rows.filter(r => r.started).length
  const groupLabel = (g: StepGroup): string =>
    shownBy === 'step' ? stepName(g.key)
      : shownBy === 'kind' ? `${g.kind || t('stepTimes.noKind')}${(g.itemCount ?? 1) > 1 ? ` ×${g.itemCount}` : ''}`
      : personName(g.key)

  const exportCsv = () => {
    const columns: CsvColumn<StepDurationRow>[] = [
      { header: t('stepTimes.csvDone'), value: r => format(new Date(r.done_at), 'yyyy-MM-dd HH:mm') },
      { header: t('stepTimes.step'), value: r => stepName(r.stage_key) },
      { header: t('stepTimes.kind'), value: r => r.kind },
      { header: t('stepTimes.items'), value: r => r.item_count },
      { header: t('stepTimes.teeth'), value: r => r.teeth },
      ...(admin ? [
        { header: t('stepTimes.person'), value: (r: StepDurationRow) => personName(r.person) },
        { header: t('stepTimes.jobCode'), value: (r: StepDurationRow) => r.job_code ?? '' },
      ] : []),
      { header: t('stepTimes.csvWork'), value: r => r.work_hours },
      { header: t('stepTimes.csvWait'), value: r => r.wait_hours },
      { header: t('stepTimes.csvLead'), value: r => r.lead_hours },
      { header: t('stepTimes.csvStarted'), value: r => (r.started ? t('stepTimes.yes') : t('stepTimes.no')) },
      { header: t('stepTimes.csvOutlier'), value: r => (r.work_outlier || r.wait_outlier || r.lead_outlier ? t('stepTimes.yes') : '') },
    ]
    void auditedCsvExport('step_durations', 'step-times', rows, columns, { from: win.from, to: win.to })
  }

  return (
    <div className="space-y-5" data-step-times="ok">
      {calendar && (
        <p className="text-xs rounded-lg px-3 py-2 bg-amber-50 text-amber-800 border border-amber-200" data-calendar-hours>
          {t('stepTimes.calendarHours')}
        </p>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold text-page-muted uppercase tracking-wider mr-2">{t('stepTimes.title')}</h3>
          <div className="flex items-center gap-1 bg-bg-sidebar rounded-xl p-1" role="tablist" aria-label={t('stepTimes.groupBy')}>
            {([['step', t('stepTimes.byStep')], ['kind', t('stepTimes.byKind')], ...(admin ? [['person', t('stepTimes.byPerson')]] : [])] as [GroupBy, string][]).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={shownBy === k} onClick={() => setBy(k)}
                className={`px-3 py-1 rounded-lg text-sm font-medium ${shownBy === k ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'}`}>
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs text-page-muted">
            {t('stepTimes.basis', { n: rows.length, started: withStart })}
          </span>
          <button type="button" onClick={exportCsv} disabled={rows.length === 0}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm bg-bg-sidebar text-ink-muted hover:text-ink disabled:opacity-50">
            <Download size={14} aria-hidden="true" />{t('stepTimes.exportCsv')}
          </button>
        </div>
        {shownBy === 'person' && (
          <p className="text-xs text-page-muted">{t('stepTimes.personNote')}</p>
        )}

        {groups.length === 0 ? (
          <p className="text-sm text-page-muted card p-4">{t('stepTimes.none')}</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-ink-faint/20">
                  <th className="px-3 py-2 font-medium">{shownBy === 'step' ? t('stepTimes.step') : shownBy === 'kind' ? t('stepTimes.kind') : t('stepTimes.person')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('stepTimes.done')}</th>
                  <th className="px-3 py-2 font-medium">{t('stepTimes.work')}</th>
                  <th className="px-3 py-2 font-medium">{t('stepTimes.wait')}</th>
                  <th className="px-3 py-2 font-medium">{t('stepTimes.lead')}</th>
                  {shownBy === 'step' && <th className="px-3 py-2 font-medium">{t('stepTimes.trend')}</th>}
                </tr>
              </thead>
              <tbody>
                {groups.map(g => (
                  <tr key={g.key} className="border-b border-ink-faint/10 last:border-0 align-top">
                    <td className="px-3 py-2 text-ink font-medium">{groupLabel(g)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink-soft">
                      {g.count}
                      <span className="block text-[11px] text-ink-muted">{t('stepTimes.withStart', { n: g.started })}</span>
                    </td>
                    {g.tooFew ? (
                      <td colSpan={3} className="px-3 py-2 text-ink-muted italic">{t('stepTimes.tooFew', { min: TOO_FEW })}</td>
                    ) : (
                      <>
                        <TypicalCell v={g.work} />
                        <TypicalCell v={g.wait} />
                        <TypicalCell v={g.lead} />
                      </>
                    )}
                    {shownBy === 'step' && <TrendCell trend={trends.get(g.key)} />}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-3 py-2 text-[11px] text-ink-muted">{t('stepTimes.legend')}</p>
          </div>
        )}

        {outliers.length > 0 && (
          <div className="card p-3">
            <button type="button" onClick={() => setShowOutliers(s => !s)} aria-expanded={showOutliers}
              className="flex items-center gap-2 text-sm text-amber-700 font-medium">
              <AlertTriangle size={14} aria-hidden="true" />
              {t('stepTimes.outliers', { n: outliers.length })}
            </button>
            {showOutliers && (
              <ul className="mt-2 space-y-1 text-sm" data-outliers>
                {outliers.slice(0, 50).map(r => (
                  <li key={r.node_id} className="flex flex-wrap gap-x-3 text-ink-soft">
                    <span className="font-medium text-ink">{stepName(r.stage_key)}</span>
                    <span>{r.kind}{r.item_count > 1 ? ` ×${r.item_count}` : ''}</span>
                    <span>{format(new Date(r.done_at), 'd MMM', { locale: dateLocale })}</span>
                    <span>{t('stepTimes.leadShort', { h: hoursText(r.lead_hours ?? r.work_hours) })}</span>
                    {admin && r.job_code && <span className="font-mono text-xs text-ink-muted">{r.job_code}</span>}
                    {admin && r.person && <span className="text-ink-muted">{personName(r.person)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-page-muted uppercase tracking-wider">{t('stepTimes.waitingNow')}</h3>
        {waiting?.state !== 'ok' || waiting.rows.length === 0 ? (
          <p className="text-sm text-page-muted card p-4">{t('stepTimes.nothingWaiting')}</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm" data-waiting>
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-ink-faint/20">
                  <th className="px-3 py-2 font-medium">{t('stepTimes.step')}</th>
                  <th className="px-3 py-2 font-medium">{t('stepTimes.kind')}</th>
                  <th className="px-3 py-2 font-medium">{t('stepTimes.jobCode')}</th>
                  {admin && <th className="px-3 py-2 font-medium">{t('stepTimes.people')}</th>}
                  <th className="px-3 py-2 font-medium">{t('stepTimes.waiting')}</th>
                </tr>
              </thead>
              <tbody>
                {waiting.rows.slice(0, 10).map(w => (
                  <tr key={w.node_id} className="border-b border-ink-faint/10 last:border-0">
                    <td className="px-3 py-2 text-ink font-medium">{stepName(w.stage_key)}</td>
                    <td className="px-3 py-2 text-ink-soft">{w.kind}{w.item_count > 1 ? ` ×${w.item_count}` : ''}</td>
                    <td className="px-3 py-2 font-mono text-xs text-ink-muted">{w.job_code ?? '–'}</td>
                    {admin && <td className="px-3 py-2 text-ink-soft">{(w.people ?? []).map(personName).join(', ') || t('stepTimes.nobodyYet')}</td>}
                    <td className="px-3 py-2 text-ink-soft">
                      <span className="inline-flex items-center gap-1"><Clock size={12} aria-hidden="true" />{hoursText(w.waiting_hours)}</span>
                      {w.started && <span className="ml-2 text-[11px] text-ink-muted">{t('stepTimes.startedMark')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function TypicalCell({ v }: { v: Typical }) {
  if (v.n === 0) return <td className="px-3 py-2 text-ink-muted">–</td>
  if (v.n < TOO_FEW) return <td className="px-3 py-2 text-ink-muted italic">{t('stepTimes.tooFewShort', { n: v.n })}</td>
  return (
    <td className="px-3 py-2 text-ink-soft tabular-nums">
      {hoursText(v.median)}
      <span className="block text-[11px] text-ink-muted">{t('stepTimes.p80', { h: hoursText(v.p80) })}</span>
    </td>
  )
}

function TrendCell({ trend }: { trend: Trend | undefined }) {
  if (!trend || trend.direction === null) return <td className="px-3 py-2 text-ink-muted text-xs">{t('stepTimes.trendTooFew')}</td>
  const text = trend.direction === 'faster' ? t('stepTimes.trendFaster') : trend.direction === 'slower' ? t('stepTimes.trendSlower') : t('stepTimes.trendSame')
  return (
    <td className="px-3 py-2 text-xs text-ink-soft">
      {text}
      <span className="block text-[11px] text-ink-muted">{t('stepTimes.trendNumbers', { now: hoursText(trend.thisMonth), before: hoursText(trend.before) })}</span>
    </td>
  )
}
