/**
 * Step 2 of a plan, the options (docs/PLAN-TREATMENT-PLAN.md 8.3, the board
 * PlanOptions): the options side by side, each with its own live map, its
 * plain-language lines, its total, the monthly amount when the clinic's own
 * instalments are on, and "{doctor} recommends" where the doctor set it.
 *
 * Two ways in from the builder:
 * - "Next · compare options" (mode 'doctor'): the doctor's look at what the
 *   patient will see, with the plan's language, "Show to patient" and the PDF.
 *   Nothing is given to the patient here, so nothing is presented.
 * - "Show to patient" (mode 'patient'): the whole screen, in the PLAN's
 *   language (en, et, ru, lv; decision 4), from the patient dictionary and the
 *   clinic's own patient words, never the app's `t()`. Its language switch
 *   changes the plan's language. "Choose ..." marks the option chosen.
 *
 * What the patient sees holds nothing internal (8.3): no partner, no lab
 * note, no changed-price marker, no other patient, no navigation. It is
 * built from PatientOptionView (shared/plan/patientView), which has no field
 * for any of them. Leaving it ("Back to doctor view") takes a long press and
 * then a code from the doctor's authenticator app (OPEN-QUESTIONS 11: Wivo
 * has no app lock or PIN), so a patient holding the screen cannot wander into
 * the app. The options keep the doctor's order, never by price.
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, FileDown, Loader2, MonitorPlay } from 'lucide-react'
import { chartTeeth, type CaseState } from '@shared/case'
import { PLAN_LANGS, type PlanLang } from '@shared/portal/publicService'
import { PLAN_LANG_NAMES, planDate, planMoney, pt, type PatientOptionView } from '@shared/plan'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import type { PlanLayer } from '../NewJobWizard/case/chartModel'
import { FreshCodeDialog } from '../ui/FreshCodeDialog'
import { verifiedTotp } from '../../lib/mfa'
import { t } from '@/lib/i18n'

export interface PlanOptionsProps {
  mode: 'doctor' | 'patient'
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
  /** The plan's language changed (the patient's view: presented again in it). */
  onLanguage: (lang: PlanLang) => void
  /** Only on the patient's view. */
  onChoose?: (optionId: string) => void
  onBack: () => void
  /** The doctor's view only. */
  onShowToPatient?: () => void
  onPdf?: () => void
  /** The doctor may write: presenting and the PDF. */
  canPresent?: boolean
  /** The doctor's view: on to Visits & payment (release 3). */
  onNext?: () => void
}

export function PlanOptions(p: PlanOptionsProps) {
  return p.mode === 'patient' ? <PatientScreen {...p} /> : <DoctorScreen {...p} />
}

/** The doctor's look at the options, inside the builder. */
function DoctorScreen(p: PlanOptionsProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-plan-compare>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-faint/20 px-4 py-3 sm:px-6">
        <button type="button" onClick={p.onBack} className="flex items-center gap-1.5 text-sm font-medium text-page-muted hover:text-page-ink">
          <ArrowLeft size={15} /> {t('plan.backToPlan')}
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-page-ink">{t('plan.compareTitle')}</h2>
          <p className="text-xs text-page-muted">{t('plan.patientSees')}</p>
        </div>
        <select className="input w-auto text-sm" value={p.lang} disabled={!p.canPresent || p.busy} aria-label={t('plan.patientLanguage')} title={t('plan.patientLanguage')}
          onChange={e => p.onLanguage(e.target.value as PlanLang)}>
          {PLAN_LANGS.map(l => <option key={l} value={l}>{PLAN_LANG_NAMES[l]}</option>)}
        </select>
        {p.canPresent && (
          <>
            <button type="button" onClick={p.onPdf} disabled={p.busy} className="btn-ghost border border-ink-faint/30 text-sm disabled:opacity-50" data-plan-pdf>
              {p.busy ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} {t('plan.makePdf')}
            </button>
            <button type="button" onClick={p.onShowToPatient} disabled={p.busy} className="btn-primary text-sm disabled:opacity-50" data-plan-show>
              <MonitorPlay size={14} /> {t('plan.showToPatient')}
            </button>
          </>
        )}
        {p.onNext && (
          <button type="button" onClick={p.onNext} disabled={p.busy} className="btn-ghost border border-ink-faint/30 text-sm disabled:opacity-50" data-plan-next-visits>
            {t('plan.nextVisits')} <ArrowRight size={14} />
          </button>
        )}
      </header>
      {p.error && <p role="alert" className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:mx-6">{p.error}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-[1600px] rounded-2xl border border-ink-faint/20 bg-bg-card p-4 sm:p-6">
          <OptionsBody {...p} />
        </div>
      </div>
      <footer className="border-t border-ink-faint/20 px-4 py-2 text-center text-xs font-medium text-page-muted sm:px-6">{t('plan.footer')}</footer>
    </div>
  )
}

/** The patient's view: the whole screen, the plan's language, no way into the app but the long press and the code. */
function PatientScreen(p: PlanOptionsProps) {
  const [asking, setAsking] = useState(false)

  // No navigation: Escape and the app's shortcuts stop here while the patient holds the screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement
      if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey || e.altKey) && !typing) || e.key === 'F5') {
        e.stopPropagation()
        if (e.key !== 'Escape') e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const leave = async () => {
    // A project without the second factor has no code to ask (the database refuses plans to it anyway).
    let factor: string | null = 'unknown'
    try { factor = await verifiedTotp() } catch { /* ask anyway: the dialog says what failed */ }
    if (factor) setAsking(true)
    else p.onBack()
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={pt(p.lang, 'yourOptions')} lang={p.lang} data-plan-patient
      className="theme-page fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-bg">
      <div className="flex flex-wrap items-center justify-end gap-1 px-4 pt-3 sm:px-8" role="group" aria-label={pt(p.lang, 'language')}>
        {PLAN_LANGS.map(l => (
          <button key={l} type="button" lang={l} aria-pressed={l === p.lang} disabled={p.busy} onClick={() => l !== p.lang && p.onLanguage(l)}
            className={`min-h-[40px] rounded-lg border px-3 text-sm font-semibold disabled:opacity-50 ${l === p.lang ? 'border-accent bg-accent text-white' : 'border-ink-faint/30 text-page-ink hover:bg-bg-sidebar'}`}>
            {PLAN_LANG_NAMES[l]}
          </button>
        ))}
      </div>
      {p.error && <p role="alert" className="mx-4 mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 sm:mx-8">{p.error}</p>}
      <main className="flex-1 px-4 pb-4 sm:px-8">
        <OptionsBody {...p} />
      </main>
      <div className="flex justify-start px-4 pb-3 sm:px-8">
        <HoldButton onHeld={() => void leave()} label={t('plan.backToDoctor')} hint={t('plan.holdToLeave')} />
      </div>
      {asking && (
        <FreshCodeDialog title={t('plan.leaveTitle')} explanation={t('plan.leaveExplain')} confirmLabel={t('plan.leaveConfirm')}
          onConfirmed={async () => p.onBack()} onClose={() => setAsking(false)} />
      )}
    </div>
  )
}

/** What the patient reads: the heading, the option cards in the doctor's order, the deposit and the validity. */
function OptionsBody(p: PlanOptionsProps) {
  const L = p.lang
  const first = p.patientName.trim().split(/\s+/)[0] ?? ''
  const doctor = p.doctorName?.trim() ? pt(L, 'doctor', { name: p.doctorName.trim() }) : null
  const cols = p.views.length >= 4 ? 'lg:grid-cols-4' : p.views.length === 3 ? 'lg:grid-cols-3' : p.views.length === 2 ? 'md:grid-cols-2' : ''
  return (
    <div lang={L} className="space-y-5" data-plan-options>
      <div>
        <h1 className="text-2xl font-bold text-page-ink sm:text-3xl">{[pt(L, 'yourOptions'), doctor].filter(Boolean).join(' · ')}</h1>
        {first && <p className="mt-1 text-base text-page-muted">{pt(L, p.views.length > 1 ? 'greetingMany' : 'greetingOne', { name: first })}</p>}
      </div>
      <div className={`grid grid-cols-1 gap-4 ${cols}`}>
        {p.views.map((v, i) => (
          <OptionCard key={v.id} view={v} lang={L} layer={p.layers[i]} today={p.today} toothChart={p.toothChart}
            chosen={p.chosenId === v.id} onChoose={p.mode === 'patient' && p.onChoose ? () => p.onChoose!(v.id) : undefined} busy={p.busy} />
        ))}
      </div>
      <div className="space-y-1 text-sm text-page-muted" data-plan-terms>
        {p.deposit > 0 && <p>{pt(L, 'deposit', { amount: planMoney(L, p.deposit) })}</p>}
        {p.validUntil && <p className="font-semibold text-page-ink">{pt(L, 'validUntil', { date: planDate(L, p.validUntil) })}</p>}
      </div>
    </div>
  )
}

function OptionCard({ view: v, lang: L, layer, today, toothChart, chosen, onChoose, busy }: {
  view: PatientOptionView
  lang: PlanLang
  layer: PlanLayer | undefined
  today: { kase: CaseState; colors: Map<string, string> }
  toothChart: 28 | 32
  chosen: boolean
  onChoose?: () => void
  busy?: boolean
}) {
  const chart = chartTeeth(toothChart, { items: [...today.kase.items, ...(layer?.kase.items ?? [])], missing: today.kase.missing })
  return (
    <section data-plan-option={v.label} aria-label={v.heading}
      className={`flex flex-col gap-3 rounded-2xl border bg-bg-card p-4 ${v.recommends ? 'border-2 border-accent' : 'border-ink-faint/25'} ${chosen ? 'ring-4 ring-accent/40' : ''}`}>
      <div className="min-h-[1.5rem]">
        {v.recommends && <span className="inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-accent" data-plan-recommends>{v.recommends}</span>}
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
      {v.lines.length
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
          className={`min-h-[52px] rounded-xl text-base font-bold disabled:opacity-50 ${chosen ? 'bg-accent text-white' : 'border-2 border-accent text-accent hover:bg-accent/10'}`}>
          {chosen ? <><Check size={18} className="mr-1 inline" />{pt(L, 'chosen')}</> : pt(L, 'choose', { label: v.label })}
        </button>
      ) : chosen && (
        <p className="flex items-center gap-1 text-sm font-semibold text-accent"><Check size={15} /> {pt(L, 'chosen')}</p>
      )}
    </section>
  )
}

/** A button that acts only after being held (a long press), with the mouse, a finger or the keyboard. */
function HoldButton({ onHeld, label, hint, ms = 1500 }: { onHeld: () => void; label: string; hint: string; ms?: number }) {
  const timer = useRef<number | null>(null)
  const [holding, setHolding] = useState(false)
  const stop = () => {
    setHolding(false)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  const start = () => {
    stop()
    setHolding(true)
    timer.current = window.setTimeout(() => { timer.current = null; setHolding(false); onHeld() }, ms)
  }
  useEffect(() => stop, [])
  return (
    <button type="button" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start() } }}
      onKeyUp={stop} onContextMenu={e => e.preventDefault()} title={hint} aria-label={`${label} (${hint})`} data-plan-back
      className={`relative overflow-hidden rounded-lg border border-ink-faint/30 px-3 py-2 text-xs font-medium text-page-muted select-none ${holding ? 'bg-bg-sidebar' : ''}`}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-accent/20"
        style={{ width: holding ? '100%' : '0%', transition: holding ? `width ${ms}ms linear` : 'none' }} />
      <span className="relative">{label}</span>
    </button>
  )
}

