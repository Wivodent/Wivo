/**
 * Settings -> Security: "Kiosk PIN", the 4 digits that leave "Hand the tablet
 * to the patient" (treatment plan feedback A1, sql/192). Each person sets
 * their own; nobody else sees it. The same form is shown when someone without
 * a PIN hands the tablet over (PlanOptions).
 */
import { useEffect, useState } from 'react'
import { Lock, Loader2 } from 'lucide-react'
import { t } from '@/lib/i18n'
import { myPinSet, setMyPin, PIN_RE, type PinSetError } from '../../lib/kioskPin'

export function pinSetErrorText(e: PinSetError): string {
  switch (e) {
    case 'format': return t('kioskPin.format')
    case 'mfa': return t('security.needMfa')
    case 'missing': return t('app.notAvailableYet')
    default: return t('kioskPin.saveFailed')
  }
}

/** Two 4-digit fields (new and again) and Save. */
export function PinForm({ onDone, onCancel, autoFocus }: { onDone: () => void; onCancel?: () => void; autoFocus?: boolean }) {
  const [pin, setPin] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4)
  const mismatch = again.length === 4 && pin !== again
  const ready = PIN_RE.test(pin) && pin === again && !busy

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!ready) return
    setBusy(true); setError(null)
    const r = await setMyPin(pin)
    setBusy(false)
    if (r.ok) { setPin(''); setAgain(''); onDone() } else setError(pinSetErrorText(r.error))
  }

  return (
    <form onSubmit={save} className="space-y-2 max-w-xs">
      <label className="block text-xs text-ink-soft">
        {t('kioskPin.newPin')}
        <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus={autoFocus}
          value={pin} onChange={e => setPin(digits(e.target.value))}
          className="input mt-1 w-28 text-center tracking-[0.5em] font-mono" aria-label={t('kioskPin.newPin')} />
      </label>
      <label className="block text-xs text-ink-soft">
        {t('kioskPin.again')}
        <input type="password" inputMode="numeric" autoComplete="off" maxLength={4}
          value={again} onChange={e => setAgain(digits(e.target.value))}
          className="input mt-1 w-28 text-center tracking-[0.5em] font-mono" aria-label={t('kioskPin.again')} />
      </label>
      {mismatch && <p role="alert" className="text-xs text-rose-500">{t('kioskPin.mismatch')}</p>}
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={!ready} className="btn-primary text-sm disabled:opacity-50">
          {busy && <Loader2 size={13} className="animate-spin" aria-hidden="true" />} {t('kioskPin.save')}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="btn-ghost border border-ink-faint/30 text-sm">{t('security.cancel')}</button>}
      </div>
    </form>
  )
}

export function KioskPinSection() {
  const [set, setSet] = useState<boolean | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = () => { myPinSet().then(setSet, () => setSet(false)) }
  useEffect(load, [])

  async function clear() {
    const r = await setMyPin(null)
    if (r.ok) load(); else setError(pinSetErrorText(r.error))
  }

  return (
    <section>
      <div className="flex items-center gap-2 mb-1">
        <Lock size={14} className="text-accent" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-ink">{t('kioskPin.title')}</h3>
      </div>
      <p className="text-xs text-ink-faint mb-3 max-w-xl">{t('kioskPin.intro')}</p>
      {set === undefined ? <Loader2 size={16} className="animate-spin text-accent" />
        : set === null ? <p className="text-xs text-ink-muted">{t('app.notAvailableYet')}</p>
        : editing ? <PinForm autoFocus onCancel={() => setEditing(false)} onDone={() => { setEditing(false); load() }} />
        : (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs ${set ? 'text-emerald-600' : 'text-ink-muted'}`}>{set ? t('kioskPin.isSet') : t('kioskPin.notSet')}</span>
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost border border-ink-faint/30 text-sm">
              {set ? t('kioskPin.change') : t('kioskPin.set')}
            </button>
            {set && <button type="button" onClick={() => void clear()} className="btn-ghost border border-ink-faint/30 text-sm">{t('kioskPin.remove')}</button>}
          </div>
        )}
      {error && <p role="alert" className="mt-2 text-xs text-rose-500">{error}</p>}
    </section>
  )
}
