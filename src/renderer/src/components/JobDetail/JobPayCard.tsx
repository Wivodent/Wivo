/**
 * What this job pays the people on it: every person, by step and by the old
 * worker rules (lib/jobPayBreakdown). A step not done yet and a job not done
 * yet show what they will pay by today's rates ("expected"); a done step and
 * a done job what they earned ("paid"), with a total per person and for the
 * job. A rule and a step that both pay one person for the same work say so.
 *
 * Shows only what the database lets the viewer read: a payroll manager sees
 * everybody's pay, anyone else only their own (hooks/useJobPayBreakdown).
 */
import { Wallet } from 'lucide-react'
import type { JobPayBreakdown, JobPayPerson } from '../../lib/jobPayBreakdown'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { t } from '@/lib/i18n'
import { useAuth } from '../../context/AuthContext'
import { clinicCountry, hasEstonianTax } from '../../lib/country'

const euro = (n: number): string => `${n.toFixed(2)} €`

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
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-ink truncate">{nameOf(p)}</p>
            <p className="text-lg font-bold text-ink tabular-nums">{euro(p.total)}</p>
          </div>
          <ul className="space-y-0.5">
            {p.lines.map(l => (
              <li key={l.key} className="flex items-baseline justify-between gap-3 text-xs">
                <span className="min-w-0 text-ink-muted">
                  <span className="break-words">{l.description}</span>
                  <span className={`ml-1.5 inline-block rounded px-1 text-[10px] ${l.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-ink-faint/20 text-ink-muted'}`}>
                    {l.status === 'paid' ? t('jobPay.paid') : t('jobPay.expected')}
                  </span>
                  {l.bothPay && (
                    <span className="ml-1 inline-block rounded px-1 text-[10px] bg-amber-50 text-amber-700" title={t('jobPay.bothPayHelp')}>
                      {t('jobPay.bothPay')}
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-ink flex-shrink-0">{euro(l.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-3 border-t border-ink-faint/30 pt-2">
        <p className="text-sm font-semibold text-ink">{t('jobPay.jobTotal')}</p>
        <p className="text-2xl font-bold text-ink tabular-nums">
          {euro(pay.total)}
          {beforeTax && <span className="ml-1.5 text-[11px] font-normal text-ink-muted">{t('workers.grossBeforeTax')}</span>}
        </p>
      </div>
      {pay.bothPay && <p className="text-[11px] text-amber-700">{t('jobPay.bothPayHelp')}</p>}
      <p className="text-[11px] text-ink-muted">{t('jobPay.note')}</p>
    </div>
  )
}
