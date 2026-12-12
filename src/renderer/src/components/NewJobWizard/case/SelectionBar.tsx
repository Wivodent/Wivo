/**
 * The selection bar above the chart (2.4.1): "Selected: 14, 16 · Clear", so
 * every tooth chosen so far is in plain sight and one press lets go of them.
 * While the tooth menu's "Select from here to…" waits for its last tooth it
 * says so, with Cancel.
 *
 * Always there and always one height, empty or not: the chart under it never
 * moves when the first tooth is picked (the next click would land elsewhere).
 * A card surface, so it reads the same on a light page and Contrast's navy.
 */
import { MousePointerClick, X } from 'lucide-react'
import { teethLabel } from '@shared/case'
import { t } from '@/lib/i18n'
import { FOCUS_RING } from '../wizardTheme'
import { WivoIcon } from '@/components/icons/WivoIcon'

const BUTTON = 'flex min-h-[36px] items-center gap-1.5 rounded-lg border border-ink-faint/40 px-3 text-[15px] text-ink-soft hover:text-ink'

export function SelectionBar({ selection, rangeFrom, onClear, onCancelRange, onAddBar }: {
  selection: readonly number[]
  /** "Select from here to…" waiting for its last tooth. */
  rangeFrom: number | null
  /** Clear: the selection is empty again. */
  onClear: () => void
  /** Cancel a waiting "Select from here to…": the teeth chosen so far stay. */
  onCancelRange: () => void
  /** "Add bar" with the items on the selected teeth ticked (docs/PLAN-FRAMEWORK.md §5.1). Absent: not offered. */
  onAddBar?: () => void
}) {
  const has = selection.length > 0
  return (
    <div data-selection-bar="" className="flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-ink-faint/30 bg-bg-card px-3 py-1.5">
      <p className="min-w-0 flex-1 text-[15px] text-ink" aria-live="polite" aria-atomic="true">
        {rangeFrom != null ? (
          <span className="flex items-center gap-2 font-semibold text-amber-800">
            <MousePointerClick size={18} aria-hidden="true" /> {t('caseChart.rangeWaiting', { tooth: rangeFrom })}
          </span>
        ) : has ? (
          <>
            <span className="font-semibold">{t('caseChart.selectedTeeth')}</span>{' '}
            <span className="tabular-nums font-bold text-[#1d4ed8]">{teethLabel(selection)}</span>
          </>
        ) : (
          <span className="text-ink-muted">{t('caseChart.noneSelected')}</span>
        )}
      </p>
      {rangeFrom != null ? (
        <button type="button" onClick={onCancelRange} className={`${BUTTON} ${FOCUS_RING}`}>
          <X size={16} aria-hidden="true" /> {t('caseChart.cancelRange')}
        </button>
      ) : has && (
        <>
          {onAddBar && (
            <button type="button" onClick={onAddBar} className={`${BUTTON} ${FOCUS_RING}`} data-add-bar="selection">
              <WivoIcon name="bar" size={16} /> {t('framework.addBar')}
            </button>
          )}
          <button type="button" onClick={onClear} className={`${BUTTON} ${FOCUS_RING}`}>
            <X size={16} aria-hidden="true" /> {t('caseEditor.clear')}
          </button>
        </>
      )}
    </div>
  )
}
