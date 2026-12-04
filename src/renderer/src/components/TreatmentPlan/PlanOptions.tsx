/**
 * Step 2 of a plan, the options (docs/PLAN-TREATMENT-PLAN.md 8.3, the board
 * PlanOptions; test feedback A1, 2026-12-04): the options side by side, each
 * with its own live map, its plain-language lines, its total, the monthly
 * amount when the clinic's own instalments are on, and "{doctor} recommends"
 * where the doctor set it.
 *
 * Three ways to show them:
 * - 'doctor' ("Next · compare options"): the doctor's look at what the
 *   patient will see, inside the builder, with the plan's language, "Show to
 *   patient" and the PDF. Nothing is given to the patient here.
 * - 'present' ("Show to patient", the default): the whole screen, the
 *   patient's words in the plan's language, with the doctor beside the
 *   patient. Plain, visible buttons: "Back to plan", "Choose this option",
 *   then "Continue · visits & payment". Quick tweaks on each card (material,
 *   shade, remove an item, the discount within the clinic's maximum) change
 *   the totals at once. No lock.
 * - 'kiosk' ("Hand the tablet to the patient"): the only locked mode. No
 *   doctor control and no way to another patient; the patient may choose an
 *   option and change the language. "Doctor" asks for the person's 4-digit
 *   PIN (Settings -> Security, sql/192) or, instead, their account password.
 *
 * What the patient sees holds nothing internal (8.3): no partner, no lab
 * note, no changed-price marker, no other patient. It is built from
 * PatientOptionView (shared/plan/patientView), which has no field for any of
 * them; the tweak controls are the doctor's and show only in 'present', and
 * only the material's and shade's own names. The options keep the doctor's
 * order, never by price.
 */
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, FileDown, Loader2, Lock, MonitorPlay, SlidersHorizontal, Tablet, Trash2, UserRound, X } from 'lucide-react'
import { chartTeeth, type CaseState } from '@shared/case'
import { PLAN_LANGS, type PlanLang, type PublicService } from '@shared/portal/publicService'
import { PLAN_LANG_NAMES, clampDiscountPct, patientDoctor, planDate, planMoney, pt, type PatientOptionView, type PlanSettings } from '@shared/plan'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import type { PlanLayer } from '../NewJobWizard/case/chartModel'
import { VITA_SHADES } from '@/config/vita'
import { checkMyPin, checkMyPassword, PIN_RE } from '../../lib/kioskPin'
import { repriced, withMaterial, type ItemDraft, type OptionDraft } from './planDraft'
import { t } from '@/lib/i18n'

/** The doctor's quick tweaks in Present mode. */
export interface PlanTweaks {
  /** The draft's options, in the views' order. */
  options: readonly OptionDraft[]
  services: ReadonlyMap<string, PublicService>
  settings: Pick<PlanSettings, 'planDiscountMaxPct'>
  onItem: (optionId: string, itemId: string, fn: (i: ItemDraft) => ItemDraft) => void
  onRemoveItem: (optionId: string, itemId: string) => void
  onDiscount: (optionId: string, pct: number | null) => void
}

export interface PlanOptionsProps {
  mode: 'doctor' | 'present' | 'kiosk'
  lang: PlanLang
  views: readonly PatientOptionView[]
  /** Each option's plan layer for its live map, in the views' order. */
  layers: readonly PlanLayer[]
  /** Today's mouth under every option's plan. */
  today: { kase: CaseState; colors: Map<string, string> }
  toothChart: 28 | 32
  patientName: string
  doctorName: string | null
  deposit: number
  validUntil: string | null
  chosenId: string | null
  busy?: boolean
  error?: string | null
  /** The plan's language changed (present and kiosk: presented again in it). */
  onLanguage: (lang: PlanLang) => void
  /** Present and kiosk. */
  onChoose?: (optionId: string) => void
  /** Doctor and present: back to the builder, on this option. */
  onBack: (optionId?: string) => void
  /** The doctor's view only. */
  onShowToPatient?: () => void
  onPdf?: () => void
  /** The doctor may write: presenting, the PDF, the tweaks. */
  canPresent?: boolean
  /** Doctor and present: on to Visits & payment, on the chosen option. */
  onNext?: () => void
  /** Present: the tweaks on the cards. */
  tweaks?: PlanTweaks
  /** Present: "Hand the tablet to the patient". */
  onKiosk?: () => void
  /** Kiosk: the PIN or the password was right. */
  onUnlock?: () => void
}

export function PlanOptions(p: PlanOptionsProps) {
  if (p.mode === 'doctor') return <DoctorScreen {...p} />
  return <PatientScreen {...p} />
}

/** A plain button for the page background (Contrast: light on navy). */
const ON_PAGE = 'btn-on-page disabled:opacity-50 disabled:cursor-not-allowed'

/** The doctor's look at the options, inside the builder. */
function DoctorScreen(p: PlanOptionsProps) {
  const why = p.busy ? t('plan.busyWait') : undefined
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-plan-compare>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-page-muted/30 px-4 py-3 sm:px-6">
        <button type="button" onClick={() => p.onBack()} className="flex items-center gap-1.5 text-sm font-medium text-page-muted hover:text-page-ink">
          <ArrowLeft size={15} /> {t('plan.backToPlan')}
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-page-ink">{t('plan.compareTitle')}</h2>
          <p className="text-xs text-page-muted">{t('plan.patientSees')}</p>
        </div>
        <select className="input w-auto text-sm" value={p.lang} disabled={!p.canPresent || p.busy} aria-label={t('plan.patientLanguage')}
          title={!p.canPresent ? t('plan.readOnlyWhy') : t('plan.patientLanguage')}
          onChange={e => p.onLanguage(e.target.value as PlanLang)}>
          {PLAN_LANGS.map(l => <option key={l} value={l}>{PLAN_LANG_NAMES[l]}</option>)}
        </select>
        {p.canPresent && (
          <>
            <button type="button" onClick={p.onPdf} disabled={p.busy} title={why} className={ON_PAGE} data-plan-pdf>
              {p.busy ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} {t('plan.makePdf')}
            </button>
            <button type="button" onClick={p.onShowToPatient} disabled={p.busy} title={why} className="btn-primary text-sm disabled:opacity-50" data-plan-show>
              <MonitorPlay size={14} /> {t('plan.showToPatient')}
            </button>
          </>
        )}
        {p.onNext && (
          <button type="button" onClick={p.onNext} disabled={p.busy} title={why} className={ON_PAGE} data-plan-next-visits>
            {t('plan.nextVisits')} <ArrowRight size={14} />
          </button>
        )}
      </header>
      {p.error && <p role="alert" className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:mx-6">{p.error}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-[1600px] rounded-2xl border border-ink-faint/20 bg-bg-card p-4 sm:p-6">
          <OptionsBody {...p} onCard />
        </div>
      </div>
      <footer className="border-t border-page-muted/30 px-4 py-2 text-center text-xs font-medium text-page-muted sm:px-6">{t('plan.footer')}</footer>
    </div>
  )
}

/** Present mode and kiosk mode: the whole screen, the plan's language. */
function PatientScreen(p: PlanOptionsProps) {
  const kiosk = p.mode === 'kiosk'
  const [unlocking, setUnlocking] = useState(false)
  // The option the doctor last worked on: "Back to plan" opens the builder there.
  const [focus, setFocus] = useState<string | null>(p.chosenId)
  useEffect(() => { if (p.chosenId) setFocus(p.chosenId) }, [p.chosenId])

  // Kiosk: no navigation. Escape and the app's shortcuts stop here while the patient holds the tablet.
  useEffect(() => {
    if (!kiosk) return
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement
      if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey || e.altKey) && !typing) || e.key === 'F5') {
        e.stopPropagation()
        if (e.key !== 'Escape') e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [kiosk])

  const choose = (id: string) => { setFocus(id); p.onChoose?.(id) }

  return (
    <div role="dialog" aria-modal="true" aria-label={pt(p.lang, 'yourOptions')} lang={p.lang} data-plan-patient data-plan-mode={p.mode}
      className="theme-page plan-page fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-bg">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-8">
        {!kiosk && (
          <button type="button" onClick={() => p.onBack(focus ?? undefined)} disabled={p.busy} className={ON_PAGE} data-plan-back>
            <ArrowLeft size={15} /> {t('plan.backToPlan')}
          </button>
        )}
        <div className="flex-1" />
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={pt(p.lang, 'language')}>
          {PLAN_LANGS.map(l => (
            <button key={l} type="button" lang={l} aria-pressed={l === p.lang} disabled={p.busy} onClick={() => l !== p.lang && p.onLanguage(l)}
              className={l === p.lang
                ? 'min-h-[40px] rounded-lg bg-accent px-3 text-sm font-semibold text-white disabled:opacity-50'
                : `${ON_PAGE} min-h-[40px] font-semibold`}>
              {PLAN_LANG_NAMES[l]}
            </button>
          ))}
        </div>
        {!kiosk && p.onKiosk && (
          <button type="button" onClick={p.onKiosk} disabled={p.busy} className={ON_PAGE} data-plan-kiosk>
            <Tablet size={15} /> {t('plan.handTablet')}
          </button>
        )}
        {kiosk && (
          <button type="button" onClick={() => setUnlocking(true)} className={`${ON_PAGE} min-h-[40px] font-semibold`} data-plan-doctor>
            <UserRound size={15} /> {t('plan.kioskDoctor')}
          </button>
        )}
      </div>
      {p.error && <p role="alert" className="mx-4 mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:mx-8">{p.error}</p>}
      <main className="flex-1 px-4 pb-4 pt-3 sm:px-8">
        <OptionsBody {...p} onChoose={p.onChoose ? choose : undefined} tweaks={kiosk ? undefined : p.tweaks} onFocus={setFocus} />
      </main>
      {!kiosk && p.onNext && (
        <div className="sticky bottom-0 flex justify-end border-t border-page-muted/30 bg-bg px-4 py-3 sm:px-8">
          <button type="button" onClick={p.onNext} disabled={p.busy || !p.chosenId} title={p.chosenId ? undefined : t('plan.chooseFirst')}
            className="btn-primary min-h-[48px] px-5 text-base disabled:opacity-50" data-plan-continue>
            {t('plan.continueVisits')} <ArrowRight size={16} />
          </button>
        </div>
      )}
      {unlocking && <UnlockDialog onClose={() => setUnlocking(false)} onUnlocked={() => { setUnlocking(false); p.onUnlock?.() }} />}
    </div>
  )
}

/** What the patient reads: the heading, the option cards in the doctor's order, the deposit and the validity. */
function OptionsBody(p: PlanOptionsProps & { onCard?: boolean; onFocus?: (id: string) => void }) {
  const L = p.lang
  const first = p.patientName.trim().split(/\s+/)[0] ?? ''
  const doctor = p.doctorName?.trim() ? patientDoctor(L, p.doctorName) : null
  const cols = p.views.length >= 4 ? 'lg:grid-cols-4' : p.views.length === 3 ? 'lg:grid-cols-3' : p.views.length === 2 ? 'md:grid-cols-2' : ''
  // On the page (present, kiosk) the heading and terms use the page's colours; inside the doctor's card, the card's.
  const ink = p.onCard ? 'text-ink' : 'text-page-ink'
  const muted = p.onCard ? 'text-ink-muted' : 'text-page-muted'
  return (
    <div lang={L} className="space-y-5" data-plan-options>
      <div>
        <h1 className={`text-2xl font-bold sm:text-3xl ${ink}`}>{[pt(L, 'yourOptions'), doctor].filter(Boolean).join(' · ')}</h1>
        {first && <p className={`mt-1 text-base ${muted}`}>{pt(L, p.views.length > 1 ? 'greetingMany' : 'greetingOne', { name: first })}</p>}
      </div>
      <div className={`grid grid-cols-1 gap-4 ${cols}`}>
        {p.views.map((v, i) => (
          <OptionCard key={v.id} view={v} lang={L} layer={p.layers[i]} today={p.today} toothChart={p.toothChart}
            chosen={p.chosenId === v.id} onChoose={p.mode !== 'doctor' && p.onChoose ? () => p.onChoose!(v.id) : undefined} busy={p.busy}
            tweaks={p.tweaks} option={p.tweaks?.options.find(o => o.id === v.id)} onFocus={() => p.onFocus?.(v.id)} />
        ))}
      </div>
      <div className={`space-y-1 text-sm ${muted}`} data-plan-terms>
        {p.deposit > 0 && <p>{pt(L, 'deposit', { amount: planMoney(L, p.deposit) })}</p>}
        {p.validUntil && <p className={`font-semibold ${ink}`}>{pt(L, 'validUntil', { date: planDate(L, p.validUntil) })}</p>}
      </div>
    </div>
  )
}

function OptionCard({ view: v, lang: L, layer, today, toothChart, chosen, onChoose, busy, tweaks, option, onFocus }: {
  view: PatientOptionView
  lang: PlanLang
  layer: PlanLayer | undefined
  today: { kase: CaseState; colors: Map<string, string> }
  toothChart: 28 | 32
  chosen: boolean
  onChoose?: () => void
  busy?: boolean
  tweaks?: PlanTweaks
  option?: OptionDraft
  onFocus: () => void
}) {
  const [adjusting, setAdjusting] = useState(false)
  const chart = chartTeeth(toothChart, { items: [...today.kase.items, ...(layer?.kase.items ?? [])], missing: today.kase.missing })
  return (
    <section data-plan-option={v.label} aria-label={v.heading}
      className={`flex flex-col gap-3 rounded-2xl border bg-bg-card p-4 ${v.recommends ? 'border-2 border-accent' : 'border-ink-faint/25'} ${chosen ? 'ring-4 ring-accent/40' : ''}`}>
      <div className="flex min-h-[1.5rem] items-start justify-between gap-2">
        {v.recommends ? <span className="inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-accent" data-plan-recommends>{v.recommends}</span> : <span />}
        {tweaks && option && (
          <button type="button" onClick={() => { setAdjusting(a => !a); onFocus() }} aria-expanded={adjusting}
            className="btn-ghost border border-ink-faint/30 px-2 py-1 text-xs" data-plan-adjust>
            {adjusting ? <X size={13} /> : <SlidersHorizontal size={13} />} {adjusting ? t('plan.done') : t('plan.adjust')}
          </button>
        )}
      </div>
      <div>
        <h2 className="break-words text-xl font-bold text-ink">{v.heading}</h2>
        {v.subtitle && <p className="break-words text-sm text-ink-soft">{v.subtitle}</p>}
      </div>
      <div className="mx-auto w-full max-w-[330px]" aria-label={pt(L, 'mapOf', { label: v.label })}>
        <CaseChart kase={today.kase} colors={today.colors} selection={[]} anchor={null} activeId={null} mirror={false} chart={chart}
          minWidth={240} noGroupLegend readOnly plan={layer ?? null} sides={{ right: pt(L, 'right'), left: pt(L, 'left') }}
          onTooth={() => {}} onSweep={() => {}} onMenu={() => {}} />
      </div>
      {adjusting && tweaks && option
        ? <OptionTweaks option={option} tweaks={tweaks} busy={busy} lang={L} />
        : v.lines.length
          ? <ul className="list-disc space-y-1 pl-5 text-base text-ink">{v.lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
          : <p className="text-sm text-ink-muted">{pt(L, 'noItems')}</p>}
      <div className="mt-auto space-y-1 border-t border-ink-faint/15 pt-3">
        <p className="flex items-baseline justify-between gap-2 text-2xl font-bold text-ink">
          <span className="text-base font-semibold text-ink-soft">{pt(L, 'total')}</span>
          <span className="tabular-nums" data-plan-total>{planMoney(L, v.total)}</span>
        </p>
        {v.discount > 0 && <p className="text-xs text-ink-muted">{pt(L, 'discountIncluded', { amount: planMoney(L, v.discount) })}</p>}
        {v.monthly && <p className="text-sm text-ink-soft" data-plan-monthly>{pt(L, 'monthly', { months: v.monthly.months, amount: planMoney(L, v.monthly.amount) })}</p>}
      </div>
      {onChoose ? (
        <button type="button" onClick={onChoose} disabled={busy} aria-pressed={chosen}
          className={`min-h-[52px] rounded-xl text-base font-bold disabled:opacity-50 ${chosen ? 'bg-accent text-white' : 'border-2 border-accent text-accent hover:bg-accent/10'}`}
          data-plan-choose>
          {chosen ? <><Check size={18} className="mr-1 inline" />{pt(L, 'chosen')}</> : pt(L, 'chooseThis')}
        </button>
      ) : chosen && (
        <p className="flex items-center gap-1 text-sm font-semibold text-accent"><Check size={15} /> {pt(L, 'chosen')}</p>
      )}
    </section>
  )
}

/** The doctor's quick tweaks on one option: material, shade or "decide later", remove, the discount. */
function OptionTweaks({ option, tweaks, busy, lang }: { option: OptionDraft; tweaks: PlanTweaks; busy?: boolean; lang: PlanLang }) {
  // The patient may be looking: the patient's words in the plan's language, never the clinic's own names or a partner.
  const max = tweaks.settings.planDiscountMaxPct
  return (
    <div className="space-y-3" data-plan-tweaks>
      {option.items.map(i => {
        const s = tweaks.services.get(i.service_id)
        const materials = (s?.raviplaan?.materjalid ?? []).filter(m => !m.arhiivis || m.key === i.material_key)
        const material = materials.find(m => m.key === i.material_key)
        const set = (fn: (x: ItemDraft) => ItemDraft) => tweaks.onItem(option.id, i.id, fn)
        return (
          <div key={i.id} className="space-y-1.5 rounded-lg border border-ink-faint/20 p-2" data-plan-tweak-item>
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 break-words text-sm font-semibold text-ink">
                {i.names[lang] ?? i.names.nimi ?? s?.nimi}{i.teeth.length > 0 && <span className="font-normal text-ink-muted"> · {i.teeth.join(', ')}</span>}
              </p>
              <button type="button" disabled={busy} onClick={() => tweaks.onRemoveItem(option.id, i.id)} aria-label={t('plan.removeItem')} title={t('plan.removeItem')}
                className="shrink-0 rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-50">
                <Trash2 size={14} />
              </button>
            </div>
            {materials.length > 0 && (
              <select className="input w-full py-1 text-sm" value={i.material_key ?? ''} disabled={busy} aria-label={t('plan.material')}
                onChange={e => set(x => withMaterial(x, s, e.target.value || null))}>
                <option value="">{t('plan.noMaterial')}</option>
                {materials.map(m => <option key={m.key} value={m.key}>{m.nimed?.[lang] ?? m.nimi}</option>)}
              </select>
            )}
            {material?.toon && (
              <select className="input w-full py-1 text-sm" disabled={busy} aria-label={t('caseEditor.shade')}
                value={i.shade_later ? '__later' : i.shade ?? ''}
                onChange={e => {
                  const v = e.target.value
                  set(x => repriced(v === '__later' ? { ...x, shade: null, shade_later: true } : { ...x, shade: v || null, shade_later: false }, s))
                }}>
                <option value="">{t('caseEditor.shade')}</option>
                <option value="__later">{t('plan.shadeLater')}</option>
                {VITA_SHADES.map(v => <option key={v.code} value={v.code}>{v.code}</option>)}
              </select>
            )}
          </div>
        )
      })}
      {max > 0 && (
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          {t('plan.packageDiscount')}
          <input type="number" min={0} max={max} step="0.5" disabled={busy} className="input w-20 py-1 text-sm"
            value={option.discount_pct ?? ''} aria-label={t('plan.packageDiscountPct')} title={t('plan.discountMax', { n: max })}
            onChange={e => tweaks.onDiscount(option.id, e.target.value === '' ? null : clampDiscountPct(Number(e.target.value), { planDiscountMaxPct: max }))} />
          %
        </label>
      )}
    </div>
  )
}

/** Leaving kiosk mode: the person's 4-digit PIN, or their account password instead. */
function UnlockDialog({ onClose, onUnlocked }: { onClose: () => void; onUnlocked: () => void }) {
  const [withPassword, setWithPassword] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    try {
      if (withPassword) {
        if (await checkMyPassword(value)) { onUnlocked(); return }
        setError(t('security.wrongPassword'))
      } else {
        const r = await checkMyPin(value)
        if (r.ok) { onUnlocked(); return }
        if (r.reason === 'wrong') setError(t('kioskPin.wrong', { n: r.left }))
        else if (r.reason === 'locked') setError(t('kioskPin.locked'))
        else if (r.reason === 'no_pin' || r.reason === 'missing') { setWithPassword(true); setError(t('kioskPin.usePassword')) }
        else setError(t('kioskPin.checkFailed'))
      }
      setValue('')
    } finally {
      setBusy(false)
    }
  }
  // Four digits are enough: no extra tap.
  useEffect(() => { if (!withPassword && PIN_RE.test(value)) void submit() }, [value, withPassword]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div role="alertdialog" aria-modal="true" aria-label={t('plan.kioskDoctor')} className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4">
      <form onSubmit={submit} className="w-full max-w-xs space-y-3 rounded-2xl bg-bg-card p-5 shadow-xl" data-plan-unlock>
        <div className="flex items-center gap-2">
          <Lock size={16} className="text-accent" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink">{t('kioskPin.unlockTitle')}</h2>
        </div>
        <p className="text-xs text-ink-muted">{withPassword ? t('kioskPin.passwordHelp') : t('kioskPin.pinHelp')}</p>
        {withPassword ? (
          <input type="password" autoFocus autoComplete="current-password" value={value} onChange={e => setValue(e.target.value)}
            className="input w-full" aria-label={t('kioskPin.password')} />
        ) : (
          <input type="password" inputMode="numeric" autoFocus autoComplete="off" maxLength={4} value={value}
            onChange={e => setValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="input w-full text-center font-mono text-2xl tracking-[0.6em]" aria-label={t('kioskPin.pin')} />
        )}
        {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="text-xs font-semibold text-accent underline" onClick={() => { setWithPassword(w => !w); setValue(''); setError(null) }}>
            {withPassword ? t('kioskPin.usePin') : t('kioskPin.usePasswordLink')}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost border border-ink-faint/30 text-sm">{t('security.cancel')}</button>
            {withPassword && (
              <button type="submit" disabled={busy || !value} className="btn-primary text-sm disabled:opacity-50">
                {busy && <Loader2 size={13} className="animate-spin" />} {t('security.continue')}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
