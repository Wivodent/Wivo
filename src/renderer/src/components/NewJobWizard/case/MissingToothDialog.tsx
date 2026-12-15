/**
 * "Tooth 15 is missing: make it an implant crown or a bridge pontic?" (2.4.2).
 * Asked when a crown, inlay, onlay, veneer or temporary is put on a tooth
 * marked missing; before 2.4.2 the mark was dropped without a word. Every
 * screen that edits a case with useCaseEditor renders it.
 */
import { useEffect, useRef } from 'react'
import { teethLabel } from '@shared/case'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import type { MissingAsk } from './useCaseEditor'
import { Layer } from '../../ui/Layer'

const BTN = `min-h-[44px] px-4 rounded-xl text-base font-medium flex items-center gap-2 ${FOCUS_RING}`

export function MissingToothDialog({ ask, onAnswer }: { ask: MissingAsk | null; onAnswer: (choice: 'implant' | 'bridge' | null) => void }) {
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
  const teeth = teethLabel(ask.missing)
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/30 p-4" data-missing-ask="">
        <div role="alertdialog" aria-modal="true" aria-labelledby="missing-ask-title" className="card w-full max-w-md p-5 flex flex-col gap-4 shadow-panel">
          <p id="missing-ask-title" className="text-lg font-semibold text-ink flex items-start gap-2">
            <WivoIcon name="missing" size={22} />
            <span>{ask.missing.length === 1 ? t('caseMissing.askOne', { teeth }) : t('caseMissing.askMany', { teeth })}</span>
          </p>
          <div className="flex flex-col gap-2">
            <button ref={first} type="button" className={`${BTN} text-white bg-accent hover:opacity-90`} onClick={() => onAnswer('implant')}>
              <WivoIcon name="implant_crown" size={18} /> {t('caseMissing.implant')}
            </button>
            <button type="button" className={`${BTN} border border-ink-faint/40 bg-bg-card text-ink hover:border-accent disabled:opacity-40`}
              disabled={!ask.bridge} title={ask.bridge ? undefined : t('caseMissing.noBridge')} onClick={() => onAnswer('bridge')}>
              <WivoIcon name="pontic" size={18} /> {t('caseMissing.bridge', { span: ask.bridge ? teethLabel(ask.bridge) : '—' })}
            </button>
            {!ask.bridge && <p className="text-sm text-ink-muted">{t('caseMissing.noBridge')}</p>}
            <button type="button" className={`${BTN} text-ink-muted hover:text-ink`} onClick={() => onAnswer(null)}>
              {t('caseMissing.cancel')}
            </button>
          </div>
        </div>
      </div>
    </Layer>
  )
}
