/**
 * A treatment plan on a second screen (test finding T2, sql/202): the
 * patient's tablet or phone, opened from the QR code in Present mode, at
 * /screen#<code> on the clinic's web app. No sign-in and no database client:
 * it talks only to the clinic's Edge Function plan-screen, with the code.
 *
 * The patient may compare the options and choose one, nothing else. What it
 * shows is what the PC shows (asked every 1.5 s while the page is visible,
 * fetched only when it changed), checked field by field (parseScreenState);
 * the maps and the smile pictures are shown as pictures, never as markup.
 * No patient name: the page greets nobody. The plan's language, the PC's
 * theme.
 *
 * The clinic's address comes from this web app itself (its build, or its own
 * signed licence at /connection), never from the link: a code made up to
 * point elsewhere opens nothing.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { Check, Loader2 } from 'lucide-react'
import { PLAN_LANG_NAMES, patientDoctor, planDate, planMoney, pt } from '@shared/plan'
import { parseScreenState, screenTokenOf, svgPicture, type ScreenOption, type ScreenState } from '@shared/screen'
import { PLAN_LANGS, type PlanLang } from '@shared/portal/publicService'
import { smileText } from '@shared/smile'

const POLL_MS = 1500
const SCREEN_TOKEN_KEY = 'wivo.screen'

/** Before the first answer: the device's own language, if the plan has it. */
function deviceLang(): PlanLang {
  const l = (navigator.language || 'en').slice(0, 2).toLowerCase()
  return PLAN_LANGS.includes(l as PlanLang) ? (l as PlanLang) : 'en'
}

type Phase = 'opening' | 'ok' | 'gone' | 'offline'

export function PlanScreenPage({ fnUrl, token }: { fnUrl: string | null; token: string | null }) {
  const [state, setState] = useState<ScreenState | null>(null)
  const [phase, setPhase] = useState<Phase>(fnUrl && token ? 'opening' : 'gone')
  const [chosen, setChosen] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const rev = useRef<number | null>(null)
  const opened = useRef(false)

  const call = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch(fnUrl!, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }), cache: 'no-store' })
    if (res.status === 410) return { gone: true as const }
    if (!res.ok) throw new Error(String(res.status))
    return { gone: false as const, body: (await res.json()) as Record<string, unknown> }
  }, [fnUrl, token])

  useEffect(() => {
    if (!fnUrl || !token) return
    let stopped = false
    let timer: number | undefined
    const tick = async () => {
      if (document.visibilityState === 'hidden') { timer = window.setTimeout(tick, POLL_MS); return }
      try {
        const r = await call({ since: rev.current ?? undefined, open: !opened.current })
        opened.current = true
        if (stopped) return
        if (r.gone) { setPhase('gone'); return }
        const b = r.body
        if (b.state !== undefined) {
          const parsed = parseScreenState(b.state)
          if (parsed) {
            setState(parsed)
            rev.current = typeof b.rev === 'number' ? b.rev : null
          }
        }
        setChosen(typeof b.chosen === 'string' ? b.chosen : null)
        setPhase('ok')
      } catch {
        if (!stopped) setPhase(p => (p === 'gone' ? p : 'offline'))
      }
      if (!stopped) timer = window.setTimeout(tick, POLL_MS)
    }
    void tick()
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [fnUrl, token, call])

  // The PC's theme, as the PC shows it.
  useEffect(() => {
    if (state?.theme) document.documentElement.dataset.theme = state.theme
  }, [state?.theme])

  const choose = async (id: string) => {
    setSending(true)
    try {
      const r = await call({ choose: id })
      if (r.gone) setPhase('gone')
      else setChosen(id)
    } catch {
      setPhase('offline')
    } finally {
      setSending(false)
    }
  }

  const L = state?.lang ?? deviceLang()
  const shownChoice = chosen ?? state?.chosenId ?? null

  if (phase === 'gone' || !state) {
    return (
      <div lang={L} className="theme-page plan-page flex min-h-screen items-center justify-center bg-bg p-6 text-center" data-screen-phase={phase === 'gone' ? 'gone' : 'opening'}>
        <p className="max-w-sm text-lg font-semibold text-page-ink">
          {phase === 'gone' ? pt(L, 'screenGone') : phase === 'offline' ? pt(L, 'screenOffline') : <><Loader2 size={18} className="mr-2 inline animate-spin" />{pt(L, 'screenOpening')}</>}
        </p>
      </div>
    )
  }

  const cols = state.options.length >= 4 ? 'lg:grid-cols-4' : state.options.length === 3 ? 'lg:grid-cols-3' : state.options.length === 2 ? 'md:grid-cols-2' : ''
  const doctor = state.doctor?.trim() ? patientDoctor(L, state.doctor) : null
  return (
    <div lang={L} className="theme-page plan-page min-h-screen bg-bg px-4 py-4 sm:px-8" data-plan-screen data-screen-phase={phase}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold text-page-ink sm:text-3xl">{[pt(L, 'yourOptions'), doctor].filter(Boolean).join(' · ')}</h1>
          <span className="text-xs text-page-muted">{PLAN_LANG_NAMES[L]}</span>
        </div>
        {phase === 'offline' && <p role="status" className="rounded-lg bg-white/90 p-2 text-sm font-medium text-ink">{pt(L, 'screenOffline')}</p>}
        <div className={`grid grid-cols-1 gap-4 ${cols}`}>
          {state.options.map(o => <ScreenCard key={o.id} o={o} lang={L} chosen={shownChoice === o.id} busy={sending} onChoose={() => void choose(o.id)} />)}
        </div>
        <div className="space-y-1 text-sm text-page-muted" data-plan-terms>
          {state.deposit > 0 && <p>{pt(L, 'deposit', { amount: planMoney(L, state.deposit) })}</p>}
          {state.validUntil && <p className="font-semibold text-page-ink">{pt(L, 'validUntil', { date: planDate(L, state.validUntil) })}</p>}
        </div>
      </div>
    </div>
  )
}

function ScreenCard({ o, lang: L, chosen, busy, onChoose }: { o: ScreenOption; lang: PlanLang; chosen: boolean; busy: boolean; onChoose: () => void }) {
  return (
    <section data-plan-option={o.label} aria-label={o.heading}
      className={`surface-warm flex flex-col gap-3 rounded-2xl border bg-bg-card p-4 ${o.recommends ? 'border-2 border-accent' : 'border-ink-faint/25'} ${chosen ? 'ring-4 ring-accent/40' : ''}`}>
      {o.recommends && <span className="w-fit rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-accent">{o.recommends}</span>}
      <div>
        <h2 className="break-words text-xl font-bold text-heading">{o.heading}</h2>
        {o.subtitle && <p className="break-words text-sm text-ink-soft">{o.subtitle}</p>}
      </div>
      {o.map && <img src={svgPicture(o.map)} alt={pt(L, 'mapOf', { label: o.label })} className="mx-auto w-full max-w-[330px]" data-screen-map />}
      {o.smile && (
        <figure className="mx-auto w-full max-w-[330px]">
          <img src={o.smile} alt={smileText(L).alt.replace('{label}', o.label)} className="w-full rounded-xl" />
          <figcaption className="mt-1 text-xs text-ink-muted">{smileText(L).label}</figcaption>
        </figure>
      )}
      {o.lines.length
        ? <ul className="list-disc space-y-1 pl-5 text-base text-ink">{o.lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
        : <p className="text-sm text-ink-muted">{pt(L, 'noItems')}</p>}
      <div className="mt-auto space-y-1 border-t border-ink-faint/15 pt-3">
        <p className="flex items-baseline justify-between gap-2 text-2xl font-bold text-ink">
          <span className="text-base font-semibold text-ink-soft">{pt(L, 'total')}</span>
          <span className="tabular-nums">{planMoney(L, o.total)}</span>
        </p>
        {o.discount > 0 && <p className="text-xs text-ink-muted">{pt(L, 'discountIncluded', { amount: planMoney(L, o.discount) })}</p>}
        {o.monthly && <p className="text-sm text-ink-soft">{pt(L, 'monthly', { months: o.monthly.months, amount: planMoney(L, o.monthly.amount) })}</p>}
      </div>
      <button type="button" onClick={onChoose} disabled={busy} aria-pressed={chosen}
        className={`min-h-[52px] rounded-xl text-base font-bold disabled:opacity-50 ${chosen ? 'bg-accent text-white' : 'border-2 border-accent text-accent hover:bg-accent/10'}`}
        data-plan-choose>
        {chosen ? <><Check size={18} className="mr-1 inline" />{pt(L, 'chosen')}</> : pt(L, 'chooseThis')}
      </button>
    </section>
  )
}

/** The page, for mobile/main.tsx. `apiUrl`: this web app's clinic address, or null (the page says the code has ended). */
export function renderPlanScreen(apiUrl: string | null): void {
  document.documentElement.dataset.theme = 'contrast'
  // The code stays out of the address bar and the browser's history once read; this tab keeps it, so a reload still works.
  let token = screenTokenOf(location.hash)
  try {
    if (token) sessionStorage.setItem(SCREEN_TOKEN_KEY, token)
    else token = screenTokenOf(sessionStorage.getItem(SCREEN_TOKEN_KEY) ?? '')
  } catch { /* private mode: the link's code only */ }
  if (location.hash) history.replaceState(null, '', location.pathname)
  const fnUrl = apiUrl ? `${apiUrl.replace(/\/+$/, '')}/functions/v1/plan-screen` : null
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <PlanScreenPage fnUrl={fnUrl} token={token} />
    </React.StrictMode>,
  )
}
