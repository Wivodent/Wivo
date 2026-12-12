/**
 * Settings -> Calendar & mode (in the Clinic section): the lab's working hours and how long each step usually
 * takes (docs/PLAN-STATS.md). Step times (Reports) and the ready-date
 * estimate count only the working hours (sql/185); not set, every hour of
 * every day counts, and Reports says so. "Usually takes" is the estimate's
 * fallback for a step with too little history (sql/186). Both in
 * clinic_settings.calendar; the owner edits them (the page greys the clinic
 * groups for everyone else).
 */
import { useState, useEffect } from 'react'
import { Clock } from 'lucide-react'
import { useSettings } from '../../stores/useSettings'
import { usePipeline } from '../../context/PipelineContext'
import { DEFAULT_LAB_HOURS, labDayHours, normaliseLabHours, withStepHours, type LabHours } from '@shared/schedule/labHours'
import { TimeInput } from '../ui/TimeInput'
import { t, weekdays } from '@/lib/i18n'

export function WorkingHoursSection() {
  const { settings, setLabHours, setStepHours } = useSettings()
  const { stages } = usePipeline()
  const hours = normaliseLabHours(settings.labHours)
  const [error, setError] = useState(false)
  const names = weekdays('short')

  const apply = (next: LabHours) => {
    const ok = normaliseLabHours(next)
    setError(!ok)
    if (ok) setLabHours(ok)
  }

  return (
    <section data-working-hours>
      <div className="flex items-center gap-2 mb-1">
        <Clock size={14} className="text-accent" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-ink">{t('workingHours.title')}</h3>
      </div>
      <p className="text-xs text-ink-muted mb-3">{t('workingHours.sub')}</p>

      <label className="flex items-center gap-2 text-sm text-ink mb-3">
        <input type="checkbox" checked={!!hours} onChange={e => { setError(false); setLabHours(e.target.checked ? DEFAULT_LAB_HOURS : null) }} />
        {t('workingHours.use')}
      </label>

      {hours ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('workingHours.days')}>
            {names.map((name, i) => {
              const d = i + 1
              const on = hours.days.includes(d)
              return (
                <button key={d} type="button" aria-pressed={on}
                  onClick={() => apply({ ...hours, days: on ? hours.days.filter(x => x !== d) : [...hours.days, d] })}
                  className={`min-w-[44px] px-2 py-1.5 rounded-lg text-sm border ${on ? 'bg-accent text-white border-accent' : 'border-ink-faint/30 text-ink-muted'}`}>
                  {name}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-ink-muted">
              {t('workingHours.from')}
              <TimeInput className="input mt-1 w-24" value={hours.start} onChange={e => apply({ ...hours, start: e.target.value })} />
            </label>
            <label className="text-xs text-ink-muted">
              {t('workingHours.to')}
              <TimeInput className="input mt-1 w-24" value={hours.end} onChange={e => apply({ ...hours, end: e.target.value })} />
            </label>
            <span className="text-xs text-ink-muted pb-2">
              {t('workingHours.perWeek', { day: labDayHours(hours), week: labDayHours(hours) * hours.days.length })}
            </span>
          </div>
          {error && <p className="text-xs text-red-600">{t('workingHours.invalid')}</p>}
        </div>
      ) : (
        <p className="text-xs text-ink-muted">{t('workingHours.calendar')}</p>
      )}

      <div className="mt-5">
        <h4 className="text-sm font-semibold text-ink">{t('workingHours.usualTitle')}</h4>
        <p className="text-xs text-ink-muted mb-2">{t('workingHours.usualSub')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
          {stages.map(s => (
            <StepHoursRow key={s.key} label={s.label} value={settings.stepHours?.[s.key] ?? null}
              onChange={v => setStepHours(withStepHours(settings.stepHours ?? {}, s.key, v))} />
          ))}
        </div>
      </div>
    </section>
  )
}

function StepHoursRow({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const [draft, setDraft] = useState(value === null ? '' : String(value))
  useEffect(() => { setDraft(value === null ? '' : String(value)) }, [value])
  const commit = () => {
    const text = draft.trim().replace(',', '.')
    if (text === '') { if (value !== null) onChange(null); return }
    const n = Number(text)
    if (!Number.isFinite(n) || n < 0) { setDraft(value === null ? '' : String(value)); return }
    if (n !== value) onChange(n === 0 ? null : n)
  }
  return (
    <label className="flex items-center justify-between gap-2 text-sm text-ink">
      <span className="truncate">{label}</span>
      <span className="flex items-center gap-1">
        <input className="input w-20 text-right py-1" inputMode="decimal" value={draft} placeholder="–"
          aria-label={t('workingHours.usualFor', { step: label })}
          onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }} />
        <span className="text-xs text-ink-muted w-4">{t('workingHours.h')}</span>
      </span>
    </label>
  )
}
