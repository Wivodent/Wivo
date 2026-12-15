/**
 * Add Job's first question when drafts are kept on this computer (2.4.2):
 * "Continue: Anna Näidis · teeth: 3 · Thu 3 Dec 14:05" for each, or "Start new
 * job". One draft per case: before 2.4.2 there was one draft for the whole
 * computer, every Add Job opened it, and the next case was built on top of it.
 *
 * Deleting a draft asks first; nothing here deletes one without a word.
 */
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { FilePlus2, Trash2, X } from 'lucide-react'
import { draftSummary, type NewJobDraft } from './state/draft'
import { FOCUS_RING } from './wizardTheme'
import { intlLocale, t } from '@/lib/i18n'
import { Layer } from '../ui/Layer'

const when = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(intlLocale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** "Anna Näidis · teeth: 3 · Thu 3 Dec 14:05" */
export function draftLine(d: NewJobDraft): string {
  const s = draftSummary(d)
  return [s.patient || t('drafts.noPatient'), t('drafts.teeth', { n: s.teeth }), when(d.savedAt)].filter(Boolean).join(' · ')
}

export function DraftPicker({ drafts, patientId, onContinue, onNew, onDelete, onClose }: {
  drafts: NewJobDraft[]
  /** Opened from a patient's card: that patient's drafts first. */
  patientId?: string | null
  onContinue: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  onClose: () => void
}): JSX.Element {
  const [confirm, setConfirm] = useState<string | null>(null)
  const first = useRef<HTMLButtonElement>(null)
  const sorted = patientId
    ? [...drafts.filter(d => d.state.patient?.patientId === patientId), ...drafts.filter(d => d.state.patient?.patientId !== patientId)]
    : drafts

  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); if (confirm) setConfirm(null); else onClose() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [confirm, onClose])

  return (
    <>
      <Layer>
        <motion.div key="drafts-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-modal bg-black/30 backdrop-blur-sm" onClick={onClose} />
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4 pointer-events-none">
          <div role="dialog" aria-modal="true" aria-labelledby="drafts-title" data-draft-picker=""
            className="pointer-events-auto card w-full max-w-lg p-5 flex flex-col gap-4 shadow-panel max-h-full overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <h1 id="drafts-title" className="text-lg font-semibold text-ink">{t('drafts.title')}</h1>
                <p className="text-base text-ink-muted">{t('drafts.sub')}</p>
              </div>
              <button type="button" onClick={onClose} title={t('wizard.close')}
                className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-bg-sidebar ${FOCUS_RING}`}>
                <X size={18} aria-hidden="true" /><span className="sr-only">{t('wizard.close')}</span>
              </button>
            </div>

            <ul className="flex flex-col gap-2">
              {sorted.map((d, i) => (
                <li key={d.id} className="rounded-xl border border-ink-faint/30 p-2 flex flex-wrap items-center gap-2">
                  {confirm === d.id ? (
                    <>
                      <span className="flex-1 min-w-[180px] text-base font-medium text-rose-600">{t('drafts.deleteConfirm', { what: draftLine(d) })}</span>
                      <button type="button" onClick={() => { onDelete(d.id); setConfirm(null) }}
                        className={`min-h-[40px] px-3 rounded-lg text-base font-medium text-white bg-rose-600 hover:bg-rose-700 ${FOCUS_RING}`}>{t('wizard.yesDelete')}</button>
                      <button type="button" onClick={() => setConfirm(null)}
                        className={`min-h-[40px] px-3 rounded-lg text-base text-ink-muted hover:text-ink ${FOCUS_RING}`}>{t('wizard.no')}</button>
                    </>
                  ) : (
                    <>
                      <button ref={i === 0 ? first : undefined} type="button" onClick={() => onContinue(d.id)} data-draft-continue={d.id}
                        className={`flex-1 min-w-[200px] min-h-[44px] px-3 rounded-lg text-left text-base text-ink hover:bg-bg-sidebar ${FOCUS_RING}`}>
                        <span className="font-semibold">{t('drafts.continue')}</span> {draftLine(d)}
                      </button>
                      <button type="button" onClick={() => setConfirm(d.id)} aria-label={t('drafts.delete', { what: draftLine(d) })} title={t('drafts.delete', { what: draftLine(d) })}
                        className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-ink-muted hover:text-rose-600 hover:bg-bg-sidebar ${FOCUS_RING}`}>
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>

            <button type="button" onClick={onNew} data-draft-new=""
              className={`min-h-[48px] px-4 rounded-xl text-base font-semibold text-white bg-accent hover:opacity-90 flex items-center justify-center gap-2 ${FOCUS_RING}`}>
              <FilePlus2 size={18} aria-hidden="true" /> {t('drafts.startNew')}
            </button>
            <p className="text-sm text-ink-muted">{t('drafts.onThisComputer')}</p>
          </div>
        </div>
      </Layer>
    </>
  )
}
