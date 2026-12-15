/**
 * The login screen's two lists (2.5.0, Kevin, 12 Dec):
 *
 * - Accounts signed in on this device (every build): the name and how the
 *   person signs in; a click fills it in and the password is typed; "x"
 *   forgets one. Nothing secret is kept (lib/rememberedAccounts).
 * - Dev accounts (a development build only, lib/devAccounts): one click
 *   switches to the account's saved session; a session that no longer works
 *   asks the password once. Also in the top bar. Sign out keeps the saved
 *   session (lib/devAccounts devSignOut); "x", "Forget on this computer",
 *   ends it on the server and removes the account.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2, User, Users, X } from 'lucide-react'
import { displayIdentity, signIn } from '../../lib/supabase'
import { forgetAccount, rememberedAccounts, type RememberedAccount } from '../../lib/rememberedAccounts'
import {
  devAccountsOn, forgetDevAccount, listDevAccounts, switchDevAccount, type DevAccountInfo,
} from '../../lib/devAccounts'
import { apiUrl } from '../../lib/supabase'
import { t } from '@/lib/i18n'
import { Floating } from '../ui/Layer'

/** Accounts signed in on this device: a click fills the sign-in (the password is still typed). */
export function RememberedAccountsList({ onPick }: { onPick: (login: string) => void }) {
  const [list, setList] = useState<RememberedAccount[]>(() => rememberedAccounts())
  if (list.length === 0) return null
  return (
    <section aria-label={t('auth.onThisDevice')} data-remembered-accounts className="space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{t('auth.onThisDevice')}</p>
      <ul className="space-y-1">
        {list.map(a => {
          const login = displayIdentity(a.email)
          return (
            <li key={a.email} className="flex items-center gap-1 rounded-lg border border-ink-faint/30 hover:border-accent">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left" onClick={() => onPick(login)}>
                <User size={14} className="flex-shrink-0 text-ink-faint" aria-hidden="true" />
                <span className="min-w-0">
                  {a.name && <span className="block truncate text-sm font-semibold text-ink">{a.name}</span>}
                  <span className="block truncate text-xs text-ink-muted">{login}</span>
                </span>
              </button>
              <button type="button" className="p-2 text-ink-faint hover:text-ink" aria-label={t('auth.forgetAccount', { name: a.name ?? login })}
                title={t('auth.forgetAccount', { name: a.name ?? login })}
                onClick={() => { forgetAccount(a.email); setList(rememberedAccounts()) }}>
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Dev accounts: a development build only. Nothing at all elsewhere. */
export function DevAccountsList({ onSwitched, onNeedsPassword }: {
  onSwitched: () => void
  /** Its saved session no longer works: sign in with the password once. */
  onNeedsPassword: (email: string) => void
}) {
  const [list, setList] = useState<DevAccountInfo[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const on = devAccountsOn()
  useEffect(() => { if (on) void listDevAccounts().then(setList) }, [on])
  if (!on || list.length === 0) return null
  const pick = async (a: DevAccountInfo) => {
    if (busy) return
    setBusy(a.email)
    try {
      const r = await switchDevAccount(a)
      if (r === 'switched') onSwitched()
      else if (r === 'needsPassword') onNeedsPassword(a.email)
    } finally { setBusy(null) }
  }
  return (
    <section aria-label={t('auth.devAccounts')} data-dev-accounts className="space-y-1 rounded-xl border border-dashed border-amber-400 bg-amber-50/60 p-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">{t('auth.devAccounts')}</p>
      <ul className="space-y-1">
        {list.map(a => {
          const other = a.projectUrl !== apiUrl
          return (
            <li key={`${a.email}|${a.projectUrl}`} className="flex items-center gap-1 rounded-lg bg-bg-card">
              <button type="button" disabled={other || busy !== null} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left disabled:opacity-50"
                title={other ? t('auth.devOtherProject', { url: a.projectUrl }) : a.projectUrl} onClick={() => pick(a)}>
                {busy === a.email ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Users size={14} className="flex-shrink-0 text-amber-700" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{a.name ?? displayIdentity(a.email)}</span>
                  <span className="block truncate text-xs text-ink-muted">
                    {[a.clinic, displayIdentity(a.email), a.hasSession ? null : t('auth.devNoSession')].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
              <button type="button" disabled={busy !== null} className="p-2 text-ink-faint hover:text-ink" data-dev-forget
                aria-label={t('auth.devForget', { name: a.name ?? displayIdentity(a.email) })} title={t('auth.devForget', { name: a.name ?? displayIdentity(a.email) })}
                onClick={async () => { setBusy(a.email); try { await forgetDevAccount(a) } finally { setBusy(null) } setList(await listDevAccounts()) }}>
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * The top bar's dev account switch: the list, and for an account whose
 * session no longer works, its password once. The window reloads on the new
 * account, so nothing of the old one stays on screen.
 */
export function DevAccountSwitch() {
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState<string | null>(null)
  const [pw, setPw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  if (!devAccountsOn()) return null
  const reload = () => window.location.reload()
  return (
    <div className="relative">
      <button ref={button} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} title={t('auth.devAccounts')} aria-label={t('auth.devAccounts')}
        className="p-1.5 text-amber-300 hover:text-amber-200 rounded-lg" data-dev-account-switch>
        <Users size={14} aria-hidden="true" />
      </button>
      <Floating anchor={button} open={open} onClose={() => setOpen(false)} placement="bottom-end" offset={4} data="dev-accounts"
        className="w-72 space-y-2 rounded-xl border border-ink-faint/20 bg-bg-card p-2 shadow-panel">
          <DevAccountsList onSwitched={reload} onNeedsPassword={email => { setAsk(email); setPw(''); setError(null) }} />
          {ask && (
            <form className="space-y-1.5" onSubmit={async e => {
              e.preventDefault()
              setBusy(true)
              setError(null)
              const { error: err } = await signIn(ask, pw)
              setBusy(false)
              if (err) setError(t('auth.wrongUsernameOrPassword'))
              else reload()
            }}>
              <p className="text-xs text-ink-soft">{t('auth.devSignInAgain', { email: displayIdentity(ask) })}</p>
              <input type="password" autoFocus className="input text-sm" value={pw} onChange={e => setPw(e.target.value)}
                aria-label={t('auth.password')} placeholder={t('auth.password')} />
              {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
              <button type="submit" disabled={busy || !pw} className="btn-primary w-full justify-center disabled:opacity-50">{t('auth.signIn')}</button>
            </form>
          )}
      </Floating>
    </div>
  )
}
