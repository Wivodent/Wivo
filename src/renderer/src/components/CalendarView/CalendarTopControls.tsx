/**
 * The calendar's own controls: its page header (the 2026 look,
 * docs/design/2026-look/05). The title, then the views as segmented controls
 * (Jobs · Visits · Combined, and Month · Week for visits) and Today.
 *
 * They sat in the top bar's middle until the 2026 look; the top bar is now the
 * search and the page's own button on every page, so they moved back above the
 * calendar, in a header as every page has.
 */
import type { CalendarMode, CalendarScale } from './CalendarView'
import { useSettings } from '../../stores/useSettings'
import { PageHeader } from '../ui/PageHeader'
import { Segmented } from '../ui/Segmented'
import { t } from '@/lib/i18n'

interface CalendarTopControlsProps {
  mode: CalendarMode
  onModeChange: (m: CalendarMode) => void
  scale: CalendarScale
  onScaleChange: (s: CalendarScale) => void
  onToday: () => void
}

export function CalendarTopControls({
  mode, onModeChange, scale, onScaleChange, onToday,
}: CalendarTopControlsProps) {
  const { settings } = useSettings()
  // Visits are appointment booking — a practice's front desk. Deadlines are
  // the lab's. Each half appears only in a mode that has it, and
  // 'kombineeritud' only in WivoX where both actually exist.
  const modes = ([
    { key: 'tood', label: t('calendarView.jobs'), clinical: false, lab: true },
    { key: 'visiidid', label: t('calendarView.visits'), clinical: true, lab: false },
    { key: 'kombineeritud', label: t('calendarView.combined'), clinical: true, lab: true },
  ] as const)
    .filter(o => !o.clinical || settings.kliinilineRezhiim)
    .filter(o => !o.lab || settings.laboriRezhiim)
    .map(({ key, label }) => ({ key, label }))
  return (
    <PageHeader title={t('sidebar.calendar')} className="px-7 pt-6 pb-4" views={
      <div className="flex flex-wrap items-center gap-3">
        <Segmented items={modes} value={mode} onChange={onModeChange} label={t('sidebar.calendar')} />
        {/* Month vs week only exists in Visiidid — the week grid is a visit
            schedule, and the combined view already answers "who is coming today". */}
        {mode === 'visiidid' && (
          <Segmented
            items={[{ key: 'kuu', label: t('calendarView.month') }, { key: 'nadal', label: t('calendarView.week') }] as const}
            value={scale} onChange={onScaleChange} label={t('calendarView.visits')} />
        )}
        <button type="button" onClick={onToday} className="btn-on-page h-11 rounded-xl px-4">
          {t('calendarView.today')}
        </button>
      </div>
    } />
  )
}
