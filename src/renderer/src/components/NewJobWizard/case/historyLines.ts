/**
 * A tooth's history as the case editor's tooth menu says it (caseHistory):
 * "Crown · e.max · 14 Oct 2026 · TF-26-0003", a history entry (sql/184)
 * "Crown · Metal-ceramic · 2016 · imported", or the hand mark. Only what was
 * recorded, in the patient card's words.
 */
import { format, isValid, parseISO } from 'date-fns'
import { restorationLabel } from '@shared/case'
import { dateLocale, t } from '@/lib/i18n'
import { TOOTH_STATE_MAP } from '@/config/teeth'
import { historyDate, type ToothState as RecordedState } from '@/lib/toothHistory'
import type { HistoryLine } from './caseHistory'

/** "14 Oct 2026"; empty for no day. */
export const historyDay = (d: string | null | undefined): string => {
  const x = d ? parseISO(d) : null
  return x && isValid(x) ? format(x, 'd MMM yyyy', { locale: dateLocale }) : ''
}

/** What a history entry's state is called (as on the patient card). */
const STATE_KEY = {
  crown: 'patients.kindCrown', veneer: 'patients.kindVeneer', inlay: 'patients.kindInlay', implant: 'patients.kindImplant',
  bridge: 'patients.kindBridge', denture: 'patients.kindDenture', treated: 'patients.kindTreated', missing: 'patients.kindMissing',
  healthy: 'patients.stateHealthy',
} as const satisfies Record<RecordedState, string>

/** One line of a tooth's history. */
export function historyLineText(line: HistoryLine): string {
  if (line.source === 'mark') {
    return [t('patients.markedByHand', { status: TOOTH_STATE_MAP[line.staatus].label }), line.markus?.trim() || null].filter(Boolean).join(' · ')
  }
  if (line.source === 'entry') {
    const v = line.chain.current
    return [
      v.state ? t(STATE_KEY[v.state]) : t('patients.toothEntryNote'), v.material?.trim() || null, historyDate(v),
      v.source === 'imported' ? t('patients.importedTag') : null,
      !v.state && v.body.trim() ? v.body.trim().slice(0, 60) : null,
    ].filter(Boolean).join(' · ')
  }
  const { job, item, done } = line.entry
  return [
    restorationLabel(item.restoration ?? 'other'), item.materjal?.trim() || null, historyDay(job.kuupaev), job.job_code ?? null,
    done ? null : t('patients.jobInProduction'),
  ].filter(Boolean).join(' · ')
}

/** The tooth menu's lines: the words, and the job a line opens. */
export const menuLines = (lines: readonly HistoryLine[]): { text: string; jobId: string | null }[] =>
  lines.map(line => ({ text: historyLineText(line), jobId: line.source === 'job' ? line.entry.job.id : null }))
