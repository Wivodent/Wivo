/**
 * "Replace the existing crown?" (the patient's history in the case editor,
 * caseHistory): asked when work is put on teeth where the patient's history
 * records finished work. It names what is recorded there (the kind, the
 * day, the job's code) and asks; Wivo does not say which is right.
 *
 *   Yes, replace it: the new item is linked to the earlier one
 *     (CaseItem.replaces), shown as "Replaces crown from TF-26-0003";
 *   No, just add it: made without a link;
 *   Cancel: nothing is made.
 */
import { useEffect, useRef } from 'react'
import { restorationLabel, teethLabel } from '@shared/case'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import { historyDay } from './historyLines'
import type { ReplaceAsk } from './useCaseEditor'
import { Layer } from '../../ui/Layer'

const BTN = `min-h-[44px] px-4 rounded-xl text-base font-medium flex items-center gap-2 ${FOCUS_RING}`

/** "the existing crown" when every target is one kind; "the existing work" otherwise. */
export function replaceTitle(ask: Pick<ReplaceAsk, 'targets'>): string {
  const kinds = [...new Set(ask.targets.map(x => x.restoration))]
  return kinds.length === 1
    ? t('caseHistory.replaceTitle', { what: restorationLabel(kinds[0]).toLocaleLowerCase() })
    : t('caseHistory.replaceTitleMany')
}

export function ReplaceDialog({ ask, onAnswer }: { ask: ReplaceAsk | null; onAnswer: (choice: 'replace' | 'add' | null) => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!ask) return
    first.current?.focus()
    // Escape answers "Cancel" and goes no further (the wizard would close on it).
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onAnswer(null) } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [ask, onAnswer])
  if (!ask) return null
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/30 p-4" data-replace-ask="">
        <div role="alertdialog" aria-modal="true" aria-labelledby="replace-ask-title" aria-describedby="replace-ask-what"
          className="card w-full max-w-md p-5 flex flex-col gap-4 shadow-panel">
          <p id="replace-ask-title" className="text-lg font-semibold text-ink flex items-start gap-2">
            <WivoIcon name="crown" size={22} />
            <span>{replaceTitle(ask)}</span>
          </p>
          <ul id="replace-ask-what" className="flex flex-col gap-1" aria-label={t('caseHistory.recordedThere')}>
            {ask.targets.map(x => (
              <li key={`${x.jobId}:${x.itemId}`} className="text-sm text-ink-soft">
                <span className="font-semibold tabular-nums text-ink">{teethLabel(x.teeth)}</span>
                {' · '}{[restorationLabel(x.restoration), historyDay(x.day), x.jobCode].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2">
            <button ref={first} type="button" className={`${BTN} text-white bg-accent hover:opacity-90`} onClick={() => onAnswer('replace')}>
              {t('caseHistory.replaceYes')}
            </button>
            <button type="button" className={`${BTN} border border-ink-faint/40 bg-bg-card text-ink hover:border-accent`} onClick={() => onAnswer('add')}>
              {t('caseHistory.replaceNo')}
            </button>
            <button type="button" className={`${BTN} text-ink-muted hover:text-ink`} onClick={() => onAnswer(null)}>
              {t('caseMissing.cancel')}
            </button>
          </div>
        </div>
      </div>
    </Layer>
  )
}
