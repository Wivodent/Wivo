/**
 * "Report a bug" (spec, Phase 1): sends the version, the organisation, the
 * screen, the description and the latest errors, after showing the person
 * exactly that, with e-mails, phone numbers and personal codes removed
 * (lib/bugReport; docs/SECURITY-REVIEW-2026-12.md, M6). A screenshot ONLY if the
 * user adds one themselves — the app never takes one, because a screenshot
 * of Wivo almost always shows a patient's name.
 */
import { useState, type ReactNode } from 'react'
import { Bug, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { recentErrors } from '../lib/errorLog'
import { describeError } from './Patients/errors'
import { bugReportPayload, type BugReportPayload } from '../lib/bugReport'
import { t } from '@/lib/i18n'
import { Layer } from './ui/Layer'

export function BugReportButton({ screen, version, compact, tone = 'nav' }: {
  screen: string
  version: string | null
  compact: boolean
  /** Where it sits: the sidebar ('nav') or a menu on a card ('menu', the account menu). */
  tone?: 'nav' | 'menu'
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={t('bugReport.reportABug')}
        className={tone === 'menu'
          ? 'flex w-full items-center gap-2 text-sm text-ink'
          : `flex items-center gap-1.5 text-nav/70 hover:text-white ${compact ? 'justify-center' : 'text-[11px]'}`}>
        <Bug size={tone === 'menu' ? 15 : 13} aria-hidden="true" />
        {!compact && t('bugReport.reportABug')}
      </button>
      {open && <BugReportDialog screen={screen} version={version} onClose={() => setOpen(false)} />}
    </>
  )
}

function BugReportDialog({ screen, version, onClose }: { screen: string; version: string | null; onClose: () => void }) {
  const [message, setMessage] = useState('')
  const [shot, setShot] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  // The review step (docs/SECURITY-REVIEW-2026-12.md, M6): the payload is made
  // once, shown as it is, and that same object is sent.
  const [review, setReview] = useState<BugReportPayload | null>(null)
  const errors = recentErrors()

  function check() {
    setError(null)
    setReview(bugReportPayload({ message, screen, version, errors, withScreenshot: !!shot }))
  }

  async function send() {
    if (!review) return
    setBusy(true)
    setError(null)
    try {
      const { data, error: err } = await supabase.rpc('submit_bug_report', { ...review })
      if (err) throw err
      const row = ((data ?? []) as { id: string; screenshot_path: string | null }[])[0]
      if (shot && row?.screenshot_path) {
        const { error: upErr } = await supabase.storage.from('bug-reports')
          .upload(row.screenshot_path, shot, { contentType: shot.type, upsert: false })
        if (upErr) throw upErr
        await supabase.rpc('confirm_bug_screenshot', { p_report: row.id })
      }
      setSent(true)
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Layer>
      <div className="fixed inset-0 z-modal bg-black/30 flex items-center justify-center p-6" role="dialog" aria-modal="true">
        <div className="w-full max-w-lg bg-bg-card rounded-2xl shadow-panel p-5 space-y-3 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-ink">{review && !sent ? t('bugReport.reviewTitle') : t('bugReport.reportABug')}</h2>
            <button type="button" onClick={onClose} aria-label={t('bugReport.close')} className="ml-auto text-ink-muted hover:text-ink"><X size={16} /></button>
          </div>
          {sent ? (
            <p className="text-sm text-emerald-600">{t('bugReport.thanks')}</p>
          ) : review ? (
            <>
              <p className="text-xs text-ink-muted">{t('bugReport.reviewScrubbed')}</p>
              <dl className="text-xs space-y-2">
                <ReviewRow label={t('bugReport.fieldMessage')}>
                  <pre className="whitespace-pre-wrap break-words font-sans text-ink bg-bg-sidebar rounded-lg p-2">{review.p_message}</pre>
                </ReviewRow>
                <ReviewRow label={t('bugReport.fieldVersion')}>{review.p_app_version || '—'}</ReviewRow>
                <ReviewRow label={t('bugReport.fieldScreen')}>{review.p_screen}</ReviewRow>
                <ReviewRow label={t('bugReport.fieldOrganisation')}>{t('bugReport.yourOrganisation')}</ReviewRow>
                <ReviewRow label={t('bugReport.fieldScreenshot')}>{shot ? shot.name : t('bugReport.none')}</ReviewRow>
                <ReviewRow label={t('bugReport.fieldErrors', { count: review.p_recent_errors.length })}>
                  {review.p_recent_errors.length === 0 ? t('bugReport.none') : (
                    <pre className="whitespace-pre-wrap break-words text-[11px] text-ink-muted bg-bg-sidebar rounded-lg p-2 max-h-48 overflow-y-auto">
                      {review.p_recent_errors.map(e => [`${e.at} ${e.message}`, e.stack].filter(Boolean).join('\n')).join('\n\n')}
                    </pre>
                  )}
                </ReviewRow>
              </dl>
              {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReview(null)} disabled={busy} className="btn-ghost text-sm">{t('bugReport.back')}</button>
                <button type="button" onClick={send} disabled={busy} className="btn-primary text-sm disabled:opacity-50">
                  {t('bugReport.send')}
                </button>
              </div>
            </>
          ) : (
            <>
              <textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} autoFocus
                placeholder={t('bugReport.whatHappened')} aria-label={t('bugReport.whatHappened')} className="input w-full resize-y" />
              <p className="text-xs font-medium text-amber-700">{t('bugReport.noPatientNames')}</p>
              <label className="block text-sm text-ink">
                {t('bugReport.attachScreenshot')}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="block mt-1 text-xs"
                  onChange={e => setShot(e.target.files?.[0] ?? null)} />
                <span className="block text-xs text-ink-muted">{t('bugReport.screenshotWarning')}</span>
              </label>
              <p className="text-xs text-ink-muted">
                {t('bugReport.whatIsSent', { version: version ?? '—', screen, errors: errors.length })}
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={onClose} className="btn-ghost text-sm">{t('bugReport.cancel')}</button>
                <button type="button" onClick={check} disabled={!message.trim()} className="btn-primary text-sm disabled:opacity-50">
                  {t('bugReport.review')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </Layer>
  )
}

function ReviewRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-ink-faint">{label}</dt>
      <dd className="text-ink mt-0.5">{children}</dd>
    </div>
  )
}
