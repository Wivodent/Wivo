/**
 * "Show on a tablet or phone" (test finding T2): the QR code that opens this
 * plan's presentation on another device, how long it works, how many times it
 * was opened, and "Stop showing". Closing the window keeps the code working;
 * leaving Present mode ends it.
 */
import { format } from 'date-fns'
import { Loader2, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { QrCode } from './QrCode'
import type { ScreenProblem, ScreenSession } from './usePlanScreen'
import { Layer } from '../../ui/Layer'

export function ScreenQrDialog(p: {
  session: ScreenSession | null
  opens: number
  problem: ScreenProblem
  starting: boolean
  onStop: () => void
  onClose: () => void
  /** A new code, after the last one ended or could not be made. */
  onRestart: () => void
}) {
  const problem = p.problem === 'unavailable' ? t('app.notAvailableYet')
    : p.problem === 'failed' ? t('plan.secondScreenFailed')
      : p.problem === 'ended' ? t('plan.secondScreenEnded') : null
  return (
    <Layer>
      <div role="dialog" aria-modal="true" aria-label={t('plan.secondScreenTitle')} className="fixed inset-0 z-modal flex items-center justify-center bg-black/50 p-4"
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); p.onClose() } }}>
        <div className="w-full max-w-sm space-y-3 rounded-2xl bg-bg-card p-5 text-center shadow-xl" data-plan-screen-dialog>
          <div className="flex items-start justify-between gap-2 text-left">
            <h2 className="text-base font-bold text-ink">{t('plan.secondScreenTitle')}</h2>
            <button type="button" onClick={p.onClose} aria-label={t('plan.close')} title={t('plan.close')} className="rounded p-1 text-ink-muted hover:bg-bg-sidebar">
              <X size={16} />
            </button>
          </div>
          {p.session ? (
            <>
              <div className="mx-auto w-fit rounded-xl border border-ink-faint/20 bg-white p-2">
                <QrCode text={p.session.url} label={t('plan.secondScreenTitle')} />
              </div>
              <p className="text-left text-sm text-ink-soft">{t('plan.secondScreenScan')}</p>
              <p className="text-left text-xs text-ink-muted" data-plan-screen-until>
                {t('plan.secondScreenUntil', { time: format(new Date(p.session.expiresAt), 'HH:mm') })}
                {' · '}{t('plan.secondScreenOpens', { n: p.opens })}
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={p.onStop} className="btn-secondary" data-plan-screen-stop>{t('plan.secondScreenStop')}</button>
                <button type="button" onClick={p.onClose} className="btn-primary">{t('plan.close')}</button>
              </div>
            </>
          ) : p.starting ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-ink-muted"><Loader2 size={16} className="animate-spin" /> {t('plan.secondScreenStarting')}</p>
          ) : (
            <>
              {problem && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-left text-xs font-medium text-red-800">{problem}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={p.onClose} className="btn-secondary">{t('plan.close')}</button>
                {p.problem !== 'unavailable' && (
                  <button type="button" onClick={p.onRestart} className="btn-primary" data-plan-screen-new>{t('plan.secondScreenNew')}</button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Layer>
  )
}
