/**
 * What this job pays the people on it: every person, by step and by the old
 * worker rules (lib/jobPayBreakdown), with a subtotal each. Every line keeps
 * its place whatever happens to it (test copy, 12 Dec: a done step's line left
 * the card): "earned <date>" once it exists, "in payout <period>" once a
 * confirmed payout holds it, "expected" by today's rates while its step or the
 * job is not done. The footer sums them: earned, expected, the job's total.
 * A rule and a step that both pay one person for the same work say so.
 *
 * Shows only what the database lets the viewer read: a payroll manager sees
 * everybody's pay, anyone else only their own (hooks/useJobPayBreakdown).
 */
import { Wallet } from 'lucide-react'
import type { JobPayBreakdown, JobPayLine, JobPayPerson } from '../../lib/jobPayBreakdown'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { t } from '@/lib/i18n'
import { useAuth } from '../../context/AuthContext'
import { clinicCountry, hasEstonianTax } from '../../lib/country'

const euro = (n: number): string => `${n.toFixed(2)} €`
/** yyyy-MM-dd as dd.MM.yyyy. */
export const payDay = (d: string): string => {
  const [y, m, day] = d.slice(0, 10).split('-')
  return y && m && day ? `${day}.${m}.${y}` : d
}

/** The chip's words for a line: earned on, in which payout, or expected. */
export function payLineChip(l: Pick<JobPayLine, 'status' | 'earnedOn' | 'payoutPeriod'>): string {
  if (l.status === 'payout' && l.payoutPeriod) {
    return t('jobPay.inPayout', { period: `${payDay(l.payoutPeriod.start)}–${payDay(l.payoutPeriod.end)}` })
  }
  if (l.status === 'expected') return t('jobPay.expected')
  return l.earnedOn ? t('jobPay.earnedOn', { date: payDay(l.earnedOn) }) : t('jobPay.earned')
}

const CHIP: Record<JobPayLine['status'], string> = {
  earned: 'bg-emerald-50 text-emerald-700',
  payout: 'bg-sky-50 text-sky-700',
  expected: 'bg-ink-faint/20 text-ink-muted',
}

export function JobPayCard({ pay }: { pay: JobPayBreakdown }) {
  const { data: profiles = [] } = useClinicProfiles()
  // Outside Estonia, Wivo does no tax: the amount is said to be gross, before tax.
  const beforeTax = !hasEstonianTax(clinicCountry(useAuth().clinic))

  if (pay.people.length === 0) return null
  const nameOf = (p: JobPayPerson): string =>
    p.profileId === null ? t('jobPay.notAssigned') : profiles.find(x => x.id === p.profileId)?.full_name || '?'
  // Named people by name; a step nobody is on yet last.
  const people = [...pay.people].sort((a, b) =>
    (a.profileId === null ? 1 : 0) - (b.profileId === null ? 1 : 0) || nameOf(a).localeCompare(nameOf(b)))

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Wallet size={18} className="text-accent flex-shrink-0" aria-hidden="true" />
        <p className="text-[11px] uppercase tracking-wider text-ink-muted">{t('jobPay.title')}</p>
      </div>
      {people.map(p => (
        <div key={p.profileId ?? '-'} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 border-b border-ink-faint/20 pb-0.5">
            <p className="text-sm font-semibold text-ink truncate">{nameOf(p)}</p>
            <p className="text-sm font-bold text-ink tabular-nums">{euro(p.total)}</p>
          </div>
          <ul className="space-y-1">
            {p.lines.map(l => (
              <li key={l.key} className="flex items-start justify-between gap-3 text-xs">
                <span className="min-w-0 text-ink-soft">
                  <span className="break-words">{l.description}</span>
                  {l.teeth !== null && l.teeth > 0 && (
                    <span className="text-ink-muted"> · {l.teeth === 1 ? t('freeSteps.oneTooth') : t('freeSteps.teeth', { n: l.teeth })}</span>
                  )}
                  <span className={`ml-1.5 inline-block rounded px-1 text-[10px] whitespace-nowrap ${CHIP[l.status]}`}>
                    {payLineChip(l)}
                  </span>
                  {l.bothPay && (
                    <span className="ml-1 inline-block rounded px-1 text-[10px] bg-amber-50 text-amber-700" title={t('jobPay.bothPayHelp')}>
                      {t('jobPay.bothPay')}
                    </span>
                  )}
                </span>
                <span className={`tabular-nums flex-shrink-0 ${l.status === 'expected' ? 'text-ink-muted' : 'text-ink'}`}>{euro(l.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="space-y-0.5 border-t border-ink-faint/30 pt-2">
        <div className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
          <span>{t('jobPay.earnedTotal')}</span>
          <span className="tabular-nums">{euro(pay.earned)}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
          <span>{t('jobPay.expectedTotal')}</span>
          <span className="tabular-nums">{euro(pay.expected)}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold text-ink">{t('jobPay.jobTotal')}</p>
          <p className="text-2xl font-bold text-ink tabular-nums">
            {euro(pay.total)}
            {beforeTax && <span className="ml-1.5 text-[11px] font-normal text-ink-muted">{t('workers.grossBeforeTax')}</span>}
          </p>
        </div>
      </div>
      {pay.bothPay && <p className="text-[11px] text-amber-700">{t('jobPay.bothPayHelp')}</p>}
      <p className="text-[11px] text-ink-muted">{t('jobPay.note')}</p>
    </div>
  )
}
