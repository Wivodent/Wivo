/**
 * Settings -> Patient price list -> one service (Kevin's test feedback B,
 * 2026-12-04). One place for each fact, in this order:
 *
 *   0. Where it is used: the treatment plan builder, the website.
 *   1. What it is: the patient's words per language (ET / EN / RU / LV).
 *   2. Price: ONE price per treatment, tooth, implant or span unit, with its
 *      materials, frameworks (bars), volume prices and add-ons.
 *   3. Visits, in one table: visit 1 is the visit booked online.
 *   4. When it becomes lab work: Add Job's kind, the work type, the map.
 *   5. Website (collapsed): the calculator's limit, the proof asked, booking.
 *
 * and beside it "Before saving", "In a treatment plan" and "On the website".
 * Every change goes through `inStep` (serviceEditorModel.ts), which keeps the
 * older copies of each fact equal for older builds and the website.
 *
 * Wivo is not a medical device: nothing here suggests a visit, a wait or a
 * treatment. The clinic enters its own; the previews only add them up.
 */
import { useId, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Minus, Plus, Trash2 } from 'lucide-react'
import {
  PLAN_MARKS, WAIT_UNITS, waitInDays,
  type PlanFramework, type PlanLang, type PlanMark, type PlanMaterial, type PlanNames, type PlanUnitKind,
  type PublicAddOn, type PublicConfirmation, type PublicPlanStep, type PublicPriceTier, type PublicService,
  type PublicServicePlan, type WaitUnit,
} from '@shared/portal/publicService'
import { publicPlanSummary, publicPriceRange, totalDays, type PublishIssue } from '@shared/portal/publicQuote'
import { RESTORATIONS, restorationLabel, type Restoration } from '@shared/case'
import { patientLangsOf, planMoney } from '@shared/plan'
import { translate, type MessageKey } from '@shared/i18n'
import { useLicense } from '../../hooks/useLicense'
import { useSettings, usePlanSettings, useVisitTypes, useWorkTypes } from '../../stores/useSettings'
import { usePartnerOrgs } from '../../hooks/usePartners'
import { t, lang as uiLang } from '@/lib/i18n'
import { MARK_LABEL, NamesFields, UNIT_KIND_LABEL } from './PlanPriceEditor'
import {
  COUNTED_UNITS, EDITOR_LANGS, editorChecks, inStep, jobVisitOf, langsWithoutName, payShares, paySum,
  planOf, planPreview, priceOf, restOnLast, roughTime, setPayShare, setWord, unitOf, unitsFor, wordsOf,
  type EditorCheck, type WordField,
} from './serviceEditorModel'

/** The website preview is in the website's language (Estonian), as the edge function serves it. */
const PORTAL_LANG = 'et'

/** The app's language as a plan language (money formatting). */
const MONEY_LANG: PlanLang = uiLang === 'ru' ? 'ru' : uiLang === 'en' ? 'en' : 'et'
const money = (n: number) => planMoney(MONEY_LANG, n)

export const ISSUE_KEY: Record<PublishIssue, MessageKey> = {
  no_id: 'serviceEditor.issueNoId',
  no_name: 'serviceEditor.issueNoName',
  no_price: 'serviceEditor.issueNoPrice',
  range_inverted: 'serviceEditor.issueRangeInverted',
  no_length: 'serviceEditor.issueNoLength',
  bookable_missing: 'serviceEditor.issueBookableMissing',
}
/** A publish issue in the app's language (A6: the reason, not "1 issue"). */
export const issueText = (code: PublishIssue): string => t(ISSUE_KEY[code])

const unitLabel = (k: PlanUnitKind): string =>
  k === 'item' ? t('serviceEditor.unitTreatment') : k === 'bridge' ? t('serviceEditor.unitSpan') : UNIT_KIND_LABEL(k)

const WAIT_UNIT_KEY: Record<WaitUnit, MessageKey> = {
  hours: 'serviceEditor.unitHours', days: 'serviceEditor.unitDays', weeks: 'serviceEditor.unitWeeks', months: 'serviceEditor.unitMonths',
}

const FRAME_UNIT_KEY: Record<PlanFramework['yhik'], MessageKey> = {
  bar: 'serviceEditor.perBar', implant: 'serviceEditor.perImplant', span: 'serviceEditor.perSpan',
}

const CONFIRM_KEY: Record<PublicConfirmation, MessageKey> = {
  puudub: 'serviceEditor.confirmNone', kood: 'serviceEditor.confirmCode', 'smart-id': 'serviceEditor.confirmSmartId',
}

const STYLE_KEY: Record<NonNullable<PublicServicePlan['kaardiStiil']>, MessageKey> = {
  restoration: 'serviceEditor.styleRestoration', implant: 'serviceEditor.styleImplant', bridge: 'serviceEditor.styleBridge',
}

/** Colours a new visit type may get, the first one not taken. */
const NEW_TYPE_HEX = ['#0EA5E9', '#A855F7', '#F97316', '#22C55E', '#E11D48', '#14B8A6', '#EAB308', '#6366F1']

const num = (v: string): number => {
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}
const optNum = (v: string): number | undefined => (v.trim() === '' ? undefined : num(v))

/** "Visits: 4 · about 4 months", in the app's language. */
export function totalTimeText(samm: readonly PublicPlanStep[]): string {
  const visits = Math.max(samm.length, 1)
  const r = roughTime(totalDays([...samm]))
  const time = r.unit === 'none' ? t('serviceEditor.timeOneVisit')
    : r.unit === 'day' ? t('serviceEditor.aboutDay')
    : r.unit === 'days' ? t('serviceEditor.aboutDays', { n: r.n })
    : r.unit === 'weeks' ? t('serviceEditor.aboutWeeks', { n: r.n })
    : t('serviceEditor.aboutMonths', { n: r.n })
  return `${t('serviceEditor.visitsN', { n: visits })} · ${time}`
}

/** Today as 'YYYY-MM-DD' (the plan preview's example start; no date is shown). */
const today = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function ServiceEditor({ teenus, onPatch, defLang }: {
  teenus: PublicService
  onPatch: (patch: Partial<PublicService>) => void
  /** The clinic's language: its words are the top-level ones older builds and the website read. */
  defLang: PlanLang
}) {
  const uid = useId()
  const fid = (name: string) => `${uid}-${name}`
  // The plan-only parts (in plans, the lab's side, the plan preview) show only with the treatment_plans module.
  const plansOn = useLicense().moduleOn('treatment_plans')
  const [tab, setTab] = useState<PlanLang>(defLang)
  const [websiteOpen, setWebsiteOpen] = useState(false)

  const patch = (p: Partial<PublicService>) => onPatch(inStep({ ...teenus, ...p }, defLang))
  const patchPlan = (p: Partial<PublicServicePlan>) => patch({ raviplaan: { ...planOf(teenus), ...p } })
  const patchCalc = (p: Partial<NonNullable<PublicService['kalkulaator']>>) =>
    patch({ kalkulaator: { hambaHind: priceOf(teenus) ?? 0, ...(teenus.kalkulaator ?? {}), ...p } })

  // Q44, change 3: a missing name is flagged only in the clinic's own and its patients' languages.
  const patientLangs = patientLangsOf(usePlanSettings(), defLang)
  const checks = editorChecks(teenus, defLang, patientLangs)

  /** Brings a field into view: its language tab or the website part opened first. */
  const goTo = (id: string, opts: { lang?: PlanLang; website?: boolean } = {}) => {
    if (opts.lang) setTab(opts.lang)
    if (opts.website) setWebsiteOpen(true)
    setTimeout(() => {
      const el = document.getElementById(fid(id))
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el?.focus()
    }, 0)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]" data-service-editor>
      <div className="min-w-0 space-y-3">
        <WhereSection teenus={teenus} fid={fid} plansOn={plansOn} onPlan={on => patchPlan({ pakutav: on })} onWebsite={on => patch({ avalik: on })} />
        <WhatSection teenus={teenus} defLang={defLang} patientLangs={patientLangs} tab={tab} setTab={setTab} fid={fid}
          onWord={(l, f, v) => patch(setWord(teenus, l, defLang, f, v))} />
        <PriceSection teenus={teenus} fid={fid} patch={patch} patchPlan={patchPlan} patchCalc={patchCalc} />
        <VisitsSection teenus={teenus} fid={fid} patch={patch} />
        {plansOn && <LabSection teenus={teenus} fid={fid} patchPlan={patchPlan} />}
        <WebsiteSection teenus={teenus} fid={fid} open={websiteOpen} setOpen={setWebsiteOpen} patch={patch} patchCalc={patchCalc} />
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4 self-start" data-service-aside>
        <ChecksPanel teenus={teenus} checks={checks} defLang={defLang} goTo={goTo} patch={patch} />
        {plansOn && <PlanPreviewPanel teenus={teenus} />}
        {teenus.avalik && <WebsitePreviewPanel teenus={teenus} />}
      </aside>
    </div>
  )
}

// ── Layout ───────────────────────────────────────────────────────────────────

function Block({ name, title, help, children }: { name: string; title: string; help?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-faint/20 bg-bg-card p-3 space-y-2.5" data-section={name}>
      <div>
        <p className="text-xs font-semibold text-ink">{title}</p>
        {help && <p className="text-[11px] text-ink-faint leading-relaxed mt-0.5">{help}</p>}
      </div>
      {children}
    </div>
  )
}

function Switch({ id, on, label, help, onChange }: { id: string; on: boolean; label: string; help: string; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-xs text-ink-soft cursor-pointer">
      <input id={id} type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} className="mt-0.5" />
      <span>
        <span className="font-medium text-ink">{label}</span>
        <span className="block text-[11px] text-ink-faint">{help}</span>
      </span>
    </label>
  )
}

// ── 0. Where it is used ──────────────────────────────────────────────────────

function WhereSection({ teenus, fid, plansOn, onPlan, onWebsite }: {
  teenus: PublicService
  fid: (n: string) => string
  plansOn: boolean
  onPlan: (on: boolean) => void
  onWebsite: (on: boolean) => void
}) {
  return (
    <Block name="where" title={t('serviceEditor.whereHeading')}>
      <div className="grid gap-2 sm:grid-cols-2">
        {plansOn && <Switch id={fid('inPlans')} on={!!teenus.raviplaan?.pakutav} label={t('serviceEditor.inPlans')} help={t('serviceEditor.inPlansHelp')} onChange={onPlan} />}
        <Switch id={fid('onWebsite')} on={teenus.avalik} label={t('serviceEditor.onWebsite')} help={t('serviceEditor.onWebsiteHelp')} onChange={onWebsite} />
      </div>
    </Block>
  )
}

// ── 1. What it is ────────────────────────────────────────────────────────────

function WhatSection({ teenus, defLang, patientLangs, tab, setTab, fid, onWord }: {
  teenus: PublicService
  defLang: PlanLang
  patientLangs: readonly PlanLang[]
  tab: PlanLang
  setTab: (l: PlanLang) => void
  fid: (n: string) => string
  onWord: (l: PlanLang, f: WordField, v: string) => void
}) {
  const missing = new Set(langsWithoutName(teenus, defLang, patientLangs))
  const words = wordsOf(teenus, tab, defLang)
  const own = wordsOf(teenus, defLang, defLang)
  const isOwn = tab === defLang
  const ph = (f: WordField, fallback: string) => (isOwn ? fallback : own[f] || fallback)
  return (
    <Block name="what" title={t('serviceEditor.whatHeading')} help={t('serviceEditor.whatHelp')}>
      <div className="flex gap-1" role="tablist">
        {EDITOR_LANGS.map(l => (
          <button key={l} type="button" role="tab" aria-selected={tab === l} data-lang-tab={l}
            onClick={() => setTab(l)}
            title={missing.has(l) ? t('serviceEditor.langMissingName') : l === defLang ? t('serviceEditor.clinicLanguage') : undefined}
            className={`relative px-2.5 py-1 rounded-md text-xs font-semibold border ${tab === l ? 'bg-accent text-white border-accent' : 'border-ink-faint/25 text-ink-soft hover:text-ink'}`}>
            {l.toUpperCase()}
            {missing.has(l) && <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-orange-500" data-lang-missing={l} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={fid(`name-${tab}`)}>{t('settings.nameForThePatient')}</label>
          <input id={fid(`name-${tab}`)} className="input text-sm" value={words.nimi ?? ''} placeholder={ph('nimi', t('settings.dentalImplantSingleTooth'))}
            onChange={e => onWord(tab, 'nimi', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={fid(`category-${tab}`)}>{t('settings.category')}</label>
          <input id={fid(`category-${tab}`)} className="input text-sm" value={words.kategooria ?? ''} placeholder={ph('kategooria', t('settings.implantology'))}
            onChange={e => onWord(tab, 'kategooria', e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={fid(`desc-${tab}`)}>{t('settings.shortDescription')}</label>
        <textarea id={fid(`desc-${tab}`)} rows={2} className="input text-sm resize-none" value={words.luhikirjeldus ?? ''}
          placeholder={ph('luhikirjeldus', t('settings.oneParagraphInThePatientS'))}
          onChange={e => onWord(tab, 'luhikirjeldus', e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor={fid(`note-${tab}`)}>{t('settings.priceNote')}</label>
        <input id={fid(`note-${tab}`)} className="input text-sm" value={words.hinnaMarkus ?? ''}
          placeholder={ph('hinnaMarkus', t('settings.dependsOnBoneVolumeIncludesThe'))}
          onChange={e => onWord(tab, 'hinnaMarkus', e.target.value)} />
      </div>
    </Block>
  )
}

// ── 2. Price ─────────────────────────────────────────────────────────────────

function PriceSection({ teenus, fid, patch, patchPlan, patchCalc }: {
  teenus: PublicService
  fid: (n: string) => string
  patch: (p: Partial<PublicService>) => void
  patchPlan: (p: Partial<PublicServicePlan>) => void
  patchCalc: (p: Partial<NonNullable<PublicService['kalkulaator']>>) => void
}) {
  const plan = planOf(teenus)
  const price = priceOf(teenus)
  const unit = unitOf(teenus)
  const calc = teenus.kalkulaator
  const tiers = calc?.astmed ?? []
  const addOns = calc?.lisad ?? []
  const frames = plan.raamid ?? []
  const { data: partners = [] } = usePartnerOrgs()
  const activePartners = partners.filter(p => p.status === 'active')
  const oldRange = price === undefined && !plan.materjalid.length && teenus.hinnaAlates > 0

  const patchMaterial = (i: number, p: Partial<PlanMaterial>) =>
    patchPlan({ materjalid: plan.materjalid.map((m, n) => (n === i ? { ...m, ...p } : m)) })
  const patchFrame = (i: number, p: Partial<PlanFramework>) =>
    patchPlan({ raamid: frames.map((f, n) => (n === i ? { ...f, ...p } : f)) })
  // Keys that stay: plan items keep them, so a rename orphans nothing.
  const freeKey = (prefix: string, taken: readonly { key: string }[]) => {
    const used = new Set(taken.map(x => x.key))
    let i = taken.length + 1
    while (used.has(`${prefix}${i}`)) i++
    return `${prefix}${i}`
  }

  return (
    <Block name="price" title={t('serviceEditor.priceHeading')} help={t('serviceEditor.priceHelp')}>
      <div className="grid gap-2 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={fid('unit')}>{t('serviceEditor.pricedPer')}</label>
          <select id={fid('unit')} className="input text-sm" value={unit} onChange={e => patchPlan({ kind: e.target.value as PlanUnitKind })}>
            {unitsFor(teenus).map(k => <option key={k} value={k}>{unitLabel(k)}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={fid('price')}>{t('serviceEditor.price')}</label>
          <input id={fid('price')} data-price-field type="number" min={0} step="0.01" className="input text-sm" value={price ?? ''}
            onChange={e => patchPlan({ hind: optNum(e.target.value) })} />
        </div>
        <div>
          <label className="label" htmlFor={fid('vat')}>{t('settings.vAT')}</label>
          <button id={fid('vat')} type="button" onClick={() => patch({ kmSisaldub: !teenus.kmSisaldub })}
            className={`input text-sm text-left ${teenus.kmSisaldub ? 'text-ink' : 'text-orange-600'}`}>
            {teenus.kmSisaldub ? t('settings.includedInPrice') : t('settings.nOTIncluded')}
          </button>
        </div>
      </div>
      {oldRange && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300" data-old-range>
          <AlertTriangle size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
          {t('serviceEditor.oldRange', { from: teenus.hinnaAlates, to: teenus.hinnaKuni })}
        </p>
      )}

      {/* Materials: each with its own full price per unit. */}
      <div className="space-y-2 border-t border-ink-faint/15 pt-2">
        <div>
          <p className="text-xs font-semibold text-ink-soft">{t('planPrice.materials')}</p>
          <p className="text-[11px] text-ink-faint">{t('serviceEditor.materialsHelp')}</p>
        </div>
        {plan.materjalid.map((m, i) => (
          <div key={m.key} className={`rounded-lg border border-ink-faint/20 p-2 space-y-2 ${m.arhiivis ? 'opacity-60' : ''}`} data-plan-material>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
              <input className="input text-sm" value={m.nimi} placeholder={t('planPrice.materialName')} aria-label={t('planPrice.materialName')}
                onChange={e => patchMaterial(i, { nimi: e.target.value })} />
              <input type="number" min={0} step="0.01" className="input text-sm" value={m.hind} aria-label={t('planPrice.materialPrice')} title={t('planPrice.materialPrice')}
                onChange={e => patchMaterial(i, { hind: num(e.target.value) })} />
              <select className="input text-sm" value={m.teeb} aria-label={t('planPrice.madeBy')}
                onChange={e => patchMaterial(i, { teeb: e.target.value as PlanMaterial['teeb'], ...(e.target.value === 'in_house' ? { partnerOrg: undefined } : {}) })}>
                <option value="in_house">{t('plan.inHouse')}</option>
                <option value="partner">{t('planPrice.partner')}</option>
              </select>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {m.teeb === 'partner' && (
                <div className="min-w-[10rem] flex-1">
                  <label className="label">{t('planPrice.partner')}</label>
                  <select className="input text-sm" value={m.partnerOrg ?? ''} onChange={e => patchMaterial(i, { partnerOrg: e.target.value || undefined })}>
                    <option value="">{t('planPrice.choosePartner')}</option>
                    {activePartners.map(p => <option key={p.org_id} value={p.org_id}>{p.name}</option>)}
                    {m.partnerOrg && !activePartners.some(p => p.org_id === m.partnerOrg) && <option value={m.partnerOrg}>{t('plan.partnerNotConnected')}</option>}
                  </select>
                </div>
              )}
              <div className="w-20">
                <label className="label">{t('planPrice.labDays')}</label>
                <input type="number" min={0} max={365} className="input text-sm" value={m.laboriPaevad}
                  onChange={e => patchMaterial(i, { laboriPaevad: Math.round(num(e.target.value)) })} />
              </div>
              <div className="w-20">
                <label className="label">{t('planPrice.extraDays')}</label>
                <input type="number" min={0} max={365} className="input text-sm" value={m.lisaPaevad}
                  onChange={e => patchMaterial(i, { lisaPaevad: Math.round(num(e.target.value)) })} />
              </div>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
                <input type="checkbox" checked={m.toon} onChange={e => patchMaterial(i, { toon: e.target.checked })} /> {t('planPrice.asksShade')}
              </label>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
                <input type="checkbox" checked={!!m.arhiivis} onChange={e => patchMaterial(i, { arhiivis: e.target.checked || undefined })} /> {t('planPrice.archived')}
              </label>
              <button type="button" onClick={() => patchPlan({ materjalid: plan.materjalid.filter((_, n) => n !== i) })}
                className="p-1 pb-2 text-ink-faint hover:text-red-500" title={t('planPrice.removeMaterial')} aria-label={t('planPrice.removeMaterial')}>
                <Trash2 size={12} />
              </button>
            </div>
            <NamesFields names={m.nimed} onChange={(nimed: PlanNames | undefined) => patchMaterial(i, { nimed })} placeholder={m.nimi} compact />
          </div>
        ))}
        <button type="button" className="btn-ghost text-xs border border-ink-faint/25"
          onClick={() => patchPlan({ materjalid: [...plan.materjalid, { key: freeKey('m', plan.materjalid), nimi: '', hind: 0, teeb: 'in_house', laboriPaevad: 0, lisaPaevad: 0, toon: false }] })}>
          <Plus size={12} /> {t('planPrice.addMaterial')}
        </button>
      </div>

      {/* Frameworks (bars): a line of their own in a plan (test feedback C1, Q33/Q34). */}
      <div className="space-y-2 border-t border-ink-faint/15 pt-2" data-frameworks>
        <div>
          <p className="text-xs font-semibold text-ink-soft">{t('serviceEditor.frameworks')}</p>
          <p className="text-[11px] text-ink-faint">{t('serviceEditor.frameworksHelp')}</p>
        </div>
        {frames.map((f, i) => (
          <div key={f.key} className={`rounded-lg border border-ink-faint/20 p-2 space-y-2 ${f.arhiivis ? 'opacity-60' : ''}`} data-framework>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto_auto] items-center gap-2">
              <input className="input text-sm" value={f.nimi} placeholder={t('serviceEditor.frameworkName')} aria-label={t('serviceEditor.frameworkName')}
                onChange={e => patchFrame(i, { nimi: e.target.value })} />
              <input type="number" min={0} step="0.01" className="input text-sm" value={f.hind} aria-label={t('serviceEditor.frameworkPrice')} title={t('serviceEditor.frameworkPrice')}
                onChange={e => patchFrame(i, { hind: num(e.target.value) })} />
              <select className="input text-sm" value={f.yhik} aria-label={t('serviceEditor.frameworkPer')}
                onChange={e => patchFrame(i, { yhik: e.target.value as PlanFramework['yhik'] })}>
                {(['bar', 'implant', 'span'] as const).map(u => <option key={u} value={u}>{t(FRAME_UNIT_KEY[u])}</option>)}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                <input type="checkbox" checked={!!f.arhiivis} onChange={e => patchFrame(i, { arhiivis: e.target.checked || undefined })} /> {t('planPrice.archived')}
              </label>
              <button type="button" onClick={() => patchPlan({ raamid: frames.filter((_, n) => n !== i) })}
                className="p-1 text-ink-faint hover:text-red-500" title={t('serviceEditor.removeFramework')} aria-label={t('serviceEditor.removeFramework')}>
                <Trash2 size={12} />
              </button>
            </div>
            <NamesFields names={f.nimed} onChange={(nimed: PlanNames | undefined) => patchFrame(i, { nimed })} placeholder={f.nimi} compact />
          </div>
        ))}
        <button type="button" className="btn-ghost text-xs border border-ink-faint/25"
          onClick={() => patchPlan({ raamid: [...frames, { key: freeKey('f', frames), nimi: '', hind: 0, yhik: 'bar' }] })}>
          <Plus size={12} /> {t('serviceEditor.addFramework')}
        </button>
      </div>

      {/* Volume prices: from this many units on, each costs less. */}
      <div className="space-y-1 border-t border-ink-faint/15 pt-2" data-tiers>
        <p className="text-xs font-semibold text-ink-soft">{t('serviceEditor.tiers')}</p>
        <p className="text-[11px] text-ink-faint">{t('serviceEditor.tiersHelp')}</p>
        {tiers.map((tier: PublicPriceTier, i: number) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-[11px] text-ink-muted">{t('serviceEditor.tierFrom')}</span>
            <input type="number" min={1} className="input text-sm py-1 w-16" value={tier.alates || ''} aria-label={t('serviceEditor.tierFrom')}
              onChange={e => patchCalc({ astmed: tiers.map((x, n) => (n === i ? { ...x, alates: Math.round(num(e.target.value)) } : x)) })} />
            <span className="text-[11px] text-ink-muted">{t('serviceEditor.tierUnits')}</span>
            <input type="number" min={0} step="0.01" className="input text-sm py-1 w-24" value={tier.hind || ''} aria-label={t('serviceEditor.tierPrice')} title={t('serviceEditor.tierPrice')}
              onChange={e => patchCalc({ astmed: tiers.map((x, n) => (n === i ? { ...x, hind: num(e.target.value) } : x)) })} />
            <span className="text-[11px] text-ink-muted">{t('serviceEditor.perUnit')}</span>
            <button type="button" onClick={() => patchCalc({ astmed: tiers.filter((_, n) => n !== i) })}
              className="ml-auto text-ink-faint hover:text-red-500" title={t('serviceEditor.removeTier')} aria-label={t('serviceEditor.removeTier')}>
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => patchCalc({ astmed: [...tiers, { alates: 0, hind: 0 }] })}
          className="text-[11px] text-accent hover:text-accent/80 flex items-center gap-1">
          <Plus size={11} /> {t('serviceEditor.addTier')}
        </button>
      </div>

      {/* Add-ons: once per job, or per unit. */}
      <div className="space-y-1 border-t border-ink-faint/15 pt-2" data-addons>
        <p className="text-xs font-semibold text-ink-soft">{t('settings.addOns')}</p>
        <p className="text-[11px] text-ink-faint">{t('settings.whatThePatientCanAddShade')}</p>
        {addOns.map((a: PublicAddOn, i: number) => (
          <div key={a.id} className="flex items-center gap-2">
            <input className="input text-sm py-1 flex-1 min-w-0" value={a.nimi} placeholder={t('settings.name')} aria-label={t('settings.name')}
              onChange={e => patchCalc({ lisad: addOns.map((x, n) => (n === i ? { ...x, nimi: e.target.value } : x)) })} />
            <input type="number" min={0} step="0.01" className="input text-sm py-1 w-20" value={a.hind || ''} aria-label={t('serviceEditor.price')}
              onChange={e => patchCalc({ lisad: addOns.map((x, n) => (n === i ? { ...x, hind: num(e.target.value) } : x)) })} />
            <button type="button" title={t('settings.whetherThePriceIsPerTooth')}
              onClick={() => patchCalc({ lisad: addOns.map((x, n) => (n === i ? { ...x, hambaKohta: !x.hambaKohta || undefined } : x)) })}
              className={`text-[10px] px-1.5 py-1 rounded whitespace-nowrap ${a.hambaKohta ? 'bg-accent/15 text-accent font-medium' : 'bg-bg-sidebar text-ink-muted'}`}>
              {a.hambaKohta ? t('serviceEditor.perUnitShort') : t('settings.job')}
            </button>
            <button type="button" onClick={() => patchCalc({ lisad: addOns.filter((_, n) => n !== i) })}
              className="text-ink-faint hover:text-red-500" title={t('serviceEditor.removeAddOn')} aria-label={t('serviceEditor.removeAddOn')}>
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => patchCalc({ lisad: [...addOns, { id: crypto.randomUUID().slice(0, 8), nimi: '', hind: 0 }] })}
          className="text-[11px] text-accent hover:text-accent/80 flex items-center gap-1">
          <Plus size={11} /> {t('settings.addOption')}
        </button>
      </div>
    </Block>
  )
}

// ── 3. Visits ────────────────────────────────────────────────────────────────

function VisitsSection({ teenus, fid, patch }: {
  teenus: PublicService
  fid: (n: string) => string
  patch: (p: Partial<PublicService>) => void
}) {
  const { settings, addVisitType } = useSettings()
  const { types } = useVisitTypes()
  const planSettings = usePlanSettings()
  const [newTypeFor, setNewTypeFor] = useState<number | null>(null)
  const [newTypeName, setNewTypeName] = useState('')

  // A service with no visits is one visit: its row is shown, and its length is the service's own.
  const single = teenus.samm.length === 0
  const rows: PublicPlanStep[] = single ? [{ pealkiri: '', kestusMin: teenus.kestusMin }] : teenus.samm
  const shares = single ? [100] : payShares(rows)
  const sum = single ? 100 : paySum(rows)
  const sumOff = !single && rows.length > 1 && rows.some(x => typeof x.tasuProtsent === 'number') && sum !== 100

  const setRows = (samm: PublicPlanStep[]) => patch({ samm })
  const patchRow = (i: number, p: Partial<PublicPlanStep>) => {
    if (single) {
      const keys = Object.keys(p)
      if (keys.length === 1 && keys[0] === 'kestusMin') { patch({ kestusMin: p.kestusMin }); return }
      setRows([{ ...rows[0], ...p }])
      return
    }
    setRows(rows.map((x, n) => (n === i ? { ...x, ...p } : x)))
  }
  const addRow = () => {
    const withShares = rows.some(x => typeof x.tasuProtsent === 'number')
    setRows([...rows, { pealkiri: '', ...(withShares ? { tasuProtsent: 0 } : {}) }])
  }
  const addType = (i: number) => {
    const name = newTypeName.trim()
    if (!name) return
    const existing = types.find(x => x.nimi.toLowerCase() === name.toLowerCase())
    if (!existing) {
      const taken = new Set(types.map(x => x.hex.toLowerCase()))
      addVisitType(name, NEW_TYPE_HEX.find(h => !taken.has(h.toLowerCase())) ?? NEW_TYPE_HEX[0])
    }
    patchRow(i, { tyyp: existing?.nimi ?? name })
    setNewTypeFor(null)
    setNewTypeName('')
  }
  const kindType = (s: PublicPlanStep) => (s.liik ? planSettings.planVisitTypes[s.liik] : undefined)

  return (
    <Block name="visits" title={t('serviceEditor.visitsHeading')} help={t('serviceEditor.visitsHelp')}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs" data-visits-table>
          <thead>
            <tr className="text-[10px] text-ink-faint text-left">
              <th className="font-medium pb-1 pr-1 w-6">#</th>
              <th className="font-medium pb-1 pr-1">{t('serviceEditor.colName')}</th>
              <th className="font-medium pb-1 pr-1">{t('serviceEditor.colType')}</th>
              <th className="font-medium pb-1 pr-1 w-16">{t('serviceEditor.colMin')}</th>
              <th className="font-medium pb-1 pr-1">{t('serviceEditor.colWait')}</th>
              <th className="font-medium pb-1 pr-1 text-center">{t('serviceEditor.colLab')}</th>
              <th className="font-medium pb-1 pr-1 w-16">{t('serviceEditor.colPaid')}</th>
              <th className="font-medium pb-1 pr-1 text-center">{t('serviceEditor.colPartner')}</th>
              <th className="pb-1 w-6" />
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => {
              const wait = s.ootaeg ?? (s.ootaegPaevad ? { n: s.ootaegPaevad, unit: 'days' as const } : undefined)
              const typeKnown = !s.tyyp || types.some(x => x.nimi === s.tyyp)
              const fromKind = !s.tyyp ? kindType(s) : undefined
              return (
                <tr key={i} className="align-top" data-visit-row={i} {...(i === 0 ? { 'data-booking-visit': '' } : {})}>
                  <td className="py-1 pr-1">
                    <span title={i === 0 ? t('serviceEditor.bookedOnline') : undefined}
                      className={`inline-block text-[10px] font-semibold px-1.5 py-1 rounded ${i === 0 ? 'bg-accent text-white' : 'bg-bg-sidebar text-ink-muted'}`}>
                      {i + 1}
                    </span>
                  </td>
                  <td className="py-1 pr-1 min-w-[8rem]">
                    <input id={fid(`visit-${i}-name`)} className="input text-xs py-1" value={s.pealkiri} aria-label={t('serviceEditor.colName')}
                      placeholder={single ? (teenus.nimi || t('settings.consultationAndPlan')) : t('settings.consultationAndPlan')}
                      onChange={e => patchRow(i, { pealkiri: e.target.value })} />
                  </td>
                  <td className="py-1 pr-1 min-w-[7rem]">
                    {newTypeFor === i ? (
                      <div className="flex items-center gap-1">
                        <input autoFocus className="input text-xs py-1 min-w-0" value={newTypeName} placeholder={t('serviceEditor.newTypeName')} aria-label={t('serviceEditor.newTypeName')}
                          onChange={e => setNewTypeName(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addType(i) } if (e.key === 'Escape') setNewTypeFor(null) }} />
                        <button type="button" className="text-[10px] text-accent font-semibold" onClick={() => addType(i)}>{t('serviceEditor.addType')}</button>
                        <button type="button" className="text-[10px] text-ink-faint" onClick={() => setNewTypeFor(null)}>{t('serviceEditor.cancel')}</button>
                      </div>
                    ) : (
                      <select id={fid(`visit-${i}-type`)} className="input text-xs py-1" value={s.tyyp ?? ''} aria-label={t('serviceEditor.colType')}
                        onChange={e => {
                          if (e.target.value === '__new__') { setNewTypeFor(i); setNewTypeName(''); return }
                          patchRow(i, { tyyp: e.target.value || undefined })
                        }}>
                        <option value="">{fromKind ? t('serviceEditor.typeByKind', { type: fromKind }) : t('serviceEditor.noType')}</option>
                        {settings.visiidiTyybid.map(v => <option key={v.nimi} value={v.nimi}>{v.nimi}</option>)}
                        {!typeKnown && <option value={s.tyyp}>{t('serviceEditor.typeNotInList', { type: s.tyyp })}</option>}
                        <option value="__new__">{t('serviceEditor.newType')}</option>
                      </select>
                    )}
                  </td>
                  <td className="py-1 pr-1">
                    <input id={fid(`visit-${i}-min`)} type="number" min={0} step={5} className="input text-xs py-1 w-16" value={s.kestusMin ?? ''}
                      aria-label={t('serviceEditor.colMin')} placeholder={t('common.minutesShort')}
                      onChange={e => patchRow(i, { kestusMin: Math.round(num(e.target.value)) || undefined })} />
                  </td>
                  <td className="py-1 pr-1">
                    {i === 0 ? <span className="text-ink-faint">—</span>
                      : s.partnerilt && s.ootabLaborit ? <span className="text-[11px] text-ink-muted italic" data-partner-wait>{t('serviceEditor.dependsOnPartner')}</span>
                      : (
                        <div className="flex items-center gap-1">
                          <input type="number" min={0} className="input text-xs py-1 w-14" value={wait?.n || ''} aria-label={t('serviceEditor.colWait')}
                            onChange={e => {
                              const n = Math.round(num(e.target.value))
                              const unit = wait?.unit ?? 'days'
                              patchRow(i, n > 0
                                ? { ootaeg: { n, unit }, ootaegPaevad: waitInDays({ n, unit }) || undefined }
                                : { ootaeg: unit === 'days' ? undefined : { n: 0, unit }, ootaegPaevad: undefined })
                            }} />
                          <select className="input text-xs py-1 w-auto" value={wait?.unit ?? 'days'} aria-label={t('serviceEditor.colWait')}
                            onChange={e => {
                              // A unit picked before the number is kept (n 0: no wait yet).
                              const unit = e.target.value as WaitUnit
                              const n = wait?.n ?? 0
                              patchRow(i, { ootaeg: { n, unit }, ootaegPaevad: waitInDays({ n, unit }) || undefined })
                            }}>
                            {WAIT_UNITS.map(u => <option key={u} value={u}>{t(WAIT_UNIT_KEY[u])}</option>)}
                          </select>
                        </div>
                      )}
                  </td>
                  <td className="py-1 pr-1 text-center">
                    <input type="checkbox" checked={!!s.ootabLaborit} disabled={i === 0} aria-label={t('serviceEditor.colLab')}
                      onChange={e => patchRow(i, { ootabLaborit: e.target.checked || undefined, ...(e.target.checked ? {} : { partnerilt: undefined }) })} />
                  </td>
                  <td className="py-1 pr-1">
                    <input id={fid(`visit-${i}-paid`)} type="number" min={0} max={100} className="input text-xs py-1 w-16" value={shares[i] ?? 0}
                      disabled={single} aria-label={t('serviceEditor.colPaid')}
                      onChange={e => setRows(setPayShare(rows, i, optNum(e.target.value)))} />
                  </td>
                  <td className="py-1 pr-1 text-center">
                    <input type="checkbox" checked={!!s.partnerilt} disabled={!s.ootabLaborit} aria-label={t('serviceEditor.colPartner')}
                      onChange={e => patchRow(i, { partnerilt: e.target.checked || undefined })} />
                  </td>
                  <td className="py-1">
                    {!single && (
                      <button type="button" onClick={() => setRows(rows.filter((_, n) => n !== i))}
                        className="p-1 text-ink-faint hover:text-red-500" title={t('settings.removeVisit')} aria-label={t('settings.removeVisit')}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={addRow} className="btn-ghost text-xs border border-ink-faint/25">
          <Plus size={12} /> {t('settings.addVisit')}
        </button>
        {sumOff
          ? <span className="text-[11px] font-semibold text-orange-600" data-pay-sum="off">{t('serviceEditor.paySumOff', { sum })}</span>
          : <span className="text-[11px] text-ink-faint" data-pay-sum="ok">{t('serviceEditor.paySum', { sum })}</span>}
      </div>

      <div className="border-t border-ink-faint/15 pt-2">
        <p className="text-xs text-ink-soft">
          <span className="font-semibold">{t('serviceEditor.totalTime')}:</span> <span data-total-time>{totalTimeText(teenus.samm)}</span>
        </p>
        {teenus.samm.some(x => x.partnerilt && x.ootabLaborit) && (
          <p className="text-[11px] text-ink-faint">{t('serviceEditor.partnerTimeNote')}</p>
        )}
        <label className="label mt-2" htmlFor={fid('ownWords')}>{t('settings.totalDurationForThePatient')}</label>
        <input id={fid('ownWords')} className="input text-sm" value={teenus.kestusKokkuTekst ?? ''}
          placeholder={publicPlanSummary({ ...teenus, kestusKokkuTekst: undefined }).kestusTekst}
          onChange={e => patch({ kestusKokkuTekst: e.target.value || undefined })} />
        <p className="text-[11px] text-ink-faint mt-1">{t('serviceEditor.ownWordsHelp')}</p>
      </div>
    </Block>
  )
}

// ── 4. When it becomes lab work ──────────────────────────────────────────────

function LabSection({ teenus, fid, patchPlan }: {
  teenus: PublicService
  fid: (n: string) => string
  patchPlan: (p: Partial<PublicServicePlan>) => void
}) {
  const { types } = useWorkTypes()
  const plan = teenus.raviplaan
  const at = jobVisitOf(teenus.samm)
  return (
    <Block name="lab" title={t('serviceEditor.labHeading')}>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={fid('restoration')}>{t('planPrice.restoration')}</label>
          <select id={fid('restoration')} className="input text-sm" value={plan?.restoration ?? ''} onChange={e => patchPlan({ restoration: e.target.value || undefined })}>
            <option value="">{t('planPrice.noLabWork')}</option>
            {RESTORATIONS.map(r => <option key={r} value={r}>{restorationLabel(r as Restoration)}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={fid('workType')}>{t('planPrice.workType')}</label>
          <select id={fid('workType')} className="input text-sm" value={plan?.workType ?? ''} onChange={e => patchPlan({ workType: e.target.value || undefined })}>
            <option value="">{t('planPrice.noWorkType')}</option>
            {types.map(w => <option key={w.nimi} value={w.nimi}>{w.nimi}</option>)}
            {plan?.workType && !types.some(w => w.nimi === plan.workType) && <option value={plan.workType}>{plan.workType}</option>}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={fid('mapStyle')}>{t('serviceEditor.mapStyle')}</label>
          <select id={fid('mapStyle')} className="input text-sm" value={plan?.kaardiStiil ?? ''}
            onChange={e => patchPlan({ kaardiStiil: (e.target.value || undefined) as PublicServicePlan['kaardiStiil'] })}>
            <option value="">{t('serviceEditor.mapStyleAuto')}</option>
            {(['restoration', 'implant', 'bridge'] as const).map(k => <option key={k} value={k}>{t(STYLE_KEY[k])}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={fid('marks')}>{t('planPrice.mark')}</label>
          <select id={fid('marks')} className="input text-sm" value={planOf(teenus).marks} onChange={e => patchPlan({ marks: e.target.value as PlanMark })}>
            {PLAN_MARKS.map(m => <option key={m} value={m}>{MARK_LABEL(m)}</option>)}
          </select>
        </div>
      </div>
      <label className="flex items-start gap-2 text-xs text-ink-soft" data-service-whitening>
        <input type="checkbox" className="mt-0.5" checked={!!plan?.valgendus} onChange={e => patchPlan({ valgendus: e.target.checked || undefined })} />
        {t('smile.whitening')}
      </label>
      <p className="text-[11px] text-ink-faint leading-relaxed" data-job-rule>
        {t('serviceEditor.jobRule')}{' '}
        {at === null
          ? t('serviceEditor.jobNone')
          : t('serviceEditor.jobAt', { n: at + 1, name: teenus.samm[at].pealkiri || '—' })}
      </p>
    </Block>
  )
}

// ── 5. Website ───────────────────────────────────────────────────────────────

function WebsiteSection({ teenus, fid, open, setOpen, patch, patchCalc }: {
  teenus: PublicService
  fid: (n: string) => string
  open: boolean
  setOpen: (o: boolean) => void
  patch: (p: Partial<PublicService>) => void
  patchCalc: (p: Partial<NonNullable<PublicService['kalkulaator']>>) => void
}) {
  const calc = teenus.kalkulaator
  const calcKept = !!calc && ((calc.astmed?.length ?? 0) > 0 || (calc.lisad?.length ?? 0) > 0)
  const bookMin = teenus.samm.length ? teenus.samm[0].kestusMin : teenus.kestusMin
  return (
    <div className="rounded-xl border border-ink-faint/20 bg-bg-card" data-section="website" data-open={open ? 'true' : 'false'}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="w-full flex items-center gap-2 p-3 text-left">
        {open ? <ChevronDown size={13} className="text-ink-faint" /> : <ChevronRight size={13} className="text-ink-faint" />}
        <span className="text-xs font-semibold text-ink">{t('serviceEditor.websiteHeading')}</span>
        <span className={`ml-auto text-[11px] ${teenus.avalik ? 'text-emerald-600' : 'text-ink-faint'}`}>
          {teenus.avalik ? t('serviceEditor.websiteOn') : t('serviceEditor.websiteOff')}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3" data-website-body>
          <div>
            <label className="flex items-center gap-2 text-xs text-ink-soft" title={calcKept ? t('serviceEditor.calculatorKept') : undefined}>
              <input id={fid('calculator')} type="checkbox" checked={!!calc} disabled={calcKept}
                onChange={e => (e.target.checked ? patchCalc({}) : patch({ kalkulaator: undefined }))} />
              {t('serviceEditor.calculator')}
            </label>
            <p className="text-[11px] text-ink-faint">{calcKept ? t('serviceEditor.calculatorKept') : t('serviceEditor.calculatorHelp')}</p>
          </div>
          {calc && (
            <div className="w-48">
              <label className="label" htmlFor={fid('maxTeeth')}>{t('settings.upToHowManyTeeth')}</label>
              <input id={fid('maxTeeth')} type="number" min={0} className="input text-sm" value={calc.maxHambaid ?? ''} placeholder={t('settings.noLimit')}
                onChange={e => patchCalc({ maxHambaid: Math.round(num(e.target.value)) || undefined })} />
              <p className="text-[10px] text-ink-faint mt-1">{t('settings.aboveThisTheWebsiteGivesNo')}</p>
            </div>
          )}
          <div className="w-full sm:w-72">
            <label className="label" htmlFor={fid('confirmation')}>{t('serviceEditor.confirmation')}</label>
            <select id={fid('confirmation')} className="input text-sm" value={teenus.kinnitus}
              onChange={e => patch({ kinnitus: e.target.value as PublicConfirmation })}>
              {(['puudub', 'kood', 'smart-id'] as const).map(k => <option key={k} value={k}>{t(CONFIRM_KEY[k])}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={fid('bookingId')}>{t('serviceEditor.bookingId')}</label>
            <input id={fid('bookingId')} className="input text-sm w-full sm:w-72" value={teenus.dentasServiceId ?? ''}
              onChange={e => patch({ dentasServiceId: e.target.value.trim() || undefined })} />
            <p className="text-[11px] text-ink-faint mt-1">{t('serviceEditor.bookingIdHelp')}</p>
            <p className="text-[11px] text-ink-soft mt-1" data-booking-length>
              {bookMin && bookMin > 0 ? t('serviceEditor.bookingLength', { min: bookMin }) : t('serviceEditor.bookingNoLength')}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

// ── The right column ─────────────────────────────────────────────────────────

function ChecksPanel({ teenus, checks, defLang, goTo, patch }: {
  teenus: PublicService
  checks: EditorCheck[]
  defLang: PlanLang
  goTo: (id: string, opts?: { lang?: PlanLang; website?: boolean }) => void
  patch: (p: Partial<PublicService>) => void
}) {
  const row = (key: string, text: string, actions: ReactNode) => (
    <li key={key} className="flex items-start gap-1.5 text-[11px] text-orange-700 dark:text-orange-300" data-check={key}>
      <AlertTriangle size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
      <span className="flex-1">{text}</span>
      <span className="flex flex-wrap gap-1 shrink-0">{actions}</span>
    </li>
  )
  const show = (onClick: () => void, label = t('serviceEditor.goTo')) => (
    <button type="button" onClick={onClick} className="text-[10px] font-semibold text-accent hover:underline">{label}</button>
  )
  return (
    <div className="rounded-xl border border-ink-faint/20 bg-bg-card p-3" data-checks>
      <p className="text-xs font-semibold text-ink mb-1.5">{t('serviceEditor.checksHeading')}</p>
      {checks.length === 0 ? (
        <p className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={12} aria-hidden="true" /> {t('serviceEditor.checksNone')}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {checks.map(c => {
            switch (c.code) {
              case 'no_name': return row(c.code, issueText(c.code), show(() => goTo(`name-${defLang}`, { lang: defLang })))
              case 'no_price': return row(c.code, issueText(c.code), show(() => goTo('price')))
              case 'range_inverted': return row(c.code, issueText(c.code), show(() => goTo('price')))
              case 'no_length': return row(c.code, issueText(c.code), show(() => goTo('visit-0-min')))
              case 'bookable_missing': return row(c.code, issueText(c.code), show(() => patch({ broneeritavSamm: 0 }), t('serviceEditor.fix')))
              case 'no_id': return row(c.code, issueText(c.code), null)
              case 'pay_sum': return row(c.code, t('serviceEditor.paySumOff', { sum: c.sum }), <>
                {show(() => goTo('visit-0-paid'))}
                {show(() => patch({ samm: restOnLast(teenus.samm) }), t('serviceEditor.restOnLast'))}
              </>)
              case 'lang_name': return row(c.code, t('serviceEditor.checkLangs', { langs: c.langs.map(l => l.toUpperCase()).join(', ') }),
                c.langs.map(l => <span key={l}>{show(() => goTo(`name-${l}`, { lang: l }), l.toUpperCase())}</span>))
              case 'lab_work_type': return row(c.code, t('serviceEditor.checkLabWorkType'), show(() => goTo('workType')))
            }
          })}
        </ul>
      )}
    </div>
  )
}

function PlanPreviewPanel({ teenus }: { teenus: PublicService }) {
  const settings = usePlanSettings()
  const [count, setCount] = useState(3)
  const materials = (teenus.raviplaan?.materjalid ?? []).filter(m => !m.arhiivis)
  const [materialKey, setMaterialKey] = useState<string | null>(null)
  const key = materials.some(m => m.key === materialKey) ? materialKey : materials[0]?.key ?? null
  const kind = unitOf(teenus)
  const counted = COUNTED_UNITS.includes(kind)
  const p = planPreview(teenus, settings, counted ? count : 1, key, today())
  return (
    <div className="rounded-xl border border-ink-faint/20 bg-bg-card p-3 space-y-2" data-plan-preview>
      <p className="text-xs font-semibold text-ink">{t('serviceEditor.planPreview')}</p>
      {counted && (
        <div className="flex items-center gap-1.5 text-[11px] text-ink-soft">
          <span>{t('serviceEditor.example')}</span>
          <button type="button" className="p-0.5 rounded border border-ink-faint/25 disabled:opacity-30" disabled={count <= 1}
            onClick={() => setCount(Math.max(1, count - 1))} aria-label={t('serviceEditor.fewer')} title={t('serviceEditor.fewer')}>
            <Minus size={10} />
          </button>
          <span className="tabular-nums font-semibold text-ink w-5 text-center" data-example-count>{count}</span>
          <button type="button" className="p-0.5 rounded border border-ink-faint/25 disabled:opacity-30" disabled={count >= 32}
            onClick={() => setCount(Math.min(32, count + 1))} aria-label={t('serviceEditor.more')} title={t('serviceEditor.more')}>
            <Plus size={10} />
          </button>
          <span>× {unitLabel(kind)}</span>
        </div>
      )}
      {materials.length > 1 && (
        <select className="input text-xs py-1" value={key ?? ''} aria-label={t('serviceEditor.material')} onChange={e => setMaterialKey(e.target.value || null)}>
          {materials.map(m => <option key={m.key} value={m.key}>{m.nimi || m.key}</option>)}
        </select>
      )}
      {!p ? (
        <p className="text-[11px] text-ink-faint">{t('serviceEditor.noPricePreview')}</p>
      ) : (
        <>
          <p className="text-sm font-bold text-ink tabular-nums" data-plan-total>
            {t('serviceEditor.total')}: {money(p.totals.total)}
          </p>
          {p.totals.discount > 0 && (
            <p className="text-[11px] text-ink-muted">{t('serviceEditor.discount', { pct: settings.planDiscountPct, amount: money(p.totals.discount) })}</p>
          )}
          <ul className="space-y-0.5 text-[11px] text-ink-soft tabular-nums">
            {p.schedule.rows.map(r => (
              <li key={r.seq} className="flex justify-between gap-2" data-pay-row={r.kind}>
                <span>{r.kind === 'deposit' ? t('serviceEditor.deposit') : t('serviceEditor.visitN', { n: r.visitSeq ?? r.seq })}</span>
                <span className="font-medium text-ink">{money(r.amount)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function WebsitePreviewPanel({ teenus }: { teenus: PublicService }) {
  const hind = publicPriceRange(teenus)
  const plaan = publicPlanSummary(teenus)
  return (
    <div className="rounded-xl border border-accent/30 bg-accent/5 p-3" data-website-preview>
      <p className="text-[11px] font-semibold text-accent uppercase tracking-wider mb-1.5">{t('serviceEditor.websitePreview')}</p>
      {/* Rendered by the same functions the website runs, in the website's language. */}
      <p className="text-sm font-semibold text-ink">{teenus.nimi || t('settings.untitledService')}</p>
      <p className="text-base font-bold text-ink tabular-nums">
        {hind.tekst}
        <span className="text-[11px] font-normal text-ink-muted ml-1.5">
          {translate(PORTAL_LANG, hind.kmSisaldub ? 'publicServices.inclVat' : 'publicServices.exclVat')}
        </span>
      </p>
      {hind.markus && <p className="text-[11px] text-ink-muted">{hind.markus}</p>}
      <p className="text-xs text-ink-soft mt-1">
        {translate(PORTAL_LANG, 'publicServices.visitCount', { n: plaan.visiite })} · {plaan.kestusTekst}
      </p>
      {plaan.sammud.map((x, i) => (
        <p key={i} className="text-[11px] text-ink-muted">
          {i + 1}. {x.pealkiri || '—'}
          {x.kestusMin ? ` · ${x.kestusMin} ${translate(PORTAL_LANG, 'common.minutesShort')}` : ''}
          {x.ootaegTekst ? ` · ${x.ootaegTekst}` : ''}
        </p>
      ))}
    </div>
  )
}
