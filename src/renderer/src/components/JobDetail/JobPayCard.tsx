/**
 * What this job pays the people on it: every person, by step and by the old
 * worker rules (lib/jobPayBreakdown), with a subtotal each. Every line keeps
 * its place whatever happens to it (test copy, 12 Dec: a done step's line left
 * the card): "earned <date>" once it exists, "in payout <period>" once a
 * confirmed payout holds it, "expected" by today's rates while its step or the
 * job is not done. The footer sums them: earned, expected, the job's total.
 * A rule and a step that both pay one person for the same work say so.
 *
 * The layout is Kevin's "JobPayCard" (12 Dec): per person a header row (the
 * name, the subtotal on the right), then one row per line: the step's colour
 * dot, the step in bold, items · teeth muted, the chip in its own column, the
 * amount right-aligned. One grid for the whole card, so the chips and the
 * amounts stand in one column. Under it the three chips, one short line each.
 *
 * Shows only what the database lets the viewer read: a payroll manager sees
 * everybody's pay, anyone else only their own (hooks/useJobPayBreakdown).
 */
import { Wallet } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import type { JobPayBreakdown, JobPayLine, JobPayPerson } from '../../lib/jobPayBreakdown'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { usePipeline } from '../../context/PipelineContext'
import { t, dateLocale } from '@/lib/i18n'
import { useAuth } from '../../context/AuthContext'
import { clinicCountry, hasEstonianTax } from '../../lib/country'

const euro = (n: number): string => `${n.toFixed(2)} €`
const amount = (n: number): string => n.toFixed(2)

/** yyyy-MM-dd as dd.MM.yyyy. */
export const payDay = (d: string): string => {
  const [y, m, day] = d.slice(0, 10).split('-')
  return y && m && day ? `${day}.${m}.${y}` : d
}

/** A chip's day: "12 Dec", with the year when it is not this year's. */
export function chipDay(d: string, today = new Date().toISOString().slice(0, 10)): string {
  try {
    const at = parseISO(d.slice(0, 10))
    return format(at, d.slice(0, 4) === today.slice(0, 4) ? 'd MMM' : 'd MMM yyyy', { locale: dateLocale })
  } catch { return payDay(d) }
}

/** A payout's period: a whole month as its name ("Dec"), else its two days. */
export function chipPeriod(start: string, end: string, today = new Date().toISOString().slice(0, 10)): string {
  try {
    const s = parseISO(start.slice(0, 10))
    const e = parseISO(end.slice(0, 10))
    const lastOfMonth = new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()
    const wholeMonth = s.getDate() === 1 && e.getDate() === lastOfMonth && s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
    if (wholeMonth) return format(s, start.slice(0, 4) === today.slice(0, 4) ? 'LLL' : 'LLL yyyy', { locale: dateLocale })
    return `${chipDay(start, today)}–${chipDay(end, today)}`
  } catch { return `${payDay(start)}–${payDay(end)}` }
}

/** The chip's words for a line: earned on, in which payout, or expected. */
export function payLineChip(l: Pick<JobPayLine, 'status' | 'earnedOn' | 'payoutPeriod'>, today?: string): string {
  if (l.status === 'payout' && l.payoutPeriod) {
    return t('jobPay.inPayout', { period: chipPeriod(l.payoutPeriod.start, l.payoutPeriod.end, today) })
  }
  if (l.status === 'expected') return t('jobPay.expected')
  return l.earnedOn ? t('jobPay.earnedOn', { date: chipDay(l.earnedOn, today) }) : t('jobPay.earned')
}

/**
 * A line in two parts: the step (bold) and what it is for (muted). A step
 * line's description starts with its step's name ("Disain · Kroon + Sild");
 * a rule's line is its description alone.
 */
export function payLineParts(l: Pick<JobPayLine, 'description' | 'stageKey'>, stageLabel: (key: string) => string): { name: string; detail: string } {
  if (l.stageKey) {
    const name = stageLabel(l.stageKey)
    if (l.description === name) return { name, detail: '' }
    if (l.description.startsWith(`${name} · `)) return { name, detail: l.description.slice(name.length + 3) }
  }
  return { name: l.description, detail: '' }
}

/**
 * The chips: earned green, in payout the logo's navy, expected grey. Each its
 * own fill and ink (4.5:1 or more in every theme: emerald-800 on emerald-50
 * 7.1:1; the take tokens, styles/freeStepsContrast.test.ts; ink-soft on the
 * sidebar colour).
 */
const CHIP: Record<JobPayLine['status'], string> = {
  earned: 'bg-emerald-50 text-emerald-800',
  payout: 'bg-[rgb(var(--c-take))] text-[rgb(var(--c-take-ink))]',
  expected: 'bg-bg-sidebar text-ink-soft',
}

function Chip({ status, children }: { status: JobPayLine['status']; children: React.ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${CHIP[status]}`}>{children}</span>
}

export function JobPayCard({ pay }: { pay: JobPayBreakdown }) {
  const { data: profiles = [] } = useClinicProfiles()
  const { stageMap } = usePipeline()
  // Outside Estonia, Wivo does no tax: the amount is said to be gross, before tax.
  const beforeTax = !hasEstonianTax(clinicCountry(useAuth().clinic))

  if (pay.people.length === 0) return null
  const nameOf = (p: JobPayPerson): string =>
    p.profileId === null ? t('jobPay.notAssigned') : profiles.find(x => x.id === p.profileId)?.full_name || '?'
  // Named people by name; a step nobody is on yet last.
  const people = [...pay.people].sort((a, b) =>
    (a.profileId === null ? 1 : 0) - (b.profileId === null ? 1 : 0) || nameOf(a).localeCompare(nameOf(b)))
  const stageLabel = (k: string) => stageMap[k]?.label ?? k
  const teethText = (n: number | null) => n === null || n <= 0 ? '' : n === 1 ? t('freeSteps.oneTooth') : t('freeSteps.teeth', { n })

  return (
    <div className="space-y-3" data-job-pay>
      <section className="card p-5">
        <h3 className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
          <Wallet size={15} className="flex-shrink-0" aria-hidden="true" />{t('jobPay.title')}
        </h3>
        {/* One grid: dot · step · items and teeth · chip · amount. A person's header spans it. */}
        <div className="grid grid-cols-[auto_minmax(0,auto)_minmax(0,1fr)_auto_auto] items-center gap-x-3" role="table" aria-label={t('jobPay.title')}>
          {people.map(p => (
            <div key={p.profileId ?? '-'} role="rowgroup" className="contents">
              <div role="row" className="col-span-full mt-2 flex items-baseline justify-between gap-3 border-b border-ink-faint/40 pb-1.5 first:mt-0">
                <span role="rowheader" className="truncate text-base font-bold text-ink">{nameOf(p)}</span>
                <span role="cell" className="text-base font-bold tabular-nums text-ink">{euro(p.total)}</span>
              </div>
              {p.lines.map((l, i) => {
                const { name, detail } = payLineParts(l, stageLabel)
                const more = [detail, teethText(l.teeth)].filter(Boolean).join(' · ')
                return (
                  <div key={l.key} role="row" className="contents" data-pay-line={l.status}>
                    {i > 0 && <span className="col-span-full h-px bg-ink-faint/25" aria-hidden="true" />}
                    <span role="cell" className="h-2 w-2 rounded-full" aria-hidden="true"
                      style={{ background: l.stageKey ? stageMap[l.stageKey]?.hex ?? '#94a3b8' : '#94a3b8' }} />
                    <span role="cell" className="truncate py-2 text-sm font-bold text-ink" title={name}>{name}</span>
                    <span role="cell" className="truncate py-2 text-xs text-ink-soft" title={more}>{more}</span>
                    <span role="cell" className="flex flex-wrap justify-end gap-1 py-2">
                      <Chip status={l.status}>{payLineChip(l)}</Chip>
                      {l.bothPay && (
                        <span className="inline-block whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800" title={t('jobPay.bothPayHelp')}>
                          {t('jobPay.bothPay')}
                        </span>
                      )}
                    </span>
                    <span role="cell" className={`min-w-[4.5rem] py-2 text-right text-sm font-semibold tabular-nums ${l.status === 'expected' ? 'text-ink-soft' : 'text-ink'}`}>
                      {amount(l.amount)}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        {/* The footer on one line: earned and expected on the left, the job's total on the right. */}
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t-2 border-ink pt-3" data-pay-footer>
          <p className="text-sm text-ink-soft">
            <span className="font-semibold text-ok">{t('jobPay.earnedTotal')} {euro(pay.earned)}</span>
            {' · '}{t('jobPay.expectedTotal')} {euro(pay.expected)}
          </p>
          <p className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-ink">{t('jobPay.jobTotal')}</span>
            <span className="text-2xl font-bold tabular-nums text-ink">{euro(pay.total)}</span>
            {beforeTax && <span className="text-[11px] text-ink-soft">{t('workers.grossBeforeTax')}</span>}
          </p>
        </div>
        {pay.bothPay && <p className="mt-2 text-[11px] font-medium text-amber-800">{t('jobPay.bothPayHelp')}</p>}
      </section>

      {/* What the chips mean: one short line each. */}
      <section className="card space-y-1.5 px-5 py-3.5 text-xs text-ink-soft" data-pay-legend>
        <p className="flex items-center gap-2"><Chip status="earned">{t('jobPay.earned')}</Chip>{t('jobPay.legendEarned')}</p>
        <p className="flex items-center gap-2"><Chip status="payout">{t('jobPay.inPayoutPlain')}</Chip>{t('jobPay.legendPayout')}</p>
        <p className="flex items-center gap-2"><Chip status="expected">{t('jobPay.expected')}</Chip>{t('jobPay.legendExpected')}</p>
        <p>{t('jobPay.legendUndo')}</p>
        <p>{t('jobPay.legendRemake')}</p>
      </section>
    </div>
  )
}
