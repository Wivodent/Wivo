/**
 * "Create the owner account" (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.5), shown
 * instead of the sign-in to the first person at a clinic that provisioning
 * set up with no owner: e-mail, password twice, claim code. The clinic's own
 * `wivo-update` makes the account only with the right code, once, within 14
 * days (sql/173). Then Wivo signs in with it, and the authenticator comes at
 * once (MfaGate: nobody skips it).
 *
 * The owner's password goes from this screen to the clinic's own project and
 * nowhere else; Wivo never sees it.
 *
 * SignInOrClaim decides which screen: only after "Connect Wivo to your
 * clinic" marked the licence's organisation (lib/ownerClaim), and only while
 * the clinic's answer is that it can still be claimed. Everyone else gets the
 * sign-in, as before.
 */
import { useEffect, useState } from 'react'
import { Loader2, Lock, Mail, KeyRound, Eye, EyeOff, ArrowLeft, Building2 } from 'lucide-react'
import { supabase, signIn } from '../../lib/supabase'
import { licensedBoot } from '../../lib/licensedApi'
import {
  claimFormProblem, claimOwner, claimReasonText, claimScreenFor, claimSettled, claimStatus, claimStatusNotice, clearClaimPending,
  pendingClaimOrg, type Ask, type ClaimStatus,
} from '../../lib/ownerClaim'
import { LoginPage } from './LoginPage'
import { firstLoadPending } from '../../lib/firstScreen'
import { FirstScreen } from '../FirstScreen'
import wivoLogo from '../../assets/Wivo Logo.png'
import { t, lang, setLang, LANGUAGES } from '@/lib/i18n'

/** The clinic's own `wivo-update`, before sign-in (the publishable key only). A refusal's own body says why. */
export const askWivoUpdate: Ask = async body => {
  const { data, error } = await supabase.functions.invoke('wivo-update', { body })
  if (!error) return { data: (data ?? null) as Record<string, unknown> | null, error: null }
  const context = (error as { context?: { json?: () => Promise<unknown> } }).context
  const answer = (await context?.json?.().catch(() => null)) as Record<string, unknown> | null
  return answer && typeof answer === 'object' ? { data: answer, error: null } : { data: null, error: 'no_answer' }
}

type View = 'checking' | 'claim' | 'sign-in'

/** The sign-in, or the claim when this computer just connected to a clinic that has no owner yet. */
export function SignInOrClaim({ org = pendingClaimOrg(), ask = askWivoUpdate }: { org?: string | null; ask?: Ask }) {
  const [view, setView] = useState<View>(org ? 'checking' : 'sign-in')
  const [status, setStatus] = useState<ClaimStatus>({ state: 'unreachable' })
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!org) return
    let live = true
    void claimStatus(ask, org).then(s => {
      if (!live) return
      if (claimSettled(s)) clearClaimPending()
      setStatus(s)
      setView(claimScreenFor(s))
    })
    return () => { live = false }
  }, [org, ask])

  if (view === 'checking') {
    if (firstLoadPending()) return <div className="fixed inset-0 bg-nav-bg" />
    return (
      <div className="fixed inset-0 bg-nav-bg flex flex-col items-center justify-center gap-4">
        <img src={wivoLogo} alt="Wivo" className="w-16 h-16 rounded-xl" />
        <Loader2 size={24} className="text-accent animate-spin" />
      </div>
    )
  }
  if (view === 'claim' && org) {
    return (
      <>
        <FirstScreen />
        <OwnerClaim org={org} status={status} ask={ask}
          onSignIn={(typed, readyNotice) => { setEmail(typed); setNotice(readyNotice); setView('sign-in') }} />
      </>
    )
  }
  // Still waiting for an answer about the owner (no connection just now): the claim stays one click away.
  const canClaim = !!org && status.state === 'unreachable'
  return (
    <>
      <FirstScreen />
      <LoginPage initialEmail={email} notice={notice} onCreateOwner={canClaim ? () => setView('claim') : undefined} />
    </>
  )
}

export function OwnerClaim({
  org, status, ask = askWivoUpdate, onSignIn, clinicName = licensedBoot().name, signInWith = signIn, initialError,
}: {
  org: string
  status: ClaimStatus
  ask?: Ask
  /** To the sign-in, with the address typed here and, after a claim, a note that the account is ready. */
  onSignIn: (email: string, notice: string | null) => void
  clinicName?: string | null
  signInWith?: (email: string, password: string) => Promise<{ error: unknown }>
  /** What the screen opens with (the previews' refusals); else the clinic's own state, when locked or expired. */
  initialError?: string | null
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [code, setCode] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(initialError ?? claimStatusNotice(status))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const form = { email, password, password2, code }
    const problem = claimFormProblem(form)
    if (problem) { setError(t(problem)); return }
    setBusy(true); setError(null)
    try {
      const answer = await claimOwner(ask, org, form)
      if (!answer.ok) {
        if (answer.reason === 'already_owned' || answer.reason === 'nothing_to_claim') clearClaimPending()
        setError(claimReasonText(answer))
        return
      }
      clearClaimPending()
      // Signed in, the app moves on by itself: the authenticator first (MfaGate), then the clinic.
      const { error: signInError } = await signInWith(email.trim(), password)
      if (signInError) onSignIn(email.trim(), t('claim.readySignIn'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-nav-bg flex items-center justify-center p-4 overflow-y-auto">
      <div className="relative bg-bg-card rounded-2xl shadow-panel p-8 w-full max-w-md space-y-5 my-auto">
        <div className="absolute right-3 top-3 flex gap-1">
          {LANGUAGES.map(l => (
            <button key={l.key} type="button" onClick={() => setLang(l.key)} aria-pressed={lang === l.key}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                lang === l.key ? 'bg-accent/10 text-accent' : 'text-ink-faint hover:text-ink'}`}>
              {l.label}
            </button>
          ))}
        </div>
        <div className="text-center space-y-2">
          <img src={wivoLogo} alt="Wivo" className="w-16 h-16 rounded-xl mx-auto" />
          <h1 className="text-xl font-bold text-ink">{t('claim.title')}</h1>
          {clinicName && (
            <p className="flex items-center justify-center gap-2 text-sm font-semibold text-ink">
              <Building2 size={14} className="text-accent" /> {clinicName}
            </p>
          )}
          <p className="text-sm text-ink-muted">{t('claim.intro')}</p>
        </div>

        <form onSubmit={e => void submit(e)} className="space-y-4" noValidate>
          <div>
            <label className="label" htmlFor="claim-email">{t('claim.email')}</label>
            <div className="relative">
              <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input id="claim-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                className="input pl-9" autoComplete="username" autoCapitalize="none" autoCorrect="off" autoFocus required />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="claim-password">{t('claim.password')}</label>
            <div className="relative">
              <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input id="claim-password" type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                className="input pl-9 pr-9" autoComplete="new-password" required />
              <button type="button" onClick={() => setShowPw(v => !v)} tabIndex={-1}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors">
                {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-ink-faint">{t('claim.passwordHelp')}</p>
          </div>
          <div>
            <label className="label" htmlFor="claim-password2">{t('claim.passwordAgain')}</label>
            <div className="relative">
              <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input id="claim-password2" type={showPw ? 'text' : 'password'} value={password2} onChange={e => setPassword2(e.target.value)}
                className="input pl-9" autoComplete="new-password" required />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="claim-code">{t('claim.code')}</label>
            <div className="relative">
              <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input id="claim-code" type="text" value={code} onChange={e => setCode(e.target.value)}
                placeholder="XXXX-XXXX-XXXX-XXXX" className="input pl-9 font-mono uppercase tracking-wider"
                autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} required />
            </div>
            <p className="mt-1 text-[11px] text-ink-faint leading-relaxed">{t('claim.codeHelp')}</p>
          </div>

          {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

          <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary w-full justify-center disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" /> : t('claim.create')}
          </button>
          <p className="text-[11px] text-ink-faint leading-relaxed">{t('claim.afterHelp')}</p>
          <button type="button" onClick={() => onSignIn(email.trim(), null)} disabled={busy}
            className="flex items-center justify-center gap-1 w-full text-xs text-accent hover:underline disabled:opacity-50">
            <ArrowLeft size={12} aria-hidden="true" /> {t('claim.haveAccount')}
          </button>
        </form>
      </div>
    </div>
  )
}
