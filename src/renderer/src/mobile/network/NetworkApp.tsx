/**
 * The phone app's Network mode, at /network (docs/PLAN-NETWORK-1.md, D): for
 * an outside technician, doctor, clinic or lab with a Wivo Network account.
 * Works in a computer's browser too.
 *
 *   sign up / sign in → the second factor → the profile
 *   → home, mobile first (the canvas boards NetworkPhone and NetworkClient,
 *     2026-11-30): tabs at the bottom (My orders, Clinics, New order in the
 *     middle, Profile). My orders: every clinic's orders, searched, Open and
 *     Done. Clinics: connected and waiting ones, finding a clinic (the
 *     directory, or an invite link /network/join/<code>). Profile: the
 *     account, installing the app, signing out
 *   → New order in three steps: the clinic and the patient's reference, the
 *     teeth and the work (the mouth map: tap a tooth, hold and slide for
 *     several), the scans and Send
 *   → an order: its five-step bar (Sent, Accepted, Production, Shipped,
 *     Fitted), the case on the mouth map, its price, files, Order again
 *     (the same case for a new patient reference), and the conversation as
 *     its own screen with the order's events in it; on a wide screen the
 *     conversation sits beside the order. Ending the connection only from the
 *     clinic's "⋯" menu, asked first
 *
 * Nothing final sits beside an ordinary button or happens without a question:
 * ending a connection asks, with the clinic's name; leaving a filled-in order
 * asks "Discard this order?".
 *
 * Only what Wivo has is shown: no rating, no stage names, no dates it does
 * not keep.
 *
 * Nothing here talks to the clinic's database directly: the Network gives a
 * token for one clinic, the clinic's network-client gives a session (lib/network).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueries, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { ChevronLeft, Plus, Search, LogOut, Send, Download, Paperclip, Check, Clock, Building2, MoreHorizontal, X, Undo2, Bolt, Bell, Globe, ClipboardList, User, Smartphone, Repeat, MessageCircle } from 'lucide-react'
import { format } from 'date-fns'
import {
  network, networkConfigured, myAccount, saveAccount, directory, clinicByInvite, myConnections,
  requestConnection, endConnection, connect, clinicApi, NetworkError, acceptTerms, signInMetadata, savePreferredLanguage,
  type Account, type Connection, type DirectoryClinic, type ClinicSession, type ClientOrderSummary, type ClientOrderDetail, type ClientNotice, type OrderFeedback,
} from '../../lib/network'
import { versionLine } from '../../lib/buildInfo'
import {
  LEGAL_PATHS, LEGAL_PUBLISHED, TERMS_VERSION, legalDocOf, legalPage, needsTermsAcceptance, signUpTermsMetadata, acceptedAtSignUp, type LegalDoc,
} from '../../lib/legal'
import { RichText } from '../../components/ui/RichText'
import { emptyOrder, isCaseOrder, orderProblems, orderImplants, orderItems, type CatalogueItem, type ClientOrderStatus, type WivoOrder, type WivoOrderV1 } from '@shared/network/order'
import { InfoButton } from '../../components/ui/InfoButton'
import { WorkTypeArt } from '../../components/ui/WorkTypeArt'
import { ToothPicker } from '../../components/teeth/ToothPicker'
import { applyPaint } from '../../components/teeth/toothDrag'
import { AbutmentPicker } from '../../components/NewJobWizard/teeth/AbutmentPicker'
import { Stars, AdjustFields } from '../../components/Feedback/FeedbackFields'
import { ProblemFields } from '../../components/Delivery/DeliveryFields'
import { problemReasonText, resolutionText } from '../../lib/delivery'
import { teethCountLabel } from '../../components/NewJobWizard/teeth/WorkTypeTabs'
import {
  teethLabel, parseTeeth, formatTeeth, initials, dayPart, chosenOptionLabels, fileBadge, stepNumber, orderTouched,
  catalogueRules, expectedImplants, withAutoImplants, implantSummary, wireOrder, catalogueEstimate, cataloguePriceText, priceAmount,
  threadItems, reviewAnswer, isImageFile, type ThreadMessage, type ThreadFile,
  UPPER_TEETH, LOWER_TEETH, type FormStep, START_PROBLEMS, caseOrder, caseEstimate, orderVersionFor, downgradeCaseOrder,
} from '../../lib/orderView'
import { EMPTY_CASE, caseProblems, teethLabel as caseTeethLabel, teethOf, restorationLabel, isRestoration, type CaseState } from '@shared/case'
import {
  orderTimeline, orderEvents, withEvents, orderTitle, orderMatches, listTabOf, againDraft, itemEstimates,
  type OrderDraft, type OrderEvent, type TimelineKey, type TimelineStep, type ListTab,
} from '../../lib/clientOrderView'
import { useInstallPrompt } from '../../lib/installPrompt'
import { NetworkCaseBuilder } from './NetworkCaseBuilder'
import { tokenColor } from '../networkTheme'
import { ClientCaseView } from './ClientCaseView'
import { conversationsOf, type Talk } from './conversations'
import { confirmDialog } from '../../lib/confirm'
// Kevin's logo (brand/network), the same file as the app's icon.
import networkLogo from '../../../mobile-static/network-icon-192.png'
import { t, dateLocale, uiLang, NETWORK_LANGUAGES, setNetworkLang, networkLanguageChosenHere, networkLanguageDecision, type UiLang } from '@/lib/i18n'
import { Floating, Layer } from '../../components/ui/Layer'

type Screen =
  | { name: 'home' }
  | { name: 'find' }
  | { name: 'pick'; draft?: OrderDraft }
  | { name: 'join'; code: string }
  | { name: 'clinic'; conn: Connection & { clinic: DirectoryClinic }; startNew?: boolean; fromPick?: boolean; orderId?: string; draft?: OrderDraft; messages?: boolean }

/** The invite code in /network/join/<code>, if this is one. */
export function inviteCodeOf(pathname: string): string | null {
  const m = /^\/network\/join\/([a-z0-9]{12,40})\/?$/.exec(pathname)
  return m ? m[1] : null
}

const big = 'h-12 w-full rounded-xl text-base font-semibold'
const errorText = (e: unknown): string => {
  const code = e instanceof NetworkError ? e.code : ''
  if (code === 'session' || code === 'signed_out') return t('network.errSession')
  if (code === 'not_taking_orders') return t('network.errNotTaking')
  if (code === 'not_allowed' || code === 'no_token') return t('network.errNotAllowed')
  if (code === 'invalid') return t('network.errInvalid')
  if (code === 'too_many') return t('network.errTooMany')
  return t('network.errFailed')
}

export function NetworkApp() {
  // /network/terms and /network/privacy: readable by anyone, signed in or not, Network set up or not.
  const legal = legalDocOf(location.pathname)
  if (legal) return <LegalPage doc={legal} />
  if (!networkConfigured || !network) {
    return <Shell><p className="py-10 text-center text-base text-page-muted">{t('network.notConfigured')}</p></Shell>
  }
  return <SignedIn />
}

/**
 * Every screen's frame: a bar with Back (or the app's name), the screen's
 * title and a line under it, the language; the bottom tabs on Home (`nav`).
 * `wide`: room for an order and its conversation side by side.
 *
 * The desktop's Contrast look (mobile/networkTheme): the page navy
 * (theme-page), the bar navy chrome, everything else in white cards; text
 * straight on the page in the page tokens.
 */
function Shell({ children, onBack, title, subtitle, right, nav, wide, fill, legal }: {
  children: React.ReactNode; onBack?: () => void; title?: string; subtitle?: string; right?: React.ReactNode; nav?: React.ReactNode; wide?: boolean
  /** The screen is its content at full height (the conversation): only the content's own box scrolls, nothing under it. */
  fill?: boolean
  /** Terms · Privacy and the build line: only on sign-in and Profile (Kevin, 2026-12-01), never floating mid-screen. */
  legal?: boolean
}) {
  return (
    <div className={`theme-page bg-bg text-ink ${fill ? 'flex h-[100dvh] flex-col' : 'min-h-[100dvh]'}`}
      style={fill ? undefined : { paddingBottom: nav ? 'calc(4.5rem + env(safe-area-inset-bottom))' : 'env(safe-area-inset-bottom)' }}>
      <header className={`${fill ? 'shrink-0' : 'sticky top-0'} z-40 flex min-h-14 items-center gap-1 border-b border-chrome-faint/20 bg-chrome px-2 py-1.5 text-chrome-text`}
        style={{ paddingTop: 'max(0.375rem, env(safe-area-inset-top))' }}>
        {onBack && (
          <button type="button" onClick={onBack} aria-label={t('mobile.back')} className="flex h-11 min-w-11 items-center justify-center gap-0.5 rounded-full text-base text-chrome-text hover:bg-chrome-faint/15">
            <ChevronLeft size={24} aria-hidden="true" />{!title && <span className="pr-2">{t('mobile.back')}</span>}</button>
        )}
        {title
          ? <span className={`min-w-0 flex-1 ${onBack ? '' : 'pl-2'}`}>
              <span className="block truncate text-base font-bold leading-tight">{title}</span>
              {subtitle && <span className="block truncate text-xs text-chrome-muted">{subtitle}</span>}
            </span>
          : !onBack && <span className="pl-2 text-base font-bold">{t('network.title')}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <LanguagePicker />
          {right}
        </span>
      </header>
      {fill
        ? <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        : <main className={`mx-auto space-y-4 p-4 ${wide ? 'max-w-2xl lg:max-w-6xl' : 'max-w-2xl'}`}>{children}</main>}
      {/* Which build this is: shown only (lib/buildInfo). */}
      {legal && (
        <footer className="space-y-1 pb-4 text-center text-[11px] text-page-muted">
          <LegalLinks />
          <p>{versionLine('Wivo Network', __APP_VERSION__)}</p>
        </footer>
      )}
      {nav}
    </div>
  )
}

// ── Signing in, the second factor, the profile ──────────────────────────────
function SignedIn() {
  const n = network!
  const [stage, setStage] = useState<'loading' | 'out' | 'mfa' | 'in'>('loading')
  useEffect(() => {
    const check = async () => {
      const { data } = await n.auth.getSession()
      if (!data.session) return setStage('out')
      const { data: aal } = await n.auth.mfa.getAuthenticatorAssuranceLevel()
      setStage(aal?.currentLevel === 'aal2' ? 'in' : 'mfa')
    }
    void check()
    const { data: sub } = n.auth.onAuthStateChange(() => { void check() })
    return () => sub.subscription.unsubscribe()
  }, [n])
  if (stage === 'loading') return <Shell><p className="py-10 text-center text-page-muted">…</p></Shell>
  if (stage === 'out') return <SignInForm />
  if (stage === 'mfa') return <SecondFactor onDone={() => setStage('in')} />
  return <Home />
}

function SignInForm() {
  const n = network!
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [agreed, setAgreed] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'up' && !agreed) return
    setBusy(true); setNote(null)
    // Sign-up keeps the accepted terms version in the user's metadata; the
    // account (made after the second factor) takes it over (lib/legal).
    const r = mode === 'in'
      ? await n.auth.signInWithPassword({ email: email.trim(), password })
      : await n.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${location.origin}/network`, data: { ...signUpTermsMetadata(), lang: uiLang } } })
    setBusy(false)
    if (r.error) setNote(mode === 'in' ? t('network.signInFailed') : t('network.signUpFailed'))
    else if (mode === 'up') setNote(t('network.checkEmail'))
  }
  return (
    <Shell legal>
      <img src={networkLogo} alt="" width={72} height={72} className="mx-auto mt-2 h-[72px] w-[72px] rounded-2xl" />
      <p className="text-base text-page-muted">{t('network.intro')}</p>
      <form onSubmit={submit} className="card space-y-4 p-5">
        <h1 className="text-xl font-bold">{mode === 'in' ? t('network.signIn') : t('network.signUp')}</h1>
        <label className="block"><span className="label">{t('network.email')}</span>
          <input className="input h-12 text-base" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="block"><span className="label">{t('network.password')}</span>
          <input className="input h-12 text-base" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={12} required value={password} onChange={e => setPassword(e.target.value)} /></label>
        {mode === 'up' && <p className="text-sm text-ink-muted">{t('network.passwordRule')}</p>}
        {mode === 'up' && <AgreeCheckbox checked={agreed} onChange={setAgreed} />}
        {note && <p className="text-base text-ink">{note}</p>}
        <button type="submit" disabled={busy || (mode === 'up' && !agreed)} className={`btn-primary justify-center ${big}`}>{mode === 'in' ? t('network.signIn') : t('network.signUp')}</button>
        <button type="button" className="btn-ghost w-full justify-center text-base" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setNote(null) }}>
          {mode === 'in' ? t('network.noAccount') : t('network.haveAccount')}
        </button>
      </form>
    </Shell>
  )
}

function SecondFactor({ onDone }: { onDone: () => void }) {
  const n = network!
  const [factor, setFactor] = useState<{ id: string; qr?: string; secret?: string } | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void (async () => {
      const { data } = await n.auth.mfa.listFactors()
      const verified = data?.totp?.find(f => f.status === 'verified')
      if (verified) return setFactor({ id: verified.id })
      const { data: made, error: e } = await n.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Wivo Network ${Date.now()}` })
      if (e || !made) return setError(t('network.errFailed'))
      setFactor({ id: made.id, qr: made.totp.qr_code, secret: made.totp.secret })
    })()
  }, [n])
  async function verify(e: React.FormEvent) {
    e.preventDefault()
    if (!factor) return
    const { error: err } = await n.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() })
    if (err) setError(t('network.codeWrong'))
    else onDone()
  }
  return (
    <Shell>
      <form onSubmit={verify} className="card space-y-4 p-5">
        <h1 className="flex items-center gap-2 text-xl font-bold">{t('network.secondFactor')}
          <InfoButton label={t('network.secondFactor')} text={t('network.secondFactorInfo')} /></h1>
        {factor?.qr && (
          <>
            <p className="text-base">{t('network.scanQr')}</p>
            <img src={factor.qr} alt={t('network.qrAlt')} className="mx-auto h-48 w-48 rounded-lg bg-white p-2" />
            <p className="break-all text-center font-mono text-sm text-ink-muted">{factor.secret}</p>
          </>
        )}
        <label className="block"><span className="label">{t('network.code')}</span>
          <input className="input h-12 text-center font-mono text-xl tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        {error && <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{error}</p>}
        <button type="submit" disabled={code.length !== 6} className={`btn-primary justify-center ${big}`}>{t('network.verify')}</button>
        <button type="button" className="btn-ghost w-full justify-center" onClick={() => void n.auth.signOut()}>{t('network.signOut')}</button>
      </form>
    </Shell>
  )
}

function ProfileForm({ account, onSaved }: { account: Account | null; onSaved: () => void }) {
  const [kind, setKind] = useState<Account['kind']>(account?.kind ?? 'person')
  const [role, setRole] = useState<Account['role']>(account?.role ?? 'technician')
  const [name, setName] = useState(account?.display_name ?? '')
  const [company, setCompany] = useState(account?.company_name ?? '')
  const [country, setCountry] = useState(account?.country ?? '')
  const [city, setCity] = useState(account?.city ?? '')
  const [error, setError] = useState<string | null>(null)
  // Network 003: e-mails from clinics about orders (subject and a link only). Shown once the Network has it.
  const hasMailChoice = account?.email_notifications !== undefined
  const [mail, setMail] = useState(account?.email_notifications ?? true)
  // Network 004: the address the clinics send invoices to (optional). Shown once the Network has it.
  const hasBilling = account?.billing_email !== undefined
  const [billing, setBilling] = useState(account?.billing_email ?? '')
  const billingOk = !billing.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(billing.trim())
  const roles: Account['role'][] = ['technician', 'doctor', 'clinic', 'lab']
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await saveAccount({ kind, role, display_name: name.trim(), company_name: company.trim() || null,
        country: /^[A-Za-z]{2}$/.test(country.trim()) ? country.trim().toUpperCase() : null, city: city.trim() || null,
        ...(hasMailChoice ? { email_notifications: mail } : {}),
        ...(hasBilling ? { billing_email: billing.trim() || null } : {}) }, !account)
      // A new account: the terms accepted at sign-up go onto it (Network 005). Without
      // 005, or without that acceptance, the acceptance screen asks instead.
      if (!account && acceptedAtSignUp(await signInMetadata().catch(() => null))) await acceptTerms(TERMS_VERSION).catch(() => undefined)
      onSaved()
    } catch { setError(t('network.errInvalid')) }
  }
  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <h1 className="flex items-center gap-2 text-xl font-bold">{t('network.profile')}
        <InfoButton label={t('network.profile')} text={t('network.profileInfo')} /></h1>
      <div className="grid grid-cols-2 gap-2">
        {(['person', 'company'] as const).map(k => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={`h-12 rounded-xl border-2 text-base ${kind === k ? 'border-accent bg-accent/10 font-semibold' : 'border-ink-faint/30'}`}>
            {k === 'person' ? t('network.kindPerson') : t('network.kindCompany')}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {roles.map(r => (
          <button key={r} type="button" onClick={() => setRole(r)} aria-pressed={role === r}
            className={`h-12 rounded-xl border-2 text-base ${role === r ? 'border-accent bg-accent/10 font-semibold' : 'border-ink-faint/30'}`}>
            {r === 'technician' ? t('network.roleTechnician') : r === 'doctor' ? t('network.roleDoctor') : r === 'clinic' ? t('network.roleClinic') : t('network.roleLab')}
          </button>
        ))}
      </div>
      <label className="block"><span className="label">{t('network.name')}</span>
        <input className="input h-12 text-base" required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="block"><span className="label">{t('network.company')}{kind === 'company' ? ' *' : ''}</span>
        <input className="input h-12 text-base" required={kind === 'company'} maxLength={160} value={company} onChange={e => setCompany(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="label">{t('network.country')}</span>
          <input className="input h-12 text-base uppercase" maxLength={2} value={country} onChange={e => setCountry(e.target.value)} /></label>
        <label className="block"><span className="label">{t('network.city')}</span>
          <input className="input h-12 text-base" maxLength={120} value={city} onChange={e => setCity(e.target.value)} /></label>
      </div>
      {hasMailChoice && (
        <label className="flex items-start gap-3 text-base">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={mail} onChange={e => setMail(e.target.checked)} />
          <span>{t('network.emailNotices')}<span className="block text-sm text-ink-muted">{t('network.emailNoticesHelp')}</span></span>
        </label>
      )}
      {hasBilling && (
        <label className="block"><span className="label">{t('network.billingEmail')}</span>
          <input type="email" className="input h-12 text-base" maxLength={254} value={billing} onChange={e => setBilling(e.target.value)} autoComplete="email" />
          <span className={`block text-sm ${billingOk ? 'text-ink-muted' : 'text-rose-600'}`}>{billingOk ? t('network.billingEmailHelp') : t('network.billingEmailBad')}</span></label>
      )}
      {error && <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{error}</p>}
      <button type="submit" disabled={!name.trim() || !billingOk} className={`btn-primary justify-center ${big}`}>{t('network.saveProfile')}</button>
      <p className="text-center text-xs text-ink-faint">{versionLine('Wivo Network', __APP_VERSION__)}</p>
    </form>
  )
}

// ── Home: the tabs Orders, Clinics, Profile and New order ───────────────────
type LiveConn = Connection & { clinic: DirectoryClinic }

/** What one clinic says right now: its state and, with a session, the account's orders there. */
interface ClinicOverview { state: Connection['state']; session?: ClinicSession; orders?: ClientOrderSummary[]; notices?: ClientNotice[] }

const OPEN: readonly ClientOrderStatus[] = ['received', 'in_progress', 'ready', 'problem']

function useClinicOverviews(conns: LiveConn[]) {
  return useQueries({
    queries: conns.slice(0, 10).map(c => ({
      queryKey: ['network', 'overview', c.clinic_id],
      staleTime: 60_000,
      retry: false,
      queryFn: async (): Promise<ClinicOverview> => {
        const r = await connect(c)
        if (!r.session) return { state: r.state }
        const api = clinicApi(c.clinic_id, c.clinic.api_url, r.session.session)
        const [orders, notices] = await Promise.all([api.orders(), api.notices()])
        return { state: r.state, session: r.session, orders, notices }
      },
    })),
  })
}

/** The phone's tabs (the board NetworkPhone): orders first, as the person opens the app for them; then clinics, the conversations, the profile. */
type HomeTab = 'orders' | 'clinics' | 'messages' | 'profile'

function Home() {
  const qc = useQueryClient()
  const account = useQuery({ queryKey: ['network', 'account'], queryFn: myAccount })
  const [screen, setScreen] = useState<Screen>(() => {
    const code = inviteCodeOf(location.pathname)
    return code ? { name: 'join', code } : { name: 'home' }
  })
  const [tab, setTab] = useState<HomeTab>('orders')
  const [editing, setEditing] = useState(false)
  const [bell, setBell] = useState(false)
  const bellRef = useRef<HTMLButtonElement>(null)
  const conns = useQuery({ queryKey: ['network', 'connections'], queryFn: myConnections, enabled: !!account.data })
  const live = (conns.data ?? []).filter((c): c is LiveConn => !!c.clinic && c.state !== 'ended')
  const overviews = useClinicOverviews(live)
  const home = () => {
    history.replaceState(null, '', '/network')
    setScreen({ name: 'home' })
    void qc.invalidateQueries({ queryKey: ['network', 'overview'] })
  }

  useAccountLanguage(account.data ?? null)

  if (account.isLoading) return <Shell><p className="py-10 text-center text-page-muted">…</p></Shell>
  if (account.data && !editing && needsTermsAcceptance(account.data)) {
    return <Shell><TermsGate onAccepted={() => void qc.invalidateQueries({ queryKey: ['network', 'account'] })} /></Shell>
  }
  if (!account.data || editing) {
    return (
      <Shell onBack={account.data ? () => setEditing(false) : undefined} title={account.data ? t('network.editProfile') : undefined}>
        <ProfileForm account={account.data ?? null} onSaved={() => { setEditing(false); void qc.invalidateQueries({ queryKey: ['network'] }) }} />
      </Shell>
    )
  }

  const a = account.data
  const overviewOf = (c: LiveConn): ClinicOverview | undefined => overviews[live.indexOf(c)]?.data
  const stateOf = (c: LiveConn): Connection['state'] => overviewOf(c)?.state ?? c.state
  const ready = live.filter(c => stateOf(c) === 'confirmed')
  /** New order: straight to the one clinic, else the clinic first (part of the first step). A draft: "Order again", or a clinic changed. */
  const newOrder = (draft?: OrderDraft) => (ready.length === 1
    ? setScreen({ name: 'clinic', conn: ready[0], startNew: true, draft })
    : setScreen({ name: 'pick', draft }))
  const changeClinic = ready.length > 1 ? (draft: OrderDraft) => setScreen({ name: 'pick', draft }) : undefined

  if (screen.name === 'find') return <FindClinic onBack={home} onAsked={() => { void conns.refetch(); home() }} />
  if (screen.name === 'join') return <JoinClinic code={screen.code} onBack={home} onAsked={() => { void conns.refetch(); home() }} />
  if (screen.name === 'clinic') {
    return <ClinicScreen key={`${screen.conn.id}:${screen.orderId ?? ''}:${screen.startNew ? 'new' : ''}`} conn={screen.conn} startNew={screen.startNew} startMessages={screen.messages}
      fromPick={screen.fromPick} startOrder={screen.orderId} draft={screen.draft} onChangeClinic={changeClinic}
      onBack={() => { void conns.refetch(); home() }} onBackToPick={() => setScreen({ name: 'pick', draft: screen.draft })} />
  }
  if (screen.name === 'pick') {
    return <PickClinic conns={ready} onBack={home} onPick={c => setScreen({ name: 'clinic', conn: c, startNew: true, fromPick: true, draft: screen.draft })} />
  }

  // The client's notices from every clinic, newest first (sql/142); the Network keeps none of them.
  const allNotices: NoticeRow[] = live
    .flatMap(c => (overviewOf(c)?.notices ?? []).map(n => ({ ...n, conn: c })))
    .sort((x, y) => y.created_at.localeCompare(x.created_at))
  const unread = allNotices.filter(n => !n.read_at).length
  const apiOf = (c: LiveConn) => {
    const session = overviewOf(c)?.session
    return session ? clinicApi(c.clinic_id, c.clinic.api_url, session.session) : null
  }
  const openNotice = (n: NoticeRow) => {
    setBell(false)
    void apiOf(n.conn)?.readNotices([n.id]).catch(() => 0).then(() => qc.invalidateQueries({ queryKey: ['network', 'overview', n.conn.clinic_id] }))
    setScreen({ name: 'clinic', conn: n.conn, orderId: n.order_id ?? undefined })
  }
  const readAll = () => {
    for (const c of live) if ((overviewOf(c)?.notices ?? []).some(n => !n.read_at)) void apiOf(c)?.readNotices().catch(() => 0)
    void qc.invalidateQueries({ queryKey: ['network', 'overview'] })
  }

  const known = live.filter(c => overviewOf(c)?.orders)
  const rows: (OrderRow & { talk: () => void })[] = known
    .flatMap(c => overviewOf(c)!.orders!.map(o => ({ o, clinic: c.clinic.name, key: `${c.clinic_id}:${o.id}`,
      open: () => setScreen({ name: 'clinic', conn: c, orderId: o.id }),
      talk: () => setScreen({ name: 'clinic', conn: c, orderId: o.id, messages: true }) })))
    .sort((x, y) => y.o.created_at.localeCompare(x.o.created_at))
  const loadingOrders = overviews.some(q => q.isLoading)
  const talk = conversationsOf(rows, allNotices)
  const unreadMessages = talk.reduce((n, r) => n + r.unread, 0)
  const canNew = ready.length > 0
  // New order on the page: a white pill, as the navy page around it (the round "+" is beside it, bottom right).
  const pill = 'flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-bg-card px-4 text-sm font-semibold text-accent disabled:opacity-60'

  const bellButton = (
    <div className="relative">
      <button ref={bellRef} type="button" onClick={() => setBell(b => !b)} aria-expanded={bell}
        aria-label={unread > 0 ? t('network.noticesUnread', { n: unread }) : t('network.notices')}
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-chrome-text hover:bg-chrome-faint/15">
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <Floating anchor={bellRef} open={bell} onClose={() => setBell(false)} placement="bottom-end" offset={4} role="dialog" label={t('network.notices')}
        data="network-notices" className="w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl bg-bg-card text-ink shadow-lg">
        <NoticeList notices={allNotices} onOpen={openNotice} onReadAll={readAll} />
      </Floating>
    </div>
  )
  const title = tab === 'orders' ? t('network.myOrders') : tab === 'clinics' ? t('network.myClinics') : tab === 'messages' ? t('network.navMessages') : t('network.navProfile')

  return (
    <Shell title={title} subtitle={t('network.title')} right={bellButton} legal={tab === 'profile'}
      nav={<BottomNav tab={tab} onTab={t2 => { setTab(t2); setBell(false) }} unreadMessages={unreadMessages} />}>
      {tab === 'orders' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-card text-page-ink">{t('network.myOrders')}</h2>
            {live.length > 0 && (
              <button type="button" onClick={() => newOrder()} disabled={!canNew} title={canNew ? undefined : t('network.newOrderNeedsClinic')} className={pill}>
                <Plus size={18} aria-hidden="true" /> {t('network.newOrder')}</button>
            )}
          </div>
          {live.length === 0 ? (
            <div className="card space-y-3 rounded-2xl p-5">
              <p className="text-base text-ink-muted">{t('network.noClinics')}</p>
              <button type="button" onClick={() => setScreen({ name: 'find' })} className={`btn-primary justify-center ${big}`}>
                <Search size={18} aria-hidden="true" /> {t('network.findClinic')}</button>
            </div>
          ) : <OrderList rows={rows} loading={loadingOrders} withClinic />}
          <NewOrderFab onNew={() => newOrder()} canNew={canNew} />
        </>
      )}

      {tab === 'messages' && <Conversations rows={talk} loading={loadingOrders} />}

      {tab === 'clinics' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 type-card text-page-ink">{t('network.myClinics')}
              <InfoButton label={t('network.myClinics')} text={t('network.myClinicsInfo')} /></h2>
            <button type="button" onClick={() => setScreen({ name: 'find' })} className={pill}>
              <Search size={16} aria-hidden="true" /> {t('network.findClinic')}</button>
          </div>
          {live.length === 0 && <p className="card p-5 text-base text-ink-muted">{t('network.noClinics')}</p>}
          {live.map(c => {
            const o = overviewOf(c)
            const open = o?.orders ? o.orders.filter(x => OPEN.includes(x.status)).length : null
            const confirmed = stateOf(c) === 'confirmed'
            return (
              <button key={c.id} type="button" onClick={() => setScreen({ name: 'clinic', conn: c })}
                className="card flex w-full items-center gap-3 rounded-2xl p-4 text-left active:bg-bg-sidebar">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-lg font-bold text-accent" aria-hidden="true">{initials(c.clinic.name).slice(0, 1)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-bold">{c.clinic.name}</span>
                  <span className="text-sm text-ink-muted">
                    {c.clinic.city ?? c.clinic.country}{open !== null ? ` · ${open === 1 ? t('network.oneOpenOrder') : t('network.nOpenOrders', { n: open })}` : ''}
                  </span>
                </span>
                {(o?.notices ?? []).some(x => !x.read_at) && (
                  <span className="rounded-full bg-rose-600 px-2 py-1 text-xs font-bold text-white">
                    {t('network.nNew', { n: (o?.notices ?? []).filter(x => !x.read_at).length })}</span>
                )}
                <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${confirmed ? 'bg-emerald-500/15 text-emerald-800' : 'bg-amber-500/15 text-amber-800'}`}>
                  {confirmed ? <Check size={14} aria-hidden="true" /> : <Clock size={14} aria-hidden="true" />}
                  {confirmed ? t('network.connected') : t('network.waiting')}
                </span>
              </button>
            )
          })}
          <NewOrderFab onNew={() => newOrder()} canNew={canNew} />
        </>
      )}

      {tab === 'profile' && (
        <div className="space-y-3">
          <div className="card flex items-center gap-3 rounded-2xl p-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-bold text-white" aria-hidden="true">{initials(a.display_name)}</span>
            <div className="min-w-0">
              <p className="text-sm text-ink-muted">{greetingText(new Date().getHours())}</p>
              <p className="truncate text-lg font-bold">{a.display_name}</p>
              <p className="truncate text-sm text-ink-muted">{[roleText(a.role), a.company_name].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <button type="button" onClick={() => setEditing(true)} className="card flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-base font-semibold">
            <User size={20} className="text-accent" aria-hidden="true" /> {t('network.editProfile')}</button>
          <InstallApp />
          <button type="button" onClick={() => void network!.auth.signOut()} className="card flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-base font-semibold text-rose-700">
            <LogOut size={20} aria-hidden="true" /> {t('network.signOut')}</button>
        </div>
      )}
    </Shell>
  )
}

/**
 * The tabs at the bottom: four of the same width (Kevin, 2026-12-01). New
 * order is not among them: it is the round "+" above them on Orders and
 * Clinics, and "+ New order" at the top of Orders.
 */
function BottomNav({ tab, onTab, unreadMessages }: { tab: HomeTab; onTab: (t: HomeTab) => void; unreadMessages: number }) {
  const item = (key: HomeTab, Icon: typeof ClipboardList, label: string, badge = 0) => (
    <button type="button" onClick={() => onTab(key)} aria-current={tab === key ? 'page' : undefined}
      aria-label={badge > 0 ? t('network.navMessagesUnread', { n: badge }) : undefined}
      className={`flex min-h-14 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 text-xs ${tab === key ? 'font-bold text-accent' : 'text-ink-muted'}`}>
      <span className="relative">
        <Icon size={22} aria-hidden="true" />
        {badge > 0 && <span aria-hidden="true" className="absolute -right-3 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">{badge > 99 ? '99+' : badge}</span>}
      </span>
      <span className="max-w-full break-words text-center leading-tight">{label}</span>
    </button>
  )
  return (
    <nav aria-label={t('network.navLabel')} className="fixed inset-x-0 bottom-0 z-topbar border-t border-ink-faint/20 bg-bg-card"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto flex max-w-2xl items-stretch px-1">
        {item('orders', ClipboardList, t('network.navOrders'))}
        {item('clinics', Building2, t('network.navClinics'))}
        {item('messages', MessageCircle, t('network.navMessages'), unreadMessages)}
        {item('profile', User, t('network.navProfile'))}
      </div>
    </nav>
  )
}

/**
 * New order as a round "+" bottom right, above the tabs (Orders and Clinics).
 * White with a navy ring: it floats over the navy page and the white cards alike.
 * Room is left under the list so it never covers the last order.
 */
function NewOrderFab({ onNew, canNew }: { onNew: () => void; canNew: boolean }) {
  return (
    <>
      <div aria-hidden="true" className="h-14" />
      <div className="pointer-events-none fixed inset-x-0 z-topbar" style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}>
        <div className="mx-auto flex max-w-2xl justify-end px-4">
          <button type="button" onClick={onNew} disabled={!canNew} aria-label={t('network.newOrder')} title={canNew ? t('network.newOrder') : t('network.newOrderNeedsClinic')}
            data-new-order-fab
            className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-bg-card text-accent shadow-xl ring-2 ring-accent disabled:opacity-60">
            <Plus size={28} aria-hidden="true" /></button>
        </div>
      </div>
    </>
  )
}

/** One order's conversation in the Messages tab: when it was last written to, and what is new. */
type TalkRow = Talk<OrderRow>

function Conversations({ rows, loading }: { rows: TalkRow[]; loading: boolean }) {
  if (loading && rows.length === 0) return <p className="py-6 text-center text-page-muted">…</p>
  if (rows.length === 0) return <p className="card p-5 text-base text-ink-muted">{t('network.noConversations')}</p>
  return (
    <div className="space-y-3">
      {rows.map(r => (
        <button key={r.key} type="button" onClick={r.open} className="card flex w-full items-center gap-3 rounded-2xl p-3 text-left active:bg-bg-sidebar">
          <TypeArt name={r.o.work_type} size={44} />
          <span className="min-w-0 flex-1 space-y-0.5">
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0 truncate text-base font-bold">{r.o.work_type}</span>
              <span className="shrink-0 text-xs text-ink-muted">{format(new Date(r.at), 'd MMM HH:mm', { locale: dateLocale })}</span>
            </span>
            <span className="block truncate text-sm text-ink-muted">{[r.o.patient_ref, r.clinic].filter(Boolean).join(' · ')}</span>
            {r.unread > 0
              ? <span className="inline-block rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">{t('network.nNew', { n: r.unread })}</span>
              : <span className="block text-sm text-ink-muted">{r.o.messages === 1 ? t('network.oneMessage') : t('network.nMessages', { n: r.o.messages })}</span>}
          </span>
        </button>
      ))}
    </div>
  )
}

/** One order in a list: the summary, its clinic's name, and how to open it. */
interface OrderRow { o: ClientOrderSummary; clinic: string; key: string; open: () => void }

/**
 * My orders (the board NetworkPhone, screen 1): a search over the reference,
 * the work and the clinic; Open and Done; each order with its state and one
 * line of what it waits for, where Wivo knows it.
 */
function OrderList({ rows, loading, withClinic }: { rows: OrderRow[]; loading?: boolean; withClinic?: boolean }) {
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<ListTab>('open')
  const found = rows.filter(r => orderMatches(r.o, withClinic ? r.clinic : '', q))
  const count = (k: ListTab) => found.filter(r => listTabOf(r.o.status) === k).length
  const shown = found.filter(r => listTabOf(r.o.status) === tab)
  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">{t('network.searchOrders')}</span>
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input className="input h-12 pl-10 text-base" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('network.searchOrders')} />
      </label>
      <div className="flex gap-2" role="tablist" aria-label={t('network.myOrders')}>
        {(['open', 'done'] as const).map(k => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-11 rounded-full px-4 text-sm ${tab === k ? 'bg-bg-card font-bold text-accent' : 'border border-page-muted/50 text-page-ink'}`}>
            {k === 'open' ? t('network.tabOpen') : t('network.tabDone')} · {count(k)}
          </button>
        ))}
      </div>
      {loading && rows.length === 0 && <p className="py-6 text-center text-ink-muted">…</p>}
      {!loading && rows.length === 0 && <p className="card p-5 text-base text-ink-muted">{t('network.noOrders')}</p>}
      {rows.length > 0 && shown.length === 0 && <p className="card p-4 text-base text-ink-muted">{q.trim() ? t('network.noneMatch') : t('network.tabEmpty')}</p>}
      {shown.map(({ o, clinic, key, open }) => {
        const hint = orderHint(o)
        return (
          <button key={key} type="button" onClick={open} className="card flex w-full items-center gap-3 rounded-2xl p-3 text-left active:bg-bg-sidebar">
            <TypeArt name={o.work_type} size={44} />
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 truncate text-base font-bold">{o.work_type}</span>
                <StatusBadge status={o.status} />
              </span>
              <span className="block truncate text-sm text-ink-muted">
                {[o.patient_ref, withClinic ? clinic : null, format(new Date(o.created_at), 'd MMM', { locale: dateLocale })].filter(Boolean).join(' · ')}</span>
              {hint && <span className="block text-sm font-semibold text-accent-dark">{hint}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** What an order in the list waits for, in a line: a price to approve, the due date, messages. Only what Wivo has. */
function orderHint(o: ClientOrderSummary): string | null {
  if (o.price_state === 'quoted' && o.price != null) return t('network.hintQuoted', { price: `${money(o.price)} €` })
  if (o.status === 'arrived') return t('network.hintTellFit')
  if (OPEN.includes(o.status) && o.due) return t('network.dueShort', { date: format(new Date(o.due), 'd MMM', { locale: dateLocale }) })
  if (o.messages > 0) return o.messages === 1 ? t('network.oneMessage') : t('network.nMessages', { n: o.messages })
  return null
}

/**
 * "Install the app" (a PWA, the board NetworkPhone): the browser's own prompt
 * where it offers one (Android, Chrome, Edge); on an iPhone or iPad, how to
 * add it from Share. Nothing once it runs installed.
 */
function InstallApp() {
  const install = useInstallPrompt()
  if (install.installed) return null
  if (!install.canPrompt && !install.ios) return null
  return (
    <div className="card space-y-2 rounded-2xl p-4">
      <p className="flex items-center gap-2 text-base font-semibold"><Smartphone size={20} className="text-accent" aria-hidden="true" /> {t('network.installTitle')}</p>
      <p className="text-sm text-ink-muted">{install.ios ? t('network.installIos') : t('network.installHelp')}</p>
      {install.canPrompt && (
        <button type="button" onClick={() => void install.prompt()} className={`btn-primary justify-center ${big}`}>
          <Download size={18} aria-hidden="true" /> {t('network.install')}</button>
      )}
    </div>
  )
}

type NoticeRow = ClientNotice & { conn: LiveConn }

/** What a notice says: what happened, on which order, at which clinic. Never a message's text. */
export function noticeText(n: Pick<ClientNotice, 'kind' | 'ref' | 'reason'>, clinic: string): string {
  const ref = n.ref ?? ''
  switch (n.kind) {
    case 'message': return t('network.noticeMessage', { ref, clinic })
    case 'accepted': return t('network.noticeAccepted', { ref, clinic })
    case 'rejected': return n.reason ? t('network.noticeRejectedWhy', { ref, clinic, reason: n.reason }) : t('network.noticeRejected', { ref, clinic })
    case 'ready': return t('network.noticeReady', { ref, clinic })
    case 'sent': return t('network.noticeSent', { ref, clinic })
    case 'connected': return t('network.noticeConnected', { clinic })
    case 'declined': return t('network.noticeDeclined', { clinic })
    // sql/145
    case 'received_reminder': return t('network.noticeDidItArrive', { ref, clinic })
    case 'problem_resolved': return t('network.noticeProblemResolved', { ref, clinic })
    // sql/146: the clinic deleted the job (with its reason), or restored it.
    case 'cancelled': return n.reason ? t('network.noticeCancelledWhy', { ref, clinic, reason: n.reason }) : t('network.noticeCancelled', { ref, clinic })
    case 'reinstated': return t('network.noticeReinstated', { ref, clinic })
    // sql/153: the clinic's price, to approve or decline.
    case 'quoted': return t('network.noticeQuoted', { ref, clinic, price: n.reason ?? '' })
  }
}

function NoticeList({ notices, onOpen, onReadAll }: { notices: NoticeRow[]; onOpen: (n: NoticeRow) => void; onReadAll: () => void }) {
  return (
    <div>
      <div className="flex items-center px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('network.notices')}</span>
        {notices.some(n => !n.read_at) && (
          <button type="button" onClick={onReadAll} className="ml-auto text-xs font-semibold text-accent">{t('network.markAllRead')}</button>
        )}
      </div>
      {notices.length === 0
        ? <p className="px-4 pb-4 text-sm text-ink-muted">{t('network.noNotices')}</p>
        : (
          <ul className="max-h-96 overflow-y-auto">
            {notices.map(n => (
              <li key={`${n.conn.clinic_id}:${n.id}`}>
                <button type="button" onClick={() => onOpen(n)}
                  className={`w-full px-4 py-3 text-left text-sm hover:bg-bg-sidebar ${n.read_at ? 'text-ink-muted' : 'font-semibold text-ink'}`}>
                  {noticeText(n, n.conn.clinic.name)}
                  <span className="block text-xs font-normal text-ink-muted">{format(new Date(n.created_at), 'd MMM HH:mm', { locale: dateLocale })}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}

const greetingText = (hour: number): string => {
  const p = dayPart(hour)
  return p === 'morning' ? t('network.goodMorning') : p === 'afternoon' ? t('network.goodAfternoon') : t('network.goodEvening')
}
const roleText = (r: Account['role']): string =>
  r === 'technician' ? t('network.roleTechnician') : r === 'doctor' ? t('network.roleDoctor') : r === 'clinic' ? t('network.roleClinic') : t('network.roleLab')

/** Where a new order is: only the steps the person sees are counted (lib/orderView stepNumber). */
function Steps({ number, total, label }: { number: number; total: number; label: string }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < number ? 'bg-page-ink' : 'bg-page-muted/30'}`} />)}
      </div>
      <p className="text-sm font-semibold uppercase text-page-muted">{t('network.stepOf', { n: number, total })} · {label}</p>
    </div>
  )
}

function PickClinic({ conns, onBack, onPick }: { conns: LiveConn[]; onBack: () => void; onPick: (c: LiveConn) => void }) {
  return (
    <Shell onBack={onBack} title={t('network.newOrder')}>
      <Steps {...stepNumber('start')} label={t('network.stepStart')} />
      {conns.map(c => (
        <button key={c.id} type="button" onClick={() => onPick(c)} className="card flex w-full items-center gap-3 rounded-2xl p-4 text-left active:bg-bg-sidebar">
          <Building2 size={22} className="text-accent" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold">{c.clinic.name}</span>
            <span className="text-sm text-ink-muted">{c.clinic.city ? `${c.clinic.city}, ` : ''}{c.clinic.country}</span>
          </span>
        </button>
      ))}
    </Shell>
  )
}

function ClinicCard({ clinic, onAsk }: { clinic: DirectoryClinic; onAsk: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="card space-y-3 p-4">
      <p className="text-lg font-semibold">{clinic.name}</p>
      <p className="text-sm text-ink-muted">{clinic.city ? `${clinic.city}, ` : ''}{clinic.country}</p>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <button type="button" disabled={busy} className={`btn-primary justify-center ${big}`}
        onClick={async () => { setBusy(true); setError(null); try { await onAsk() } catch (e) { setError(errorText(e)) } finally { setBusy(false) } }}>
        {t('network.askToConnect')}
      </button>
    </div>
  )
}

function FindClinic({ onBack, onAsked }: { onBack: () => void; onAsked: () => void }) {
  const [q, setQ] = useState('')
  const found = useQuery({ queryKey: ['network', 'directory', q], queryFn: () => directory(q) })
  return (
    <Shell onBack={onBack} title={t('network.findClinic')}>
      <input className="input h-12 text-base" type="search" autoFocus placeholder={t('network.searchClinic')} value={q} onChange={e => setQ(e.target.value)} />
      <p className="text-sm text-page-muted">{t('network.inviteHint')}</p>
      {(found.data ?? []).map(c => <ClinicCard key={c.id} clinic={c} onAsk={async () => { await requestConnection(c.id); onAsked() }} />)}
      {found.isFetched && (found.data ?? []).length === 0 && <p className="text-base text-page-muted">{t('network.noneFound')}</p>}
    </Shell>
  )
}

function JoinClinic({ code, onBack, onAsked }: { code: string; onBack: () => void; onAsked: () => void }) {
  const clinic = useQuery({ queryKey: ['network', 'invite', code], queryFn: () => clinicByInvite(code) })
  return (
    <Shell onBack={onBack} title={t('network.invite')}>
      {clinic.data ? <ClinicCard clinic={clinic.data} onAsk={async () => { await requestConnection(clinic.data!.id); onAsked() }} />
        : clinic.isFetched && <p className="text-base text-page-muted">{t('network.inviteUnknown')}</p>}
    </Shell>
  )
}

// ── A clinic: its page, New order, an order ─────────────────────────────────
/**
 * The clinic's page: New order and My orders, nothing final beside them.
 * Ending the connection is in the "⋯" menu, in red, and asks first.
 * `fromPick`: New order was started from the clinic picker, so leaving the
 * form goes back there (the picker is its first step). `startNew` from Home:
 * leaving it goes back Home. `draft`: what the new order starts with ("Order
 * again", or the clinic changed on the way).
 */
function ClinicScreen({ conn, startNew, startMessages, fromPick, startOrder, draft: startDraft, onChangeClinic, onBack, onBackToPick }: {
  conn: LiveConn; startNew?: boolean; startMessages?: boolean; fromPick?: boolean; startOrder?: string; draft?: OrderDraft
  onChangeClinic?: (draft: OrderDraft) => void; onBack: () => void; onBackToPick?: () => void
}) {
  const [state, setState] = useState<{ state: Connection['state']; session?: ClinicSession } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'home' | 'new'>(startNew ? 'new' : 'home')
  const [draft, setDraft] = useState<OrderDraft | undefined>(startDraft)
  // Where "Order again" was started: leaving the new order goes back to that order.
  const [againFrom, setAgainFrom] = useState<string | null>(null)
  const [openOrder, setOpenOrder] = useState<string | null>(startOrder ?? null)
  // From the Messages tab: the conversation first, and Back goes back there.
  const [view, setView] = useState<'order' | 'messages'>(startMessages ? 'messages' : 'order')
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLButtonElement>(null)
  const wide = useWide()
  const tryConnect = async () => { setError(null); try { setState(await connect(conn)) } catch (e) { setError(errorText(e)) } }
  useEffect(() => { void tryConnect() }, [conn.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const api = useMemo(() => state?.session ? clinicApi(conn.clinic_id, conn.clinic.api_url, state.session.session) : null, [state, conn])
  const detail = useQuery({ queryKey: ['network', 'order', openOrder], queryFn: () => api!.order(openOrder!), enabled: !!api && !!openOrder, refetchInterval: 30_000 })
  const orders = useQuery<ClientOrderSummary[]>({ queryKey: ['network', 'orders', conn.clinic_id], queryFn: () => api!.orders(), enabled: !!api && !openOrder && mode === 'home', refetchInterval: 60_000 })
  // Opening an order marks what it was told about it read (sql/142).
  const qcClinic = useQueryClient()
  useEffect(() => {
    if (!api || !openOrder) return
    void (async () => {
      const notices = await api.notices()
      const ids = notices.filter(n => n.order_id === openOrder && !n.read_at).map(n => n.id)
      if (ids.length) {
        await api.readNotices(ids).catch(() => 0)
        void qcClinic.invalidateQueries({ queryKey: ['network', 'overview', conn.clinic_id] })
      }
    })()
  }, [api, openOrder]) // eslint-disable-line react-hooks/exhaustive-deps

  async function endIt() {
    setMenu(false)
    const yes = await confirmDialog({
      title: t('network.endTitle', { clinic: conn.clinic.name }),
      message: t('network.endExplain'),
      confirmLabel: t('network.endConfirm'),
      danger: true,
    })
    if (!yes) return
    if (api) await api.end().catch(() => {})
    await endConnection(conn.id)
    onBack()
  }

  if (mode === 'new' && api && state?.session) {
    return (
      <NewOrder api={api} clinicId={conn.clinic_id} clinicName={conn.clinic.name} draft={draft} onChangeClinic={onChangeClinic}
        onLeave={() => {
          setDraft(undefined)
          if (againFrom) { setOpenOrder(againFrom); setAgainFrom(null); setMode('home') }
          else if (fromPick && onBackToPick) onBackToPick()
          else if (startNew) onBack()
          else setMode('home')
        }}
        onSent={id => { setDraft(undefined); setAgainFrom(null); setMode('home'); setView('order'); setOpenOrder(id) }} />
    )
  }

  const menuButton = state?.state !== 'ended' && (
    <div className="relative">
      <button ref={menuRef} type="button" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label={t('network.clinicMenu')}
        className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-bg-sidebar"><MoreHorizontal size={20} aria-hidden="true" /></button>
      <Floating anchor={menuRef} open={menu} onClose={() => setMenu(false)} placement="bottom-end" offset={4} data="clinic-menu"
        className="w-60 overflow-hidden rounded-xl bg-bg-card shadow-lg">
          <button type="button" className="block w-full px-4 py-3 text-left text-base text-rose-600 hover:bg-bg-sidebar" onClick={() => void endIt()}>
            {t('network.endConnection')}</button>
      </Floating>
    </div>
  )

  const p = detail.data?.payload
  const messagesView = !!openOrder && view === 'messages' && !wide
  const title = !openOrder ? conn.clinic.name : messagesView ? conn.clinic.name : p ? orderTitleOf(p) : ''
  const subtitle = !openOrder ? undefined : p ? (messagesView ? t('network.orderRef', { ref: p.patient_ref }) : `${p.patient_ref} · ${conn.clinic.name}`) : undefined
  const back = openOrder
    ? (messagesView ? (startMessages ? onBack : () => setView('order')) : () => (startOrder ? onBack() : setOpenOrder(null)))
    : onBack

  return (
    <Shell onBack={back} title={title} subtitle={subtitle} wide={!!openOrder && !messagesView} fill={messagesView}
      right={openOrder ? (detail.data && !messagesView ? <StatusBadge status={detail.data.status} /> : undefined) : menuButton}>
      {error && <div className="card space-y-3 p-5"><p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{error}</p>
        <button type="button" className={`btn-primary justify-center ${big}`} onClick={() => void tryConnect()}>{t('network.tryAgain')}</button></div>}
      {state?.state === 'requested' && (
        <div className="card space-y-3 p-5">
          <p className="flex items-center gap-2 text-lg font-semibold"><Clock size={20} className="text-amber-600" /> {t('network.waitingTitle')}</p>
          <p className="text-base text-ink-muted">{t('network.waitingText', { clinic: conn.clinic.name })}</p>
          <button type="button" className={`btn-primary justify-center ${big}`} onClick={() => void tryConnect()}>{t('network.checkAgain')}</button>
        </div>
      )}
      {state?.state === 'ended' && (
        <div className="card space-y-3 p-5">
          <p className="text-base">{t('network.endedText')}</p>
          <button type="button" className={`btn-primary justify-center ${big}`} onClick={async () => { await requestConnection(conn.clinic_id); await tryConnect() }}>{t('network.askAgain')}</button>
        </div>
      )}
      {api && state?.session && !openOrder && (
        <>
          <button type="button" onClick={() => setMode('new')} className="btn-primary h-14 w-full justify-center rounded-2xl text-lg font-bold">
            <Plus size={20} aria-hidden="true" /> {t('network.newOrder')}
          </button>
          {orders.error
            ? <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{errorText(orders.error)}</p>
            : <OrderList loading={orders.isLoading}
                rows={(orders.data ?? []).map(o => ({ o, clinic: conn.clinic.name, key: o.id, open: () => { setView('order'); setOpenOrder(o.id) } }))} />}
        </>
      )}
      {api && openOrder && (messagesView
        ? detail.data && <OrderMessages api={api} clinicId={conn.clinic_id} clinicName={conn.clinic.name} orderId={openOrder} detail={detail} />
        : <OrderScreen api={api} clinicId={conn.clinic_id} clinicName={conn.clinic.name} orderId={openOrder} detail={detail} wide={wide}
            onMessages={() => { setView('messages'); window.scrollTo(0, 0) }}
            onAgain={d => { setDraft(d); setAgainFrom(openOrder); setOpenOrder(null); setMode('new'); window.scrollTo(0, 0) }} />)}
    </Shell>
  )
}

type Api = ReturnType<typeof clinicApi>

const STATUS_STYLE: Record<ClientOrderStatus, string> = {
  received: 'bg-sky-500/15 text-sky-800', in_progress: 'bg-blue-500/15 text-blue-800', ready: 'bg-emerald-500/15 text-emerald-800',
  sent: 'bg-emerald-700 text-white', arrived: 'bg-emerald-800 text-white', problem: 'bg-rose-600 text-white', rejected: 'bg-rose-500/15 text-rose-800',
  cancelled: 'bg-ink-faint/25 text-ink',
}
/** 'received' is the clinic having the order (New); 'arrived' is the client having the work (Received, sql/145). */
const statusLabel = (s: ClientOrderStatus): string =>
  s === 'received' ? t('network.statusReceived') : s === 'in_progress' ? t('network.statusInProgress')
    : s === 'ready' ? t('network.statusReady') : s === 'sent' ? t('network.statusSent')
    : s === 'arrived' ? t('network.statusArrived') : s === 'problem' ? t('network.statusProblem')
    : s === 'cancelled' ? t('network.statusCancelled') : t('network.statusRejected')

function StatusBadge({ status }: { status: ClientOrderStatus }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[status]}`}>{statusLabel(status)}</span>
}

/** A work type's picture in the clinic's catalogue: by its name, as the desktop's new-job form finds it. */
function TypeArt({ name, size }: { name: string; size: number }) {
  return <WorkTypeArt size={size} iconSize={Math.round(size * 0.6)} type={{ nimi: name, match: [] }} />
}

/** An order's title from its items ("Veneer ×3 · Crown 21"): each by its kind where it has one, else its work. */
const orderTitleOf = (p: WivoOrder): string =>
  orderTitle(orderItems(p), it => (it.restoration && isRestoration(it.restoration) ? restorationLabel(it.restoration) : it.work_type))

/** A screen wide enough for the order and its conversation side by side (the board NetworkClient). */
function useWide(): boolean {
  const query = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches)
  useEffect(() => {
    const m = window.matchMedia?.(query)
    if (!m) return
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

/** Which of an order's fields the first form step is about: a problem in these keeps Next off. */
const WORK_PROBLEMS = new Set(['work_type', 'teeth', 'options', 'not_in_catalogue', 'option_not_offered', 'one_option_only'])

/**
 * New order, in three steps (the board NetworkPhone, screen 3): the clinic and
 * the patient's reference → the teeth and the work → the scans and Send. Back
 * on the first leaves the form: straight away when nothing is filled in, else
 * only after "Discard this order?". `draft` fills it in ("Order again": the
 * case of an earlier order, for a new patient reference; or the same order,
 * its clinic changed on the way).
 */
function NewOrder({ api, clinicId, clinicName, draft, onChangeClinic, onLeave, onSent }: {
  api: Api; clinicId: string; clinicName: string; draft?: OrderDraft
  onChangeClinic?: (draft: OrderDraft) => void; onLeave: () => void; onSent: (id: string) => void
}) {
  const catalog = useQuery<CatalogueItem[]>({ queryKey: ['network', 'catalog', clinicId], queryFn: api.catalog })
  const [step, setStep] = useState<FormStep>('start')
  const [order, setOrder] = useState<WivoOrderV1>(() => (draft ? { ...draft.order } : emptyOrder()))
  const [files, setFiles] = useState<File[]>(() => draft?.files ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refError, setRefError] = useState<string | null>(null)
  // Where the implants are and what sits on them (Wivo order v2, sql/141), as on the new-job form.
  const [implants, setImplants] = useState<number[]>(() => draft?.implants ?? [])
  const [abutmentAll, setAbutmentAll] = useState(() => draft?.abutmentAll ?? '')
  const [abutmentTeeth, setAbutmentTeeth] = useState<Record<string, string>>(() => draft?.abutmentTeeth ?? {})
  // sql/153: "Other / custom request": the client's own title and description, quoted by the clinic.
  const [custom, setCustom] = useState(() => draft?.custom ?? false)
  // sql/158: a clinic that takes order v3 gets the whole case, on the same chart as its own new-job form.
  const [kase, setKase] = useState<CaseState>(() => draft?.kase ?? EMPTY_CASE)
  // The clinic refused a v3 order (its database is updated, its network-client function not yet):
  // from then on one item per order, sent as version 2.
  const [refusedV3, setRefusedV3] = useState(false)
  // A clinic whose catalogue says version 4 (sql/191) but that refused a bar anyway (its function not yet
  // deployed again): no shared bar from then on; the framework is chosen on each item.
  const [refusedV4, setRefusedV4] = useState(false)
  // The clinic's next reference (sql/140), filled in once; the client may write its own instead.
  const nextRef = useQuery<string>({ queryKey: ['network', 'next_ref', clinicId], queryFn: api.nextRef, staleTime: 0, retry: false })
  const autoRef = nextRef.data ?? null
  useEffect(() => {
    if (autoRef) setOrder(o => (o.patient_ref === '' ? { ...o, patient_ref: autoRef } : o))
  }, [autoRef])
  const item = custom ? undefined : (catalog.data ?? []).find(c => c.name === order.work_type)
  const today = new Date().toISOString().slice(0, 10)
  // What this clinic takes (orderVersionFor): only a clinic at version 3 gets the case; one still at
  // version 2 (or 1) gets the form it has always had, and its orders stay version 2 (or 1).
  const clinicVersion = orderVersionFor(catalog.data ?? [])
  const caseMode = !custom && clinicVersion >= 3
  // A shared bar (order v4, docs/PLAN-FRAMEWORK.md §11): only to a clinic whose catalogue says 4. A case with a
  // bar is sent as version 4, any other as version 3 (caseOrder).
  const barsOk = clinicVersion >= 4 && !refusedV4
  const order3 = caseOrder(kase, { shade: order.shade, due: order.due, patient_ref: order.patient_ref, notes: order.notes })
  const barNotTaken = order3.version === 4 && !barsOk
  const problems = caseMode
    ? orderProblems(order3, catalog.data, today)
    : orderProblems(custom ? { ...order, version: 2, implants: '', abutment: null, custom: true } : order, catalog.data, today)
  const startOk = !problems.some(p => START_PROBLEMS.has(p))
  const needsTeeth = custom || (!!item && item.teeth !== 'none')
  const caseTypesMissing = kase.items.some(i => !i.too?.trim())
  const workOk = caseMode
    ? order3.items.length > 0 && !caseTypesMissing && caseProblems(kase).length === 0 && (!refusedV3 || order3.items.length === 1) && !barNotTaken
      && !problems.some(p => WORK_PROBLEMS.has(p) || p === 'items' || p === 'pontics' || p === 'restoration' || p === 'implants' || p === 'abutment' || p === 'framework')
    : custom
    ? order.work_type.trim().length > 0 && order.work_type.trim().length <= 80 && !problems.includes('teeth')
    : !!item && !problems.some(p => WORK_PROBLEMS.has(p)) && (!needsTeeth || order.teeth !== '')
  // What it comes to at the prices shown (sql/153), or that the clinic will send a price to approve.
  // Prices are shown where the catalogue has them: the clinic decides there, on every call, whether this
  // client sees prices. The session's own copy of its rights can be hours old (the "Prices" fix, 2026-11-28).
  const estimate = caseMode ? caseEstimate(catalog.data ?? [], order3) : !custom ? catalogueEstimate(item, order.teeth, order.options) : null
  const quoted = custom || (caseMode
    ? order3.items.some(i => (catalog.data ?? []).find(c => c.name === i.work_type)?.price_form === 'request')
    : item?.price_form === 'request')
  const detailsOk = problems.length === 0
  const set = (patch: Partial<WivoOrderV1>) => setOrder(o => ({ ...o, ...patch }))
  const { number, total } = stepNumber(step)
  const options = chosenOptionLabels(order.options, (key, id) => item?.groups.find(g => g.key === key)?.options.find(o => o.id === id)?.name)
  // The clinic takes order v2 (sql/141): implants can be marked. Before it, the form is as it was.
  const v2 = clinicVersion >= 2
  const rules = item ? catalogueRules(item) : null
  const summary = implantSummary(parseTeeth(order.teeth), implants, !!rules?.isBridge, !!rules?.implantBased)

  /** The order as it stands, for another clinic: the reference this clinic gave is left for the next one. */
  const draftNow = (): OrderDraft => ({
    order: { ...order, patient_ref: order.patient_ref === autoRef ? '' : order.patient_ref },
    implants, abutmentAll, abutmentTeeth, custom, kase, files, again: draft?.again,
  })
  const changeClinic = onChangeClinic ? () => onChangeClinic(draftNow()) : undefined

  async function back() {
    if (step === 'send') return setStep('work')
    if (step === 'work') return setStep('start')
    // The reference the clinic filled in is not something the person wrote; a draft's case is.
    if (orderTouched({ ...order, patient_ref: order.patient_ref === autoRef ? '' : order.patient_ref }, files.length) || kase.items.length > 0) {
      const discard = await confirmDialog({
        title: t('network.discardTitle'), message: t('network.discardText'),
        confirmLabel: t('network.discard'), cancelLabel: t('network.keepEditing'), danger: true,
      })
      if (!discard) return
    }
    onLeave()
  }

  /**
   * A case order: version 3. If the clinic refuses it as not an order it knows
   * (its function is older than its database), the same order as version 2
   * when it is one item; a case of several items is said, and goes back to
   * the chart to be sent one work at a time.
   */
  async function sendCase(): Promise<string> {
    const asV2 = downgradeCaseOrder(order3, 2, { material: t('caseEditor.material') })
    if (refusedV3) {
      if (!asV2) throw new CaseTooBig()
      return api.newOrder(asV2)
    }
    try {
      return await api.newOrder(order3)
    } catch (e) {
      if (!(e instanceof NetworkError) || e.code !== 'invalid') throw e
      // A bar refused (version 4): said, and back to the chart; the framework is chosen on each item there.
      if (order3.version === 4) { setRefusedV4(true); throw new BarNotTaken() }
      setRefusedV3(true)
      if (!asV2) throw new CaseTooBig()
      return api.newOrder(asV2)
    }
  }

  async function send() {
    setBusy(true); setError(null)
    try {
      const id = caseMode ? await sendCase() : await api.newOrder(wireOrder(order, { implants, abutmentAll, abutmentTeeth, custom }, v2))
      for (const f of files) await api.upload(id, f)
      onSent(id)
    } catch (e) {
      if (e instanceof CaseTooBig) { setError(t('networkCase.oneItemOnly')); setStep('work'); return }
      if (e instanceof BarNotTaken) { setError(t('networkCase.noBarYet')); setStep('work'); return }
      // A reference the clinic already has: back to the field, said there.
      if (e instanceof NetworkError && e.code === 'duplicate_reference') { setRefError(t('network.errDuplicateRef')); setStep('start') }
      else setError(errorText(e))
    } finally { setBusy(false) }
  }

  const label = step === 'start' ? t('network.stepStart') : step === 'work' ? t('network.stepWork') : t('network.stepSend')
  // Back / Next pinned to the bottom of the screen (Kevin, 2026-12-01), however short the step; room left under the step for it.
  const footer = (next: React.ReactNode) => (
    <>
      <div aria-hidden="true" className="h-20" />
      <div data-order-bar className="fixed inset-x-0 bottom-0 z-topbar border-t border-ink-faint/15 bg-bg-card" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
          <button type="button" onClick={() => void back()} className="min-h-12 flex-1 rounded-2xl border border-ink-faint/40 bg-bg-card text-base font-semibold">{t('network.backStep')}</button>
          {next}
        </div>
      </div>
    </>
  )
  const estimateLine = quoted
    ? <p className="rounded-xl bg-accent/10 p-3 text-sm text-ink">{t('network.priceToApprove')}</p>
    : estimate && (
      <p className="flex items-center justify-between rounded-xl bg-accent/10 px-3 py-2.5 text-base">
        <span className="text-ink-soft">{t('network.estimateShort')}</span>
        <b>{estimate.from ? t('network.priceFrom', { price: `${money(estimate.amount)} €` }) : `${money(estimate.amount)} €`}</b>
      </p>
    )

  return (
    <Shell onBack={() => void back()} title={draft?.again ? t('network.orderAgain') : t('network.newOrder')}>
      <Steps number={number} total={total} label={label} />

      {step === 'start' && (
        <>
          <ClinicLine clinicName={clinicName} onChange={changeClinic} />
          {draft?.again && (
            <p className="rounded-xl bg-accent/10 p-3 text-sm text-ink" role="status">{t('network.againHelp')}</p>
          )}
          <div className="card grid grid-cols-1 gap-3 rounded-2xl p-3">
            <label className="block"><span className="label flex items-center gap-1">{t('network.patientRef')} <InfoButton label={t('network.patientRef')} text={t('network.patientRefInfo')} /></span>
              <input className="input h-12 text-base" maxLength={40} value={order.patient_ref} aria-invalid={!!refError}
                onChange={e => { setRefError(null); set({ patient_ref: e.target.value }) }} />
              {refError
                ? <span className="mt-1 block text-sm text-rose-600" role="alert">{refError}</span>
                : autoRef && order.patient_ref === autoRef && <span className="mt-1 block text-sm text-ink-muted">{t('network.refFromClinic')}</span>}
              {autoRef && order.patient_ref !== autoRef && (
                <button type="button" className="mt-1 min-h-11 text-sm font-semibold text-accent" onClick={() => { setRefError(null); set({ patient_ref: autoRef }) }}>
                  {t('network.useClinicRef', { ref: autoRef })}</button>
              )}</label>
            <label className="block"><span className="label">{t('network.due')}</span>
              <input className="input h-12 text-base" type="date" min={today} value={order.due ?? ''} onChange={e => set({ due: e.target.value || null })} /></label>
          </div>
          {!startOk && order.patient_ref.trim() === '' && <p className="text-sm text-page-muted">{t('network.fillIn')}</p>}
          {footer(<button type="button" disabled={!startOk} onClick={() => setStep('work')} className="btn-primary min-h-12 flex-[2] justify-center rounded-2xl text-base font-bold">{t('network.nextWork')}</button>)}
        </>
      )}

      {step === 'work' && <ClinicLine clinicName={clinicName} onChange={changeClinic} />}

      {step === 'work' && caseMode && (
        <>
          <NetworkCaseBuilder catalog={catalog.data ?? []} kase={kase} onChange={setKase} bars={barsOk} />
          {caseTypesMissing && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800" role="status">{t('networkCase.typeMissing')}</p>}
          {refusedV3 && kase.items.length > 1 && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800" role="status">{t('networkCase.oneItemOnly')}</p>}
          {error && <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{error}</p>}
          {/* sql/153: anything the catalogue does not have stays a custom request (order v2). */}
          <button type="button" onClick={() => { setCustom(true); set({ work_type: '', options: {} }); setImplants([]) }}
            className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-ink-faint/50 bg-bg-card text-sm">
            <Plus size={18} className="text-accent" aria-hidden="true" /> {t('network.customRequest')}
          </button>
          {estimateLine}
          {footer(<button type="button" disabled={!workOk} onClick={() => setStep('send')} className="btn-primary min-h-12 flex-[2] justify-center rounded-2xl text-base font-bold">{t('network.nextScans')}</button>)}
        </>
      )}

      {step === 'work' && !caseMode && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {(catalog.data ?? []).map(c => {
              const on = order.work_type === c.name
              return (
                <button key={c.name} type="button" aria-pressed={on}
                  onClick={() => {
                    setCustom(false)
                    if (c.name === order.work_type && !custom) return
                    const keep = c.teeth === 'none' ? '' : order.teeth
                    set({ work_type: c.name, options: {}, teeth: keep })
                    // Implants follow the new work's own rule: built on implants, its teeth are implants at once.
                    const r = catalogueRules(c)
                    setImplants(r.implantBased && r.toothMode === 'tooth' ? parseTeeth(keep) : [])
                  }}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl bg-bg-card px-1.5 py-2.5 ${on ? 'border-2 border-accent' : 'border border-ink-faint/30'}`}>
                  <TypeArt name={c.name} size={44} />
                  <span className={`text-center text-xs leading-tight ${on ? 'font-bold' : ''}`}>{c.name}</span>
                  {catalogPriceText(c) && <span className="text-xs text-ink-muted">{catalogPriceText(c)}</span>}
                </button>
              )
            })}
            {/* sql/153: anything the catalogue does not have: described, the clinic sends a price to approve. */}
            {v2 && (
              <button type="button" aria-pressed={custom}
                onClick={() => { if (!custom) { setCustom(true); set({ work_type: '', options: {} }); setImplants([]) } }}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-bg-card px-1.5 py-2.5 ${custom ? 'border-2 border-accent' : 'border border-dashed border-ink-faint/50'}`}>
                <Plus size={28} className="text-accent" aria-hidden="true" />
                <span className={`text-center text-xs leading-tight ${custom ? 'font-bold' : ''}`}>{t('network.customRequest')}</span>
              </button>
            )}
          </div>
          {custom && (
            <div className="card space-y-2 rounded-2xl p-3">
              <label className="block"><span className="label">{t('network.customTitle')}</span>
                <input className="input h-12 text-base" maxLength={80} value={order.work_type} onChange={e => set({ work_type: e.target.value })} /></label>
              <p className="text-sm text-ink-muted">{t('network.customHelp')}</p>
            </div>
          )}
          {catalog.isFetched && (catalog.data ?? []).length === 0 && <p className="card p-4 text-base text-ink-muted">{t('network.noCatalogue')}</p>}

          {item?.groups.map(g => (
            <div key={g.key} className="card space-y-2 rounded-2xl p-3">
              <p className="text-sm font-bold">{g.name}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.options.map(op => {
                  const chosen = (order.options[g.key] ?? []).includes(op.id)
                  return (
                    <button key={op.id} type="button" aria-pressed={chosen}
                      onClick={() => {
                        const now = order.options[g.key] ?? []
                        const next = chosen ? now.filter(x => x !== op.id) : g.multi ? [...now, op.id] : [op.id]
                        set({ options: { ...order.options, [g.key]: next } })
                      }}
                      className={`min-h-11 rounded-xl px-3 text-sm ${chosen ? 'border-2 border-accent bg-accent/10 font-semibold' : 'border border-ink-faint/40'}`}>
                      {op.name}
                      {/* sql/153: its price for this client, as the type's own price shows. */}
                      {op.price ? <span className="ml-1 text-xs text-ink-muted">+{priceAmount(op.price)} €{op.unit === 'hammas' ? ` / ${t('network.perTooth')}` : ''}</span> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          {needsTeeth && (
            <TeethPicker value={order.teeth} implants={implants} arch={item?.teeth === 'arch'} workType={order.work_type}
              canMarkImplants={v2 && !custom} autoImplants={!custom && !!rules?.implantBased && rules.toothMode === 'tooth'}
              onChange={(teeth, nextImplants) => { set({ teeth }); setImplants(nextImplants) }} />
          )}
          {needsTeeth && v2 && rules?.implantBased && rules.toothMode === 'arch' && (
            <p className="rounded-xl bg-accent/10 p-3 text-sm text-ink">{t('network.tapImplants')}</p>
          )}
          {needsTeeth && summary.teeth > 0 && (
            <ImplantSummaryLine summary={summary} />
          )}
          {needsTeeth && v2 && expectedImplants(order.work_type) !== null && summary.teeth > 0 && summary.implants.length !== expectedImplants(order.work_type) && (
            <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800" role="status">
              {t('network.implantCountWarning', { work: order.work_type, n: expectedImplants(order.work_type)!, marked: summary.implants.length })}</p>
          )}
          {v2 && summary.implants.length > 0 && (
            <div className="card rounded-2xl p-3">
              <AbutmentPicker
                types={[{ too: order.work_type, hex: orderToothColor(), teeth: summary.implants }]}
                byType={{ [order.work_type]: abutmentAll }}
                byTooth={abutmentTeeth}
                onChangeType={(_too, code) => setAbutmentAll(code)}
                onChangeTooth={(tooth, code) => setAbutmentTeeth(a => ({ ...a, [tooth]: code }))}
              />
            </div>
          )}
          {estimateLine}
          {footer(<button type="button" disabled={!workOk} onClick={() => setStep('send')} className="btn-primary min-h-12 flex-[2] justify-center rounded-2xl text-base font-bold">{t('network.nextScans')}</button>)}
        </>
      )}

      {step === 'send' && (
        <>
          <div className="card space-y-2 rounded-2xl p-3">
            <p className="text-sm font-bold">{t('network.scansAndPhotos')}</p>
            <label className="flex min-h-14 cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-ink-faint px-3 text-sm text-ink-soft">
              <Paperclip size={16} aria-hidden="true" /> {t('network.addScan')}
              <input type="file" multiple className="hidden" onChange={e => setFiles(f => [...f, ...(e.target.files ?? [])].slice(0, 30))} />
            </label>
            {files.map((f, i) => (
              <div key={`${f.name}:${i}`} className="flex items-center gap-2 rounded-xl bg-accent/5 px-2 py-1.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-[10px] font-bold text-accent">{fileBadge(f.name) || <Paperclip size={14} aria-hidden="true" />}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
                <button type="button" aria-label={t('network.removeFile', { name: f.name })} onClick={() => setFiles(list => list.filter((_, j) => j !== i))}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-bg-sidebar"><X size={16} aria-hidden="true" /></button>
              </div>
            ))}
          </div>
          <div className="card grid grid-cols-1 gap-3 rounded-2xl p-3">
            <label className="block"><span className="label">{t('network.shade')}</span>
              <input className="input h-12 text-base" maxLength={20} placeholder="A2" value={order.shade ?? ''} onChange={e => set({ shade: e.target.value || null })} /></label>
            <label className="block"><span className="label">{custom ? t('network.customDescription') : t('network.notes')}</span>
              <textarea className="input min-h-24 text-base" maxLength={2000} value={order.notes ?? ''} onChange={e => set({ notes: e.target.value || null })} /></label>
          </div>

          {caseMode && (
            <ul className="card space-y-2 rounded-2xl p-4" aria-label={t('networkCase.items')}>
              {kase.items.map(i => (
                <li key={i.id} className="text-sm">
                  <span className="font-bold">{i.too}</span>
                  <span className="text-ink-muted"> · {restorationLabel(i.restoration ?? 'other')} · {caseTeethLabel(teethOf(i))}</span>
                  {(i.shade?.base || i.materjal || i.note) && (
                    <span className="block text-ink-muted">{[i.shade?.base, i.materjal, i.note].filter(Boolean).join(' · ')}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="card space-y-3 rounded-2xl p-4">
            <div className={`flex items-center gap-3 ${caseMode ? 'hidden' : ''}`}>
              <TypeArt name={order.work_type} size={48} />
              <div className="min-w-0">
                <p className="text-base font-bold">{[order.work_type, ...options].join(' · ')}</p>
                <p className="text-sm text-ink-muted">{t('network.toClinic', { clinic: clinicName })}</p>
              </div>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {order.teeth && <><dt className="text-ink-muted">{t('network.teeth')}</dt><dd>{teethLabel(order.teeth)}</dd></>}
              {v2 && summary.implants.length > 0 && <><dt className="text-ink-muted">{t('network.implants')}</dt><dd>{summary.implants.join(', ')}</dd></>}
              {v2 && summary.pontics.length > 0 && <><dt className="text-ink-muted">{t('network.pontics')}</dt><dd>{summary.pontics.join(', ')}</dd></>}
              {v2 && summary.implants.length > 0 && (abutmentAll.trim() || Object.values(abutmentTeeth).some(v => v.trim())) && (
                <><dt className="text-ink-muted">{t('network.abutment')}</dt><dd className="break-words">{abutmentText(summary.implants, abutmentAll, abutmentTeeth)}</dd></>
              )}
              <dt className="text-ink-muted">{t('network.patientRef')}</dt><dd className="break-words">{order.patient_ref}</dd>
              {order.due && <><dt className="text-ink-muted">{t('network.due')}</dt><dd>{format(new Date(order.due), 'd MMM yyyy', { locale: dateLocale })}</dd></>}
              {files.length > 0 && <><dt className="text-ink-muted">{t('network.files')}</dt><dd>{files.map(f => f.name).join(', ')}</dd></>}
            </dl>
            {/* sql/153: what it comes to at the prices shown, or that a price comes to approve first. */}
            {quoted
              ? <p className="rounded-xl bg-accent/10 p-3 text-sm text-ink">{t('network.priceToApprove')}</p>
              : estimate && <p className="text-base font-semibold">{estimate.from ? t('network.estimateFrom', { price: money(estimate.amount) }) : t('network.estimate', { price: money(estimate.amount) })}</p>}
          </div>
          {!detailsOk && custom && !order.notes?.trim() && <p className="text-sm text-page-muted">{t('network.fillIn')}</p>}
          {error && <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{error}</p>}
          {footer(
            <button type="button" disabled={busy || !detailsOk} onClick={() => void send()} className="btn-primary min-h-12 flex-[2] justify-center rounded-2xl text-base font-bold">
              <Send size={18} aria-hidden="true" /> {busy ? t('network.sending') : t('network.sendOrder')}
            </button>,
          )}
        </>
      )}
    </Shell>
  )
}

/** "To Dentiks · Change" (the board): the clinic the order goes to; Change only when there are several. */
function ClinicLine({ clinicName, onChange }: { clinicName: string; onChange?: () => void }) {
  return (
    <div className="card flex min-h-12 items-center justify-between gap-2 rounded-2xl px-3 py-2">
      <span className="flex min-w-0 items-center gap-2 text-base">
        <Building2 size={18} className="shrink-0 text-accent" aria-hidden="true" />
        <span className="truncate">{t('network.toClinic', { clinic: clinicName })}</span>
      </span>
      {onChange && <button type="button" onClick={onChange} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-accent">{t('network.change')}</button>}
    </div>
  )
}

/** The one colour of an order's teeth on the chart (the design's accent). */
/** The order's teeth: the theme's accent (navy), read from its token (mobile/networkTheme). */
const orderToothColor = (): string => tokenColor('--c-accent')

/**
 * Teeth on the same chart as Wivo's new-job form (components/teeth/ToothPicker),
 * with the same implant marking: a "+" over each chosen tooth, the Implants
 * mode in the toolbar (tap or sweep), and, for work built on implants, its
 * teeth marked at once (a bridge's pontics can then be unmarked). Tap a tooth
 * or press and sweep across a row (16 → 26 too); a sweep that starts on a
 * tooth does not scroll the page. Each tap or sweep is one change; Undo.
 */
function TeethPicker({ value, implants, arch, workType, canMarkImplants, autoImplants, onChange }: {
  value: string; implants: number[]; arch: boolean; workType: string
  /** The clinic takes order v2 (sql/141). */
  canMarkImplants: boolean
  /** Work built on implants, tooth by tooth: a tooth picked is an implant at once. */
  autoImplants: boolean
  onChange: (teeth: string, implants: number[]) => void
}) {
  const [history, setHistory] = useState<{ teeth: string; implants: number[] }[]>([])
  const [markMode, setMarkMode] = useState<'implant' | null>(null)
  const current = parseTeeth(value)
  const change = (nextTeeth: string, nextImplants: number[]) => {
    if (nextTeeth === value && formatTeeth(nextImplants) === formatTeeth(implants)) return
    setHistory(h => [...h.slice(-49), { teeth: value, implants }])
    onChange(nextTeeth, nextImplants)
  }
  const setTeeth = (next: number[]) =>
    change(formatTeeth(next), withAutoImplants(current, next, implants, autoImplants))
  const setMarks = (next: number[]) => change(value, parseTeeth(formatTeeth(next.filter(t => current.includes(t)))))
  const undo = () => {
    const last = history[history.length - 1]
    if (!last) return
    setHistory(h => h.slice(0, -1))
    onChange(last.teeth, last.implants)
  }
  const wholeArch = (teeth: readonly number[]) => {
    const all = teeth.every(n => current.includes(n))
    setTeeth(applyPaint(current, [...teeth], all ? 'remove' : 'add'))
  }
  const items = [{ id: 'order', too: workType, hambad: value, ...(implants.length ? { implantaadid: formatTeeth(implants) } : {}) }]
  return (
    <div className="card space-y-2 rounded-2xl p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-sm font-bold">{t('network.teeth')} <InfoButton label={t('network.teeth')} text={t('network.teethInfo')} /></span>
        <span className="text-sm font-semibold text-accent">{teethLabel(value)}</span>
      </div>
      {arch && (
        <div className="flex gap-2">
          <button type="button" onClick={() => wholeArch(UPPER_TEETH)} className="min-h-10 flex-1 rounded-xl border border-ink-faint/40 text-sm">{t('network.wholeUpper')}</button>
          <button type="button" onClick={() => wholeArch(LOWER_TEETH)} className="min-h-10 flex-1 rounded-xl border border-ink-faint/40 text-sm">{t('network.wholeLower')}</button>
        </div>
      )}
      <ToothPicker
        items={items}
        activeItemId="order"
        colorMap={{ [workType]: orderToothColor() }}
        onToggleTooth={tooth => setTeeth(applyPaint(current, [tooth], current.includes(tooth) ? 'remove' : 'add'))}
        onPaintTeeth={(teeth, paint) => setTeeth(applyPaint(current, teeth, paint))}
        onToggleImplant={canMarkImplants ? tooth => setMarks(applyPaint(implants, [tooth], implants.includes(tooth) ? 'remove' : 'add')) : undefined}
        onPaintImplants={canMarkImplants ? (teeth, on) => setMarks(applyPaint(implants, teeth, on ? 'add' : 'remove')) : undefined}
        implantButtons={canMarkImplants}
        markMode={markMode}
        externalControls
        toolbar={
          <>
            {canMarkImplants && (
              <button type="button" data-chrome="chart" aria-pressed={markMode === 'implant'} disabled={current.length === 0}
                onClick={() => setMarkMode(m => (m === 'implant' ? null : 'implant'))}
                className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-40 ${markMode === 'implant' ? 'border-accent bg-accent text-white' : 'border-ink-faint/30 bg-bg-card text-ink-soft'}`}>
                <Bolt size={14} aria-hidden="true" /> {t('jobDetail.implants')}
              </button>
            )}
            <button type="button" data-chrome="chart" onClick={undo} disabled={history.length === 0}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-ink-faint/30 bg-bg-card px-2.5 text-xs font-semibold text-ink-soft disabled:opacity-40">
              <Undo2 size={14} aria-hidden="true" /> {t('teeth.undo')}
            </button>
          </>
        }
      />
    </div>
  )
}

/** "12 teeth · 4 implants (15, 12, 22, 25) · 2 pontics (13, 12)", in the new-job form's words. */
function ImplantSummaryLine({ summary }: { summary: { teeth: number; implants: number[]; pontics: number[] } }) {
  const list = (xs: number[]) => xs.join(', ')
  const parts = [teethCountLabel(summary.teeth)]
  if (summary.implants.length > 0) {
    parts.push(summary.implants.length === 1
      ? t('wizard.summaryImplant1', { teeth: list(summary.implants) })
      : t('wizard.summaryImplants', { n: summary.implants.length, teeth: list(summary.implants) }))
  }
  if (summary.pontics.length > 0) {
    parts.push(summary.pontics.length === 1
      ? t('wizard.summaryPontic1', { teeth: list(summary.pontics) })
      : t('wizard.summaryPontics', { n: summary.pontics.length, teeth: list(summary.pontics) }))
  }
  return <p className="text-sm font-semibold text-ink" aria-live="polite">{parts.join(' · ')}</p>
}

/** "MIS C1; 12: Straumann BL" for the Review step and the order. */
function abutmentText(implants: readonly number[], all: string, byTooth: Record<string, string>): string {
  const parts = all.trim() ? [all.trim()] : []
  for (const tooth of implants) {
    const own = (byTooth[String(tooth)] ?? '').trim()
    if (own && own !== all.trim()) parts.push(`${tooth}: ${own}`)
  }
  return parts.join('; ')
}

/**
 * The order's conversation, as the client sees it (sql/138, 143): messages
 * both ways with their files (a picture is a preview, a tap opens it large;
 * a scan or a PDF is an icon and a name), files sent with the order, and the
 * clinic's "Needs your review" with Approve and Request changes (a comment
 * is required). Every file comes through the clinic's network-client: only
 * this client's own order, a short link signed by the clinic.
 */
/**
 * The conversation with the clinic about one order (the board NetworkPhone,
 * screen 4): the messages, their files, the reviews the clinic asks for, the
 * client's own answers, and the order's events between them ("Order
 * accepted", "Shipped") as quiet lines. The box to write in stays at the
 * bottom. Never the clinic's steps or who does them.
 */
function ClientThread({ api, orderId, clinicName, detail, events, onError, fill }: {
  api: Api; orderId: string; clinicName: string; detail: UseQueryResult<ClientOrderDetail>; events: OrderEvent[]
  /** The phone's own screen: the messages fill it and scroll, the box to write in is pinned under them. */
  onError: (e: string | null) => void; fill?: boolean
}) {
  const d = detail.data!
  const messages = (d.messages ?? []) as ThreadMessage[]
  const { messages: items } = threadItems(messages, (d.files ?? []) as ThreadFile[])
  const rows = withEvents(items, events)
  const [large, setLarge] = useState<{ url: string; name: string } | null>(null)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [changesFor, setChangesFor] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const box = useRef<HTMLDivElement>(null)
  // The newest at the bottom, in view, as a messenger opens: the phone's screen, or the box beside the order on a wide screen.
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [rows.length])
  const open = async (f: ThreadFile) => {
    try {
      const { url } = await api.download(f.id, f.file_name)
      if (isImageFile(f)) setLarge({ url, name: f.file_name })
      else window.open(url, '_blank', 'noopener')
    } catch (e) { onError(errorText(e)) }
  }
  async function send() {
    setBusy(true); onError(null)
    try {
      const id = await api.message(orderId, text.trim() || '📎')
      for (const f of files) await api.messageUpload(id, f)
      setText(''); setFiles([])
      void detail.refetch()
    } catch (e) { onError(errorText(e)) } finally { setBusy(false) }
  }
  async function review(messageId: string, decision: 'approved' | 'changes') {
    if (decision === 'changes' && !comment.trim()) return
    setBusy(true); onError(null)
    try {
      await api.review(messageId, decision, decision === 'changes' ? comment.trim() : undefined)
      setChangesFor(null); setComment('')
      void detail.refetch()
    } catch (e) { onError(errorText(e)) } finally { setBusy(false) }
  }
  const price = d.price != null ? `${money(d.price)} €` : null

  return (
    <>
      <div ref={box} data-thread className={fill ? 'min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4' : 'max-h-[60vh] space-y-2.5 overflow-y-auto pr-1'} aria-live="polite">
        {rows.map(row => {
          if (row.type === 'event') {
            const e = row.event
            return (
              <p key={`e:${e.kind}:${e.created_at}`} className="mx-auto w-fit max-w-[90%] rounded-full bg-bg-sidebar px-3 py-1 text-center text-xs font-semibold text-ink-soft">
                {eventText(e, price)} · {format(new Date(e.created_at), 'd MMM HH:mm', { locale: dateLocale })}
              </p>
            )
          }
          const m = row.message
          // sql/144, 145: the client's own fit and delivery answers, and the clinic's resolution of a problem.
          if (m.delivery_state || m.fit_state) {
            const mine = m.from_client
            const title = m.delivery_state === 'received' ? t('network.youSaidReceived')
              : m.delivery_state === 'problem' ? t('network.youReportedProblem', { reason: problemReasonText(m.delivery_reason ?? '') })
              : m.delivery_state === 'resolved' ? t('network.clinicResolved', { clinic: clinicName, resolution: resolutionText(m.delivery_reason ?? '') })
              : m.fit_state === 'fitted' ? t('network.youSaidFitted') : t('network.youAskedAdjustment')
            const tone = m.delivery_state === 'problem' ? 'bg-rose-600 text-white' : m.delivery_state === 'resolved' ? 'bg-bg-sidebar' : m.fit_state === 'adjust' ? 'bg-amber-700 text-white' : 'bg-emerald-700 text-white'
            return (
              <div key={m.id} className={`max-w-[80%] space-y-2 rounded-2xl px-3 py-2 text-sm ${mine ? 'ml-auto rounded-br-md' : 'rounded-bl-md'} ${tone}`}>
                <p className="font-semibold">{title}</p>
                {m.body !== '✓' && <p className="whitespace-pre-wrap">{m.body}</p>}
                {m.files.length > 0 && <ClientFiles api={api} files={m.files} onOpen={open} />}
                <p className={`text-[11px] ${mine ? 'text-white/85' : 'text-ink-muted'}`}>{format(new Date(m.created_at), 'd MMM HH:mm', { locale: dateLocale })}</p>
              </div>
            )
          }
          if (m.review_of && m.review_state) {
            return (
              <div key={m.id} className={`ml-auto max-w-[80%] rounded-2xl rounded-br-md px-3 py-2 text-sm text-white ${m.review_state === 'approved' ? 'bg-emerald-700' : 'bg-amber-700'}`}>
                <p className="font-semibold">{m.review_state === 'approved' ? t('network.youApproved') : t('network.youAskedChanges')}</p>
                {m.body !== '✓' && <p className="whitespace-pre-wrap">{m.body}</p>}
                <p className="mt-1 text-[11px] text-white/85">{format(new Date(m.created_at), 'HH:mm', { locale: dateLocale })}</p>
              </div>
            )
          }
          const answer = m.needs_review ? reviewAnswer(m.id, messages) : null
          return (
            <div key={m.id} className={`max-w-[80%] space-y-2 px-3 py-2 text-sm ${m.from_client
              ? 'ml-auto rounded-2xl rounded-br-md bg-accent text-white'
              : 'rounded-2xl rounded-bl-md bg-bg-sidebar'}`}>
              {!m.from_client && <p className="text-xs font-semibold text-ink-muted">{clinicName}</p>}
              {m.body !== '📎' && <p className="whitespace-pre-wrap">{m.body}</p>}
              {m.files.length > 0 && <ClientFiles api={api} files={m.files} onOpen={open} />}
              {m.needs_review && !m.from_client && !answer && (
                changesFor === m.id ? (
                  <div className="space-y-2">
                    <textarea className="input min-h-16 w-full text-base" maxLength={4000} autoFocus value={comment}
                      onChange={e => setComment(e.target.value)} placeholder={t('network.whatToChange')} aria-label={t('network.whatToChange')} />
                    <div className="flex gap-2">
                      <button type="button" onClick={() => { setChangesFor(null); setComment('') }} className="min-h-11 flex-1 rounded-xl border border-ink-faint/40 bg-bg-card text-sm">{t('network.backStep')}</button>
                      <button type="button" disabled={busy || !comment.trim()} onClick={() => void review(m.id, 'changes')} className="btn-primary min-h-11 flex-1 justify-center rounded-xl text-sm">{t('network.sendChanges')}</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => void review(m.id, 'approved')} className="btn-primary min-h-11 justify-center rounded-xl px-4 text-sm">{t('network.approve')}</button>
                    <button type="button" disabled={busy} onClick={() => setChangesFor(m.id)} className="min-h-11 rounded-xl border border-ink-faint/40 bg-bg-card px-4 text-sm">{t('network.requestChanges')}</button>
                  </div>
                )
              )}
              {m.needs_review && answer && (
                <p className="text-xs font-semibold">{answer.review_state === 'approved' ? t('network.youApproved') : t('network.youAskedChanges')}</p>
              )}
              <p className={`text-[11px] ${m.from_client ? 'text-white/85' : 'text-ink-muted'}`}>{format(new Date(m.created_at), 'HH:mm', { locale: dateLocale })}</p>
            </div>
          )
        })}
        {items.length === 0 && <p className="py-2 text-center text-sm text-ink-muted">{t('network.noMessagesYet', { clinic: clinicName })}</p>}
      </div>
      {d.messages && (
        <div data-composer className={fill ? 'shrink-0 space-y-2 border-t border-ink-faint/15 bg-bg-card px-4 pt-3' : 'space-y-2 border-t border-ink-faint/15 pt-3'}
          style={fill ? { paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' } : undefined}>
          {files.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {files.map((f, i) => (
                <li key={`${f.name}:${i}`} className="flex items-center gap-1 rounded-lg bg-accent/5 px-2 py-1 text-xs">
                  <span className="max-w-[9rem] truncate">{f.name}</span>
                  <button type="button" aria-label={t('network.removeFile', { name: f.name })} onClick={() => setFiles(list => list.filter((_, j) => j !== i))}
                    className="flex h-8 w-8 items-center justify-center rounded text-ink-muted"><X size={14} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <label className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-ink-faint/40 bg-bg-card" aria-label={t('network.attachFiles')}>
              <Paperclip size={18} aria-hidden="true" />
              <input type="file" multiple className="hidden" onChange={e => setFiles(f => [...f, ...(e.target.files ?? [])].slice(0, 20))} />
            </label>
            <input className="input h-12 flex-1 rounded-xl text-base" maxLength={4000} value={text} onChange={e => setText(e.target.value)}
              placeholder={t('network.writeTo', { clinic: clinicName })} aria-label={t('network.writeMessage')} />
            <button type="button" disabled={busy || (!text.trim() && files.length === 0)} aria-label={t('network.send')} className="btn-primary h-12 w-12 justify-center rounded-xl p-0" onClick={() => void send()}>
              <Send size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      {large && (
        <Layer>
          <div role="dialog" aria-modal="true" aria-label={large.name} className="fixed inset-0 z-modal flex items-center justify-center bg-black/85 p-3" onClick={() => setLarge(null)}>
            <img src={large.url} alt={large.name} className="max-h-full max-w-full rounded-lg object-contain" />
            <button type="button" aria-label={t('network.close')} className="absolute right-3 top-3 h-11 w-11 rounded-full bg-white/20 text-white"><X size={22} className="mx-auto" /></button>
          </div>
        </Layer>
      )}
    </>
  )
}

/** An order event in the conversation, in the client's words. */
function eventText(e: OrderEvent, price: string | null): string {
  switch (e.kind) {
    case 'sent': return t('network.eventSent')
    case 'accepted': return price ? t('network.eventAcceptedPrice', { price }) : t('network.eventAccepted')
    case 'quoted': return t('network.eventQuoted', { price: e.reason ?? '' })
    case 'ready': return t('network.eventReady')
    case 'shipped': return t('network.eventShipped')
    case 'rejected': return t('network.eventRejected')
    case 'cancelled': return t('network.eventCancelled')
    case 'reinstated': return t('network.eventReinstated')
    case 'resolved': return t('network.eventResolved')
  }
}

/** The order's notices at this clinic (sql/142), for its events; none when the clinic gives none. */
function useOrderEvents(api: Api, clinicId: string, d: ClientOrderDetail | undefined): OrderEvent[] {
  const notices = useQuery<ClientNotice[]>({ queryKey: ['network', 'notices', clinicId], queryFn: () => api.notices(), staleTime: 30_000 })
  return useMemo(() => (d ? orderEvents(d.id, d.created_at, notices.data ?? []) : []), [d, notices.data])
}

/** The conversation as its own screen (the phone; on a wide screen it sits beside the order). */
function OrderMessages({ api, clinicId, clinicName, orderId, detail }: {
  api: Api; clinicId: string; clinicName: string; orderId: string; detail: UseQueryResult<ClientOrderDetail>
}) {
  const [error, setError] = useState<string | null>(null)
  const events = useOrderEvents(api, clinicId, detail.data)
  return (
    // A white sheet the whole height under the navy bar (Kevin, 2026-12-01): the messages fill it, the box to
    // write in pinned to its bottom, nothing navy under it. The client's own messages are navy, as on a wide screen's card.
    <div data-messages-sheet className="flex min-h-0 flex-1 flex-col bg-bg-card">
      {error && <p className="mx-4 mt-3 rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700" role="alert">{error}</p>}
      <ClientThread api={api} orderId={orderId} clinicName={clinicName} detail={detail} events={events} onError={setError} fill />
    </div>
  )
}

/** Files of the client's own order: a picture as a preview (its short link), anything else an icon and its name. */
function ClientFiles({ api, files, onOpen }: { api: Api; files: ThreadFile[]; onOpen: (f: ThreadFile) => void }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map(f => (
        <li key={f.id}>
          {isImageFile(f) ? <ClientImage api={api} file={f} onOpen={onOpen} /> : (
            <button type="button" onClick={() => onOpen(f)} className="flex h-12 items-center gap-2 rounded-xl border border-ink-faint/30 bg-bg-card px-2 text-left text-xs text-ink">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-[10px] font-bold text-accent">{fileBadge(f.file_name) || <Paperclip size={14} aria-hidden="true" />}</span>
              <span className="max-w-[9rem] truncate">{f.file_name}</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function ClientImage({ api, file, onOpen }: { api: Api; file: ThreadFile; onOpen: (f: ThreadFile) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let stale = false
    api.download(file.id, file.file_name).then(r => { if (!stale) setUrl(r.url) }).catch(() => { /* the badge stays */ })
    return () => { stale = true }
  }, [api, file.id, file.file_name])
  return (
    <button type="button" onClick={() => onOpen(file)} aria-label={file.file_name} title={file.file_name}
      className="block h-20 w-20 overflow-hidden rounded-xl border border-ink-faint/30 bg-bg-card">
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="text-[10px] font-bold text-ink-muted">{fileBadge(file.file_name)}</span>}
    </button>
  )
}

/**
 * After the work is sent (sql/144, the clinic's module `ratings`): "Fitted"
 * or "Needs adjustment" (a reason, a text, photos if any: the clinic makes a
 * remake), and an optional 1–5 rating of the clinic with a comment. What the
 * client already said is shown; it stays in the clinic's database.
 */
function ClientFeedback({ api, orderId, clinicName, onDone }: { api: Api; orderId: string; clinicName: string; onDone: () => void }) {
  const fb = useQuery<OrderFeedback>({ queryKey: ['network', 'feedback', orderId], queryFn: () => api.feedback(orderId) })
  const [adjusting, setAdjusting] = useState(false)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const data = fb.data
  if (!data?.enabled) return null

  async function fit(decision: 'fitted' | 'adjust') {
    setBusy(true); setError(null)
    try {
      const msg = await api.fit(orderId, decision, reason || undefined, note.trim() || undefined)
      for (const f of photos) await api.messageUpload(msg, f)
      setAdjusting(false); setReason(''); setNote(''); setPhotos([])
      void fb.refetch(); onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <div className="card space-y-3 rounded-2xl p-4">
      <p className="text-sm font-bold">{t('network.howDidItFit')}</p>
      {data.fit && (
        <p className={`text-sm font-semibold ${data.fit.decision === 'fitted' ? 'text-emerald-700' : 'text-amber-700'}`}>
          {data.fit.decision === 'fitted' ? t('network.youSaidFitted') : t('network.youAskedAdjustment')}</p>
      )}
      {!adjusting ? (
        <div className="flex flex-wrap gap-2">
          {data.fit?.decision !== 'fitted' && (
            <button type="button" disabled={busy} onClick={() => void fit('fitted')} className="btn-primary min-h-11 justify-center rounded-xl px-4 text-sm">
              <Check size={16} aria-hidden="true" /> {t('feedback.fitted')}</button>
          )}
          <button type="button" disabled={busy} onClick={() => setAdjusting(true)} className="min-h-11 rounded-xl border border-ink-faint/40 bg-bg-card px-4 text-sm">{t('feedback.needsAdjustment')}</button>
        </div>
      ) : (
        <div className="space-y-2">
          <AdjustFields reason={reason} note={note} onReason={setReason} onNote={setNote} />
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-faint px-3 text-sm text-ink-soft">
            <Paperclip size={16} aria-hidden="true" /> {photos.length ? t('network.filesChosen', { n: photos.length }) : t('network.addPhotos')}
            <input type="file" multiple accept="image/*,.pdf,.stl" className="hidden" onChange={e => setPhotos([...(e.target.files ?? [])].slice(0, 20))} />
          </label>
          <p className="text-xs text-ink-muted">{t('network.adjustMakesRemake', { clinic: clinicName })}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdjusting(false)} className="min-h-11 flex-1 rounded-xl border border-ink-faint/40 bg-bg-card text-sm">{t('network.backStep')}</button>
            <button type="button" disabled={busy || !reason || !note.trim()} onClick={() => void fit('adjust')} className="btn-primary min-h-11 flex-1 justify-center rounded-xl text-sm">{t('feedback.sendAdjustment')}</button>
          </div>
        </div>
      )}
      {/* Made only once what the client gave before has loaded, so the form shows it (sql/146). */}
      <ClinicRating key={data.rating?.updated_at ?? 'none'} clinicName={clinicName} current={data.rating}
        onSave={async (score, comment) => { await api.rateClinic(orderId, score, comment ?? undefined); await fb.refetch() }} />
      {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
    </div>
  )
}

/**
 * After the work is sent (sql/145): "Received ✓", or "Problem with delivery"
 * (a reason, what happened, photos if any). The clinic hears a problem at
 * once and the order shows it until the clinic resolves it; Received can
 * still be said then (the resent work arrived). No `ratings` module needed.
 */
function ClientDelivery({ api, orderId, clinicName, status, onDone }: { api: Api; orderId: string; clinicName: string; status: 'sent' | 'problem'; onDone: () => void }) {
  const fb = useQuery<OrderFeedback>({ queryKey: ['network', 'feedback', orderId], queryFn: () => api.feedback(orderId) })
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const problem = fb.data?.problem && !fb.data.problem.resolved_at ? fb.data.problem : null

  async function received() {
    if (!(await confirmDialog({ message: t('network.receivedAsk', { clinic: clinicName }), confirmLabel: t('delivery.received') }))) return
    setBusy(true); setError(null)
    try { await api.received(orderId); void fb.refetch(); onDone() }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function report() {
    setBusy(true); setError(null)
    try {
      const msg = await api.reportProblem(orderId, reason, note.trim())
      for (const f of photos) await api.messageUpload(msg, f)
      setReporting(false); setReason(''); setNote(''); setPhotos([])
      void fb.refetch(); onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <div className={`card space-y-3 rounded-2xl p-4 ${status === 'problem' ? 'border-2 border-rose-300' : ''}`}>
      <p className="text-sm font-bold">{status === 'problem' ? t('network.problemOpen') : t('network.didItArrive')}</p>
      {problem && (
        <p className="text-sm text-rose-700">{t('network.problemReported', { reason: problemReasonText(problem.reason), clinic: clinicName })}</p>
      )}
      {!reporting ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void received()} className="btn-primary min-h-11 justify-center rounded-xl px-4 text-sm">
            <Check size={16} aria-hidden="true" /> {t('delivery.received')}</button>
          {status === 'sent' && (
            <button type="button" disabled={busy} onClick={() => setReporting(true)} className="min-h-11 rounded-xl border border-ink-faint/40 bg-bg-card px-4 text-sm">{t('delivery.problem')}</button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <ProblemFields reason={reason} note={note} onReason={setReason} onNote={setNote} />
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-faint px-3 text-sm text-ink-soft">
            <Paperclip size={16} aria-hidden="true" /> {photos.length ? t('network.filesChosen', { n: photos.length }) : t('network.addPhotos')}
            <input type="file" multiple accept="image/*,.pdf,.stl" className="hidden" onChange={e => setPhotos([...(e.target.files ?? [])].slice(0, 20))} />
          </label>
          <p className="text-xs text-ink-muted">{t('network.problemTells', { clinic: clinicName })}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setReporting(false)} className="min-h-11 flex-1 rounded-xl border border-ink-faint/40 bg-bg-card text-sm">{t('network.backStep')}</button>
            <button type="button" disabled={busy || !reason || !note.trim()} onClick={() => void report()} className="btn-primary min-h-11 flex-1 justify-center rounded-xl text-sm">{t('delivery.sendProblem')}</button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
    </div>
  )
}

/** The client's 1–5 of the clinic: what it gave before, changed at any time (one row, sql/146). */
export function ClinicRating({ clinicName, current, onSave }: {
  clinicName: string
  current: OrderFeedback['rating']
  onSave: (score: number, comment: string | null) => Promise<void>
}) {
  const [score, setScore] = useState<number | null>(current?.score ?? null)
  const [comment, setComment] = useState(current?.comment ?? '')
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | { error: string }>('idle')
  const changed = !!current?.updated_at && !!current.created_at && current.updated_at.slice(0, 19) !== current.created_at.slice(0, 19)
  async function save() {
    if (score === null) return
    setState('busy')
    try { await onSave(score, comment.trim() || null); setState('saved') } catch (e) { setState({ error: errorText(e) }) }
  }
  return (
    <div className="space-y-2 border-t border-ink-faint/15 pt-3">
      <p className="text-sm font-semibold">{t('network.rateClinic', { clinic: clinicName })} <span className="font-normal text-ink-muted">({t('feedback.optional')})</span></p>
      {current && <p className="text-xs text-ink-muted">{changed
        ? t('feedback.changedOn', { date: format(new Date(current.updated_at!), 'd MMM yyyy', { locale: dateLocale }) })
        : t('feedback.canChange')}</p>}
      <Stars value={score} onChange={n => { setScore(n); setState('idle') }} label={t('network.rateClinic', { clinic: clinicName })} />
      <div className="flex gap-2">
        <input className="input h-11 flex-1 rounded-xl text-base" maxLength={1000} value={comment} onChange={e => { setComment(e.target.value); setState('idle') }} placeholder={t('feedback.comment')} aria-label={t('feedback.comment')} />
        <button type="button" disabled={state === 'busy' || score === null} onClick={() => void save()} className="btn-primary h-11 rounded-xl px-4 text-sm">{state === 'saved' ? t('feedback.saved') : t('feedback.save')}</button>
      </div>
      {typeof state === 'object' && <p className="text-sm text-rose-600" role="alert">{state.error}</p>}
    </div>
  )
}

/** A step's name on the status bar. */
const timelineLabel = (k: TimelineKey, compact: boolean): string =>
  k === 'sent' ? t('network.progressOrderSent') : k === 'accepted' ? t('network.progressAccepted')
    : k === 'production' ? (compact ? t('network.progressProductionShort') : t('network.progressProduction'))
    : k === 'shipped' ? t('network.progressShipped') : k === 'received' ? t('network.progressArrived') : t('network.progressFitted')

/**
 * The order's progress (the board NetworkPhone, screen 2): five steps in a
 * row on a phone, six with Received on a wide screen, each done one with its
 * date where Wivo has one. The clinic's own steps never show here.
 */
function StatusBar({ steps, compact }: { steps: TimelineStep[]; compact: boolean }) {
  return (
    <ol className="flex items-start" aria-label={t('network.progress')}>
      {steps.map((s, i) => {
        const tone = s.state === 'done' ? 'bg-accent text-white' : s.state === 'current' ? 'border-[3px] border-accent bg-bg-card text-accent'
          : s.state === 'problem' ? 'bg-rose-600 text-white' : 'border-2 border-ink-faint/50 bg-bg-card'
        return (
          <li key={s.key} className="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center"
            aria-current={s.state === 'current' || s.state === 'problem' ? 'step' : undefined}>
            {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2 ${s.state === 'todo' ? 'bg-ink-faint/40' : 'bg-accent'}`} />}
            <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full ${tone}`}>
              {s.state === 'done' ? <Check size={15} aria-hidden="true" /> : s.state === 'problem' ? <X size={15} aria-hidden="true" /> : s.state === 'current' ? <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" /> : null}
            </span>
            <span className={`w-full truncate px-0.5 text-[12px] leading-tight ${s.state === 'todo' ? 'text-ink-muted' : 'font-semibold'}`}>{timelineLabel(s.key, compact)}</span>
            {s.at && <span className="text-[11px] text-ink-muted">{format(new Date(s.at), 'd MMM', { locale: dateLocale })}</span>}
            <span className="sr-only">{s.state === 'done' ? t('network.stepDone') : s.state === 'current' ? t('network.stepNow') : s.state === 'problem' ? t('network.statusProblem') : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** The line under the bar: what the order waits for now, in the client's words. */
function statusLine(d: ClientOrderDetail, clinicName: string): string | null {
  if (d.status === 'received') return d.price_state === 'quoted' ? t('network.lineQuoted') : t('network.lineWaitsAccept', { clinic: clinicName })
  if (d.status === 'in_progress') return d.payload.due ? t('network.lineInProductionDue', { date: format(new Date(d.payload.due), 'd MMM', { locale: dateLocale }) }) : t('network.lineInProduction')
  if (d.status === 'ready') return t('network.lineReady')
  if (d.status === 'sent') return t('network.lineSent')
  if (d.status === 'problem') return t('network.problemOpen')
  if (d.status === 'arrived') return t('network.hintTellFit')
  return null
}

function OrderScreen({ api, clinicId, clinicName, orderId, detail, wide, onMessages, onAgain }: {
  api: Api; clinicId: string; clinicName: string; orderId: string; detail: UseQueryResult<ClientOrderDetail>
  wide: boolean; onMessages: () => void; onAgain: (draft: OrderDraft) => void
}) {
  const catalog = useQuery<CatalogueItem[]>({ queryKey: ['network', 'catalog', clinicId], queryFn: api.catalog })
  const fb = useQuery<OrderFeedback>({ queryKey: ['network', 'feedback', orderId], queryFn: () => api.feedback(orderId) })
  const events = useOrderEvents(api, clinicId, detail.data)
  const notices = useQuery<ClientNotice[]>({ queryKey: ['network', 'notices', clinicId], queryFn: () => api.notices(), staleTime: 30_000 })
  const [error, setError] = useState<string | null>(null)
  const d = detail.data
  if (detail.error) return <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{errorText(detail.error)}</p>
  if (!d) return <p className="py-10 text-center text-page-muted">…</p>
  const p = d.payload
  // Any version as items: a case order (v3) names its first work and how many more.
  const items = orderItems(p)
  const first = items[0]
  const item = (catalog.data ?? []).find(c => c.name === first?.work_type)
  const options = chosenOptionLabels(first?.options ?? {}, (key, id) => item?.groups.find(g => g.key === key)?.options.find(o => o.id === id)?.name)
  const teeth = teethLabel(items.map(i => i.teeth).filter(Boolean).join(','))
  const timeline = { status: d.status, created_at: d.created_at, notices: (notices.data ?? []).filter(n => n.order_id === d.id),
    received_at: fb.data?.received_at ?? null, fit: fb.data?.fit ?? null }
  // Each item's price, only where the clinic kept the prices shown (they add up to the order's).
  const shownPrice = d.price_state === 'estimated' || d.price_state === 'confirmed' || d.price_state === 'approved' ? d.price : null
  const prices = itemEstimates(catalog.data ?? [], items, shownPrice)
  const orderFiles = threadItems((d.messages ?? []) as ThreadMessage[], (d.files ?? []) as ThreadFile[]).orderFiles
  const messages = (d.messages ?? []).filter(m => !m.delivery_state && !m.fit_state).length
  const line = statusLine(d, clinicName)

  const main = (
    <div className="space-y-3">
      {d.status === 'rejected'
        ? <p className="rounded-2xl bg-rose-500/10 p-4 text-base text-rose-800">{t('network.rejectedBecause', { reason: d.reject_reason ?? '' })}</p>
        : d.status === 'cancelled'
        ? <p className="rounded-2xl bg-rose-500/10 p-4 text-base text-rose-800">{d.cancel_reason ? t('network.cancelledBecause', { clinic: clinicName, reason: d.cancel_reason }) : t('network.cancelledNoReason', { clinic: clinicName })}</p>
        : (
          <section className="card space-y-3 rounded-2xl p-4">
            <div className="sm:hidden"><StatusBar steps={orderTimeline(timeline, true)} compact /></div>
            <div className="hidden sm:block"><StatusBar steps={orderTimeline(timeline)} compact={false} /></div>
            {line && <p className={`text-center text-sm font-semibold ${d.status === 'problem' ? 'text-rose-700' : 'text-ink-soft'}`}>{line}</p>}
          </section>
        )}

      {/* A case order (v3): the case as sent, on the mouth map, read only, with its items. Never the clinic's steps. */}
      {isCaseOrder(p)
        ? <ClientCaseView order={p} catalog={catalog.data ?? []} prices={prices} />
        : (
          <div className="card flex items-center gap-3 rounded-2xl p-3">
            <TypeArt name={first?.work_type ?? ''} size={48} />
            <div className="min-w-0">
              <p className="text-base font-bold">{[first?.work_type ?? '', ...options].join(' · ')}</p>
              <p className="text-sm text-ink-muted">{[teeth && t('network.teethShort', { teeth }),
                p.due && t('network.dueShort', { date: format(new Date(p.due), 'dd.MM', { locale: dateLocale }) }), p.shade && t('network.shadeShort', { shade: p.shade })].filter(Boolean).join(' · ')}</p>
              {/* Version 2 (sql/141): the implants and what sits on them. */}
              {orderImplants(p) && <p className="text-sm text-ink-muted">{t('network.implants')}: {orderImplants(p).split(',').join(', ')}</p>}
              {p.version === 2 && p.abutment && (
                <p className="text-sm text-ink-muted">{t('network.abutment')}: {abutmentText(parseTeeth(p.implants), p.abutment.all ?? '', p.abutment.teeth)}</p>
              )}
            </div>
          </div>
        )}

      {p.notes && <p className="card whitespace-pre-wrap rounded-2xl p-4 text-base text-ink-muted">{p.notes}</p>}

      {/* sql/153: the price and its state; a price to approve, with Approve / Decline. */}
      <OrderPrice api={api} orderId={orderId} detail={d} onDone={() => void detail.refetch()} onError={setError} />

      {(d.status === 'sent' || d.status === 'problem') && <ClientDelivery api={api} orderId={orderId} clinicName={clinicName} status={d.status} onDone={() => void detail.refetch()} />}
      {d.status === 'arrived' && <ClientFeedback api={api} orderId={orderId} clinicName={clinicName} onDone={() => void detail.refetch()} />}

      {/* The order's own files; a new one goes with a message, so the clinic hears of it (it lands in the job's Files, sql/163). */}
      <section className="card space-y-2 rounded-2xl p-4" aria-label={t('network.files')}>
        <p className="text-sm font-bold">{t('network.files')}</p>
        {orderFiles.length > 0 ? <ClientFiles api={api} files={orderFiles} onOpen={f => void api.download(f.id, f.file_name).then(r => window.open(r.url, '_blank', 'noopener')).catch(e => setError(errorText(e)))} />
          : <p className="text-sm text-ink-muted">{t('network.noFilesYet')}</p>}
        {!wide && d.messages && (
          <button type="button" onClick={onMessages} className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent">
            <Paperclip size={16} aria-hidden="true" /> {t('network.addFileInMessages')}</button>
        )}
      </section>

      <div className="flex gap-2">
        <button type="button" onClick={() => onAgain(againDraft(p))} className="min-h-12 flex-1 rounded-2xl border border-ink-faint/40 bg-bg-card px-3 text-base font-semibold">
          <Repeat size={18} className="mr-1.5 inline" aria-hidden="true" />{t('network.orderAgain')}</button>
        {!wide && d.messages && (
          <button type="button" onClick={onMessages} className="btn-primary min-h-12 flex-1 justify-center rounded-2xl px-3 text-base font-bold">
            <MessageCircle size={18} aria-hidden="true" /> {messages > 0 ? t('network.messagesN', { n: messages }) : t('network.messages')}</button>
        )}
      </div>
      {error && <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700" role="alert">{error}</p>}
    </div>
  )

  if (!wide) return main
  // A wide screen (the board NetworkClient): the order, and the conversation beside it.
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_24rem] items-start gap-4">
      {main}
      {d.messages && (
        <section className="card sticky top-20 space-y-3 rounded-2xl p-4" aria-label={t('network.messagesWith', { clinic: clinicName })}>
          <h2 className="text-base font-bold">{t('network.messagesWith', { clinic: clinicName })}</h2>
          <ClientThread api={api} orderId={orderId} clinicName={clinicName} detail={detail} events={events} onError={setError} />
        </section>
      )}
    </div>
  )
}

// ── Prices (sql/153) ────────────────────────────────────────────────────────

const money = priceAmount

/** A work type's price as the catalogue shows it to this client, in the client's language (lib/orderView cataloguePriceText). */
const catalogPriceText = (c: CatalogueItem): string => cataloguePriceText(c, {
  perTooth: t('network.perTooth'), perImplant: t('network.perImplant'), from: price => t('network.priceFrom', { price }), onRequest: t('network.priceOnRequest'),
})

/** The order's price and its state; the clinic's price to approve or decline. */
function OrderPrice({ api, orderId, detail, onDone, onError }: {
  api: Api; orderId: string; detail: ClientOrderDetail; onDone: () => void; onError: (e: string | null) => void
}) {
  const [busy, setBusy] = useState(false)
  const s = detail.price_state
  if (!s) return null
  const price = detail.price != null ? `${money(detail.price)} €` : ''
  async function decide(approve: boolean) {
    setBusy(true); onError(null)
    try { await api.priceDecision(orderId, approve); onDone() } catch (e) { onError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <div className={`card space-y-2 rounded-2xl p-4 ${s === 'quoted' ? 'border-2 border-accent' : ''}`}>
      <p className="text-sm font-bold">{t('network.price')}</p>
      {s === 'estimated' && <p className="text-base">{t('network.priceEstimated', { price })}</p>}
      {s === 'needs_quote' && <p className="text-base text-ink-muted">{t('network.priceWaiting')}</p>}
      {s === 'quoted' && (
        <>
          <p className="text-lg font-bold">{t('network.priceQuoted', { price })}</p>
          <p className="text-sm text-ink-muted">{t('network.priceQuotedHelp')}</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void decide(true)} className="btn-primary min-h-12 flex-1 justify-center rounded-2xl text-base font-bold">
              <Check size={18} aria-hidden="true" /> {t('network.approvePrice')}</button>
            <button type="button" disabled={busy} onClick={() => void decide(false)} className="min-h-12 flex-1 rounded-2xl border border-ink-faint/40 text-base font-semibold">
              {t('network.declinePrice')}</button>
          </div>
        </>
      )}
      {s === 'approved' && <p className="text-base">{t('network.priceApproved', { price })}</p>}
      {s === 'declined' && <p className="text-base text-ink-muted">{t('network.priceDeclined', { price })}</p>}
      {s === 'confirmed' && <p className="text-base">{t('network.priceConfirmed', { price })}</p>}
    </div>
  )
}

// ── Terms of Use and Privacy Notice (lib/legal, docs/legal/) ────────────────

/** "Terms of Use · Privacy Notice", for the footer. Each opens in a new tab, so a form in progress stays. */
function LegalLinks() {
  return (
    <p className="space-x-2">
      <a href={LEGAL_PATHS.terms} target="_blank" rel="noreferrer" className="underline underline-offset-2">{t('network.legalTerms')}</a>
      <span aria-hidden="true">·</span>
      <a href={LEGAL_PATHS.privacy} target="_blank" rel="noreferrer" className="underline underline-offset-2">{t('network.legalPrivacy')}</a>
    </p>
  )
}

/** "I agree to the Terms of Use and have read the Privacy Notice", the two names as links. */
function AgreeCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const link = (doc: LegalDoc, key: number) => (
    <a key={key} href={LEGAL_PATHS[doc]} target="_blank" rel="noreferrer" className="font-medium text-accent underline underline-offset-2">
      {/* The sentence's own forms of the names (Estonian needs a case ending). */}
      {doc === 'terms' ? t('network.legalAgreeTerms') : t('network.legalAgreePrivacy')}
    </a>
  )
  const parts = t('network.legalAgree').split(/(\{terms\}|\{privacy\})/)
  return (
    <label className="flex items-start gap-3 text-base">
      <input type="checkbox" required className="mt-1 h-5 w-5 shrink-0" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>{parts.map((p, i) => (p === '{terms}' ? link('terms', i) : p === '{privacy}' ? link('privacy', i) : <span key={i}>{p}</span>))}</span>
    </label>
  )
}

/** An account that has not accepted the current version: once, before anything else. */
function TermsGate({ onAccepted }: { onAccepted: () => void }) {
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function accept(e: React.FormEvent) {
    e.preventDefault()
    if (!agreed) return
    setBusy(true); setError(null)
    try { await acceptTerms(TERMS_VERSION); onAccepted() } catch { setError(t('network.errFailed')) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={accept} className="card space-y-4 p-5">
      <h1 className="text-xl font-bold">{t('network.legalUpdatedTitle')}</h1>
      <p className="text-base text-ink-muted">{t('network.legalUpdatedIntro')}</p>
      <AgreeCheckbox checked={agreed} onChange={setAgreed} />
      {error && <p className="rounded-xl bg-rose-500/10 p-3 text-base font-semibold text-rose-700">{error}</p>}
      <button type="submit" disabled={!agreed || busy} className={`btn-primary justify-center ${big}`}>{t('network.legalContinue')}</button>
      <button type="button" className="btn-ghost w-full justify-center" onClick={() => void network!.auth.signOut()}>{t('network.signOut')}</button>
    </form>
  )
}

/** /network/terms and /network/privacy: the text from docs/legal/, a Draft banner until LEGAL_PUBLISHED. */
function LegalPage({ doc }: { doc: LegalDoc }) {
  const page = legalPage(doc)
  const other: LegalDoc = doc === 'terms' ? 'privacy' : 'terms'
  return (
    <Shell onBack={() => location.assign('/network')}>
      {uiLang !== 'en' && <p role="note" className="text-sm text-page-muted">{t('network.legalTranslationComing')}</p>}
      {!LEGAL_PUBLISHED && (
        <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm font-semibold text-ink">{t('network.legalDraft')}</p>
      )}
      <article className="card space-y-3 p-5">
        <h1 className="text-xl font-bold">{page.title}</h1>
        {page.blocks.map((b, i) => b.kind === 'heading' ? (
          <h2 key={i} className="pt-2 text-base font-semibold text-ink"><RichText text={b.text} /></h2>
        ) : b.kind === 'list' ? (
          <ul key={i} className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
            {b.items.map((item, j) => <li key={j}><RichText text={item} /></li>)}
          </ul>
        ) : (
          <p key={i} className="text-sm leading-relaxed text-ink-soft"><RichText text={b.text} /></p>
        ))}
      </article>
      <p className="text-center text-sm">
        <a href={LEGAL_PATHS[other]} className="font-medium text-accent underline underline-offset-2">
          {other === 'terms' ? t('network.legalTerms') : t('network.legalPrivacy')}</a>
      </p>
    </Shell>
  )
}

// ── Language (shared/i18n NETWORK_LANGUAGES; Latvian is the Network's only) ──

/**
 * English, Latviešu, Русский, Eesti: each by its own name. A choice is saved
 * on the account when signed in (Network 006), then on this device, and the
 * page reloads in it (the language is fixed per page load, shared/i18n).
 */
/** The language, in the navy bar of every screen. */
function LanguagePicker() {
  const [busy, setBusy] = useState(false)
  async function choose(next: UiLang) {
    if (next === uiLang) return
    setBusy(true)
    await savePreferredLanguage(next).catch(() => undefined)
    setNetworkLang(next)
  }
  return (
    <label className="flex items-center gap-1 rounded-full bg-chrome-faint/20 px-2 text-chrome-text">
      <Globe size={14} aria-hidden="true" />
      <select aria-label={t('network.language')} value={uiLang} disabled={busy} onChange={e => void choose(e.target.value as UiLang)}
        className="h-9 cursor-pointer appearance-none bg-transparent pr-1 text-sm font-semibold text-chrome-text outline-none">
        {NETWORK_LANGUAGES.map(l => <option key={l.key} value={l.key} className="text-ink">{l.label}</option>)}
      </select>
    </label>
  )
}

/**
 * Once the account is read: the language it keeps, or this device's choice
 * onto it (networkLanguageDecision). A Network without 006 has no such field:
 * nothing happens.
 */
function useAccountLanguage(account: Account | null) {
  const pref = account?.preferred_language
  const hasAccount = !!account
  useEffect(() => {
    if (!hasAccount || pref === undefined) return
    const decision = networkLanguageDecision({ account: pref, current: uiLang, chosenHere: networkLanguageChosenHere() })
    if (decision.save) void savePreferredLanguage(decision.lang).catch(() => undefined)
    if (decision.lang !== uiLang) setNetworkLang(decision.lang)
  }, [hasAccount, pref])
}

/** A case of several items for a clinic that takes one work per order (version 2). */
class CaseTooBig extends Error {}

/** A shared bar (order v4) refused by a clinic whose function is older than its catalogue. */
class BarNotTaken extends Error {}
