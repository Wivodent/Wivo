/**
 * Seaded → Litsents. Where a key is pasted in and its state is readable.
 */
import { useEffect, useState } from 'react'
import { KeyRound, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
import {
  MODULE_KEYS, PLAN_LABEL, licenceApiOrigins, type LicenceModule,
} from '@shared/license/token'
import { useLicense } from '../../hooks/useLicense'
import { BUILD_HAS_ADDRESS, apiUrl } from '../../lib/supabase'
import { licenceInstallPlan, payloadFromBridge, type LicenceInstallPlan } from '../../lib/connectClinic'
import { MODULE_LABEL } from '../../lib/licenceChange'
import { t } from '@/lib/i18n'

export function LicenseSection() {
  const { status, enforced, loading, install, modules } = useLicense()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  // Another clinic's licence, or one that moves the app to another database:
  // shown with its name and address, and written only after "Install anyway"
  // (SECURITY-REVIEW-2026-12 M4). Nothing is written while this is open.
  // The token asked about is kept with the question: what is confirmed is what is written.
  const [asking, setAsking] = useState<(Extract<LicenceInstallPlan, { step: 'ask' }> & { token: string }) | null>(null)

  // A .wivolicence file opened while Wivo is running: filled in here, for the
  // owner to install (main/licenceFile.ts). Nothing is installed by itself.
  useEffect(() => {
    const w = (window as unknown as { wivo?: { licenceFile?: () => Promise<string | null>; onLicenceFile?: (cb: (t: string) => void) => () => void } }).wivo
    let live = true
    void w?.licenceFile?.().then(found => { if (live && found) { setToken(found); setAsking(null) } }).catch(() => {})
    const off = w?.onLicenceFile?.(found => { setToken(found); setAsking(null) })
    return () => { live = false; off?.() }
  }, [])

  async function handleInstall() {
    const checked = token
    setBusy(true); setMessage(null); setAsking(null)
    try {
      const w = (window as unknown as { wivo?: { licenceCheck?: (t: string) => Promise<unknown> } }).wivo
      if (!w?.licenceCheck) { setMessage(t('settings.couldNotSaveTheKey')); return }
      const next = payloadFromBridge(await w.licenceCheck(checked))
      const plan = licenceInstallPlan(next, status.payload, apiUrl, BUILD_HAS_ADDRESS)
      if (plan.step === 'invalid') {
        setMessage(t('settings.thisKeyIsNotValidCheck'))
      } else if (plan.step === 'other-server') {
        // The key is good, but not for the server this app is pointed at. The
        // database client was built when the app started and cannot be moved;
        // nothing is written, so this clinic's licence stays as it was.
        setToken('')
        setMessage(t('settings.theKeyIsForAnotherServer'))
      } else if (plan.step === 'ask') {
        setAsking({ ...plan, token: checked })
      } else {
        await write(checked, false)
      }
    } catch {
      setMessage(t('settings.couldNotSaveTheKey'))
    } finally {
      setBusy(false)
    }
  }

  /** Writes the licence: only after the plan said so, or the person confirmed. */
  async function write(checked: string, reconnect: boolean) {
    const next = await install(checked)
    if (next.state === 'invalid' || next.state === 'missing') {
      setMessage(t('settings.couldNotSaveTheKey'))
      return
    }
    setToken('')
    if (reconnect) {
      // The shared build: the licence is where it connects. Reload to connect there.
      setMessage(t('settings.licenceReconnecting'))
      window.setTimeout(() => window.location.reload(), 1200)
    } else {
      setMessage(t('settings.licenceInstalled'))
    }
  }

  async function confirmInstall() {
    if (!asking) return
    const { token: checked, reconnect } = asking
    setBusy(true); setAsking(null)
    try {
      await write(checked, reconnect)
    } catch {
      setMessage(t('settings.couldNotSaveTheKey'))
    } finally {
      setBusy(false)
    }
  }

  function cancelInstall() {
    setAsking(null)
    setMessage(t('settings.licenceNothingInstalled'))
  }

  const tone =
    status.state === 'active' ? 'text-emerald-600' :
    status.state === 'grace'  ? 'text-amber-600'   : 'text-red-600'

  return (
    <section>
      <h3 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
        <KeyRound size={14} className="text-accent" /> {t('settings.licence')}
      </h3>

      {!enforced ? (
        <p className="text-xs text-ink-muted max-w-xl leading-relaxed">
          {t('settings.thisBuildDoesNotCheckThe')}{' '}
          <code className="px-1 rounded bg-bg-sidebar">LICENCE_PUBLIC_KEYS</code>{' '}
          {t('settings.isSet')}
        </p>
      ) : loading ? (
        <p className="text-xs text-ink-faint">{t('settings.checking')}</p>
      ) : (
        <>
          <div className="border-t border-ink-faint/15 pt-4 mb-4 max-w-xl">
            <p className={`text-sm font-semibold flex items-center gap-1.5 ${tone}`}>
              {status.state === 'active'
                ? <CheckCircle2 size={14} />
                : <AlertTriangle size={14} />}
              {status.state === 'active' ? t('settings.valid') :
               status.state === 'grace'   ? t('settings.expiredOfGraceLeftDayDays', { status, graceLeft: status.graceLeft }) :
               status.state === 'invalid' ? t('settings.notValid') :
               status.state === 'expired' ? t('settings.expiredReadOnly') : t('settings.missing')}
            </p>
            {status.payload && (
              <dl className="mt-2 space-y-1 text-xs">
                <Row label={t('settings.licensedTo')} value={status.payload.name} />
                <Row label={t('settings.plan')} value={PLAN_LABEL[status.payload.plan]} />
                <Row label={t('settings.users')} value={status.payload.seats?.toString() ?? t('settings.unlimited2')} />
                <Row label={t('settings.validUntil')} value={status.payload.exp} />
                {/* v2 only. A v1 key has neither, and showing an empty row
                    would read as "nothing is allowed" rather than "this key
                    predates the field". */}
                {status.payload.org && (
                  <Row label={t('settings.organisation')} value={status.payload.org} />
                )}
                <Row
                  label={t('settings.apiAddress')}
                  value={licenceApiOrigins(status.payload).join(', ') || t('settings.apiAddressAny')}
                />
                <Row label={t('settings.modules')} value={moduleList(modules)} />
              </dl>
            )}
            <p className="text-[11px] text-ink-faint mt-3 leading-relaxed">
              {t('settings.aSwitchedOffPartIsHidden')}
            </p>
            {status.state === 'active' && status.daysLeft != null && status.daysLeft <= 30 && (
              <p className="text-[11px] text-amber-600 mt-2">
                {t('settings.expiresInDayDays', { status, daysLeft: status.daysLeft })}
              </p>
            )}
          </div>

          <label className="label">{t('settings.newLicenceKey')}</label>
          <textarea
            value={token}
            onChange={e => { setToken(e.target.value); setAsking(null) }}
            rows={3}
            placeholder="WIVO1.…"
            className="input resize-none font-mono text-[11px] max-w-xl"
          />
          {asking && (
            <div role="alertdialog" aria-labelledby="licence-ask-title"
              className="mt-2 max-w-xl rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
              <p id="licence-ask-title" className="text-sm font-semibold text-amber-700 flex items-center gap-1.5">
                <AlertTriangle size={14} />
                {asking.why === 'reconnect' ? t('settings.licenceAskReconnect') : t('settings.licenceAskOtherClinic')}
              </p>
              <dl className="space-y-1 text-xs">
                <Row label={t('settings.licenceAskClinic')} value={asking.name} />
                <Row label={t('settings.licenceAskAddress')} value={asking.address} />
              </dl>
              <p className="text-[11px] text-ink-muted leading-relaxed">{t('settings.licenceAskOnlyIf')}</p>
              <div className="flex items-center gap-2">
                <button onClick={cancelInstall} disabled={busy} className="btn-primary disabled:opacity-50">
                  {t('settings.licenceAskCancel')}
                </button>
                <button onClick={confirmInstall} disabled={busy}
                  className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50">
                  {t('settings.licenceAskInstallAnyway')}
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 mt-2">
            <button
              onClick={handleInstall}
              disabled={busy || !token.trim() || asking !== null}
              className="btn-primary disabled:opacity-50"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
              {t('settings.install')}
            </button>
            {message && <p className="text-xs text-ink-muted">{message}</p>}
          </div>
          <p className="text-[11px] text-ink-faint mt-2 max-w-xl leading-relaxed">
            {t('settings.theKeyBelongsToYourCompany')}
          </p>
        </>
      )}
    </section>
  )
}

/** The modules, named, in a fixed order so the line does not reshuffle. */
function moduleList(modules: readonly LicenceModule[]): string {
  if (modules.length === 0) return t('settings.moduleNone')
  if (modules.length === MODULE_KEYS.length) return t('settings.moduleAll')
  return MODULE_KEYS.filter(m => modules.includes(m)).map(m => MODULE_LABEL[m]()).join(', ')
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-faint">{label}</dt>
      <dd className="text-ink font-medium">{value}</dd>
    </div>
  )
}
