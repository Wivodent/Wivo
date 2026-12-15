/**
 * The 4-digit PIN that leaves kiosk mode (sql/192) or reopens an Accept
 * screen left idle (test finding T9). Since sql/196 it is any colleague's
 * who may write treatment plans (docs/OPEN-QUESTIONS.md 41): the database
 * says whose it was and audits the unlock with that name. Two colleagues with
 * the same PIN pick their name. The account password of the signed-in person
 * is the fallback (checked against the sign-in service, audited too).
 */
import { useEffect, useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { checkClinicPin, checkMyPassword, logPasswordUnlock, PIN_RE, type UnlockWhy } from '../../lib/kioskPin'
import { t } from '@/lib/i18n'
import { Layer } from '../ui/Layer'

export function PinUnlockDialog({ planId, why, title, help, onClose, onUnlocked }: {
  planId: string | null
  why: UnlockWhy
  title?: string
  help?: string
  onClose?: () => void
  /** The PIN or the password was right: whose, when the database says. */
  onUnlocked: (name: string | null) => void
}) {
  const [withPassword, setWithPassword] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Two colleagues with this PIN: the PIN kept, the person chosen.
  const [choose, setChoose] = useState<{ pin: string; people: { id: string; name: string }[] } | null>(null)

  async function tryPin(pin: string, person: string | null) {
    const r = await checkClinicPin(pin, planId, why, person)
    if (r.ok) { onUnlocked(r.name); return true }
    if (r.reason === 'choose') { setChoose({ pin, people: r.people }); return false }
    if (r.reason === 'wrong') setError(t('kioskPin.wrong', { n: r.left }))
    else if (r.reason === 'locked') setError(t('kioskPin.locked'))
    else if (r.reason === 'no_pin' || r.reason === 'missing') { setWithPassword(true); setError(t('kioskPin.usePassword')) }
    else setError(t('kioskPin.checkFailed'))
    return false
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    try {
      if (withPassword) {
        if (await checkMyPassword(value)) { await logPasswordUnlock(planId, why); onUnlocked(null); return }
        setError(t('security.wrongPassword'))
      } else if (await tryPin(value, null)) {
        return
      }
      setValue('')
    } finally {
      setBusy(false)
    }
  }
  // Four digits are enough: no extra tap.
  useEffect(() => { if (!withPassword && !choose && PIN_RE.test(value)) void submit() }, [value, withPassword]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Layer>
      <div role="alertdialog" aria-modal="true" aria-label={title ?? t('kioskPin.unlockTitle')} className="fixed inset-0 z-modal flex items-center justify-center bg-black/50 p-4">
        <form onSubmit={submit} className="w-full max-w-xs space-y-3 rounded-2xl bg-bg-card p-5 shadow-xl" data-plan-unlock>
          <div className="flex items-center gap-2">
            <Lock size={16} className="text-accent" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink">{title ?? t('kioskPin.unlockTitle')}</h2>
          </div>
          {choose ? (
            <div className="space-y-2" data-plan-unlock-choose>
              <p className="text-xs text-ink-muted">{t('kioskPin.choosePerson')}</p>
              {choose.people.map(p => (
                <button key={p.id} type="button" disabled={busy} className="btn-secondary w-full justify-center text-sm"
                  onClick={async () => {
                    setBusy(true); setError(null)
                    try { if (!(await tryPin(choose.pin, p.id))) setChoose(null) } finally { setBusy(false) }
                  }}>
                  {p.name}
                </button>
              ))}
            </div>
          ) : (
            <>
              <p className="text-xs text-ink-muted">{withPassword ? t('kioskPin.passwordHelp') : help ?? t('kioskPin.pinHelpAnyone')}</p>
              {withPassword ? (
                <input type="password" autoFocus autoComplete="current-password" value={value} onChange={e => setValue(e.target.value)}
                  className="input w-full" aria-label={t('kioskPin.password')} />
              ) : (
                <input type="password" inputMode="numeric" autoFocus autoComplete="off" maxLength={4} value={value}
                  onChange={e => setValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="input w-full text-center font-mono text-2xl tracking-[0.6em]" aria-label={t('kioskPin.pin')} />
              )}
            </>
          )}
          {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="text-xs font-semibold text-accent underline" onClick={() => { setWithPassword(w => !w); setValue(''); setError(null); setChoose(null) }}>
              {withPassword ? t('kioskPin.usePin') : t('kioskPin.usePasswordLink')}
            </button>
            <div className="flex gap-2">
              {onClose && <button type="button" onClick={onClose} className="btn-secondary text-sm">{t('security.cancel')}</button>}
              {withPassword && (
                <button type="submit" disabled={busy || !value} className="btn-primary text-sm disabled:opacity-50">
                  {busy && <Loader2 size={13} className="animate-spin" />} {t('security.continue')}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </Layer>
  )
}
