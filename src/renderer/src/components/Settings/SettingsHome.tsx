/**
 * Settings' front page (the canvas board SettingsHome, Kevin 2026-12-01):
 * - a section menu on the left (Clinic, Jobs & production, Money & pay,
 *   Clients & Network, App & data);
 * - a search across every setting, by title, description and keywords;
 * - the setup as a small ring (n of 8 and the next step) instead of the big
 *   list, which opens on "All steps";
 * - "Used often" shortcuts;
 * - tiles with a coloured line icon, one line of description and a live
 *   status (people, work types, machines, expiring stock, Network clients
 *   waiting).
 *
 * A tile shows only when its page exists, its module is in the licence and
 * the person may open it. The board's tiles with no page of their own go to
 * the nearest one that exists: Look → Language & look, Invoices → invoice
 * settings, Pay rules → Payroll, E-mail & notices → E-mail sending, Privacy &
 * audit log → the audit log. "Backups & export" is left out (no page yet).
 */
import { useMemo, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Search, Building2, Users, KeyRound, CalendarClock, Palette, Package, FileText, Coins, Euro, Globe, Network,
  CalendarCheck, Mail, Handshake, Smartphone, ScrollText, Database, User, ShieldCheck, LifeBuoy, Lightbulb, MonitorSmartphone } from 'lucide-react'
import type { ViewMode } from '../../types/view'
import type { GroupKey } from '../SettingsPage'
import { useAuth } from '../../context/AuthContext'
import { usePermissions } from '../../hooks/usePermissions'
import { useSettings, THEMES } from '../../stores/useSettings'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { useStockLevels, useStockProducts } from '../../hooks/useStock'
import { useNetworkClients } from '../../hooks/useNetworkPortal'
import { stockWarnings } from '../../lib/stockWarnings'
import { clinicCountry } from '../../lib/country'
import { wivoMailto } from '../../config/contact'
import { WivoIcon, type IconKey } from '../icons/WivoIcon'
import { SetupChecklist, PhonesDialog, setupHidden } from './SetupChecklist'
import { SECTIONS, tileMatches, type SectionKey } from './settingsSearch'
export { SECTIONS, tileMatches }
import { t } from '@/lib/i18n'

/** A country's name in the reader's language; the code for one not listed. */
/** The countries offered under Clinic details; anything else is "Other". */
export const COUNTRY_CHOICES = ['EE', 'LV', 'LT', 'FI'] as const
/** Stored for "Other": a user-assigned ISO code, never a real country. */
export const OTHER_COUNTRY = 'XX'

export function countryName(code: string): string {
  switch (code) {
    case OTHER_COUNTRY: return t('country.other')
    case 'EE': return t('country.EE')
    case 'LV': return t('country.LV')
    case 'LT': return t('country.LT')
    case 'FI': return t('country.FI')
    default: return code
  }
}


/** A tile's icon: one of Wivo's line icons where one fits, else a line icon of the same weight. */
type TileIcon = { wivo: IconKey } | { line: LucideIcon }

export interface Tile {
  key: string
  section: SectionKey
  title: string
  desc: string
  /** More words the search finds it by (VAT, shade, printer …). */
  keywords: string
  icon: TileIcon
  /** The icon's colour (a hue of the line icon set's palette). */
  tone: 'indigo' | 'teal' | 'amber' | 'rose' | 'violet' | 'emerald' | 'sky' | 'slate'
  /** The live status: a count, a state. */
  chip?: { text: string; warn?: boolean } | null
  onClick?: () => void
  href?: string
}

const TONE: Record<Tile['tone'], string> = {
  indigo: 'bg-indigo-500/10 text-indigo-700', teal: 'bg-teal-500/10 text-teal-700', amber: 'bg-amber-500/10 text-amber-700',
  rose: 'bg-rose-500/10 text-rose-700', violet: 'bg-violet-500/10 text-violet-700', emerald: 'bg-emerald-500/10 text-emerald-700',
  sky: 'bg-sky-500/10 text-sky-700', slate: 'bg-slate-500/10 text-slate-700',
}

function TileIconView({ icon, tone }: { icon: TileIcon; tone: Tile['tone'] }) {
  return (
    <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${TONE[tone]}`} aria-hidden="true">
      {'wivo' in icon ? <WivoIcon name={icon.wivo} size={22} /> : <icon.line size={20} strokeWidth={1.8} aria-hidden />}
    </span>
  )
}

function TileButton({ tile }: { tile: Tile }) {
  const cls = 'card flex w-full items-start gap-3 p-4 text-left transition-colors hover:border-accent/50 outline-none focus-visible:ring-2 focus-visible:ring-accent'
  const body = (
    <>
      <TileIconView icon={tile.icon} tone={tile.tone} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <b className="text-base text-ink">{tile.title}</b>
          {tile.chip && (
            <span data-chip className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tile.chip.warn ? 'bg-amber-500/15 text-amber-800' : 'bg-bg-sidebar text-ink-soft'}`}>{tile.chip.text}</span>
          )}
        </span>
        <span className="mt-0.5 block text-sm text-ink-muted">{tile.desc}</span>
      </span>
    </>
  )
  return tile.href
    ? <a href={tile.href} className={cls} data-tile={tile.key}>{body}</a>
    : <button type="button" onClick={tile.onClick} className={cls} data-tile={tile.key}>{body}</button>
}

export function SettingsHome({ allowed, onOpenGroup, onOpenView, onOpenCatalogue }: {
  /** Whether a settings group may be opened here (licence, mode, permission). */
  allowed: (k: GroupKey) => boolean
  onOpenGroup: (k: GroupKey) => void
  onOpenView?: (v: ViewMode) => void
  /** Prices, with the work type catalogue open (the setup list's "Work types & prices"). */
  onOpenCatalogue?: () => void
}) {
  const auth = useAuth()
  const { moduleOn, sees, can } = usePermissions()
  const { settings } = useSettings()
  const isOwner = auth.role === 'owner'
  const [hidden, setHidden] = useState(() => setupHidden(auth.clinicId))
  const [query, setQuery] = useState('')
  const [phones, setPhones] = useState(false)

  // The live statuses: what the app has anyway.
  const { data: people = [] } = useClinicProfiles()
  const stockOn = sees('stock') && can('stock.read')
  const { data: levels } = useStockLevels(stockOn)
  const { data: products } = useStockProducts(stockOn)
  const expiring = useMemo(() => (levels && products ? stockWarnings(levels, products, new Date()).filter(w => w.kind !== 'low').length : 0), [levels, products])
  const low = useMemo(() => (levels && products ? stockWarnings(levels, products, new Date()).filter(w => w.kind === 'low').length : 0), [levels, products])
  const networkOn = moduleOn('portal') && can('network.orders')
  const waiting = (useNetworkClients(networkOn).data ?? []).filter(c => c.state === 'requested').length

  const g = (k: GroupKey, title: string, desc: string, more: Omit<Tile, 'key' | 'title' | 'desc' | 'onClick'>): Tile | null =>
    allowed(k) ? { key: k, title, desc, ...more, onClick: () => onOpenGroup(k) } : null
  const v = (view: ViewMode, ok: boolean, title: string, desc: string, more: Omit<Tile, 'key' | 'title' | 'desc' | 'onClick'>): Tile | null =>
    ok && onOpenView ? { key: view, title, desc, ...more, onClick: () => onOpenView(view) } : null
  const n = (x: number, one: string, many: string) => ({ text: x === 1 ? one : many.replace('{n}', String(x)) })
  const theme = THEMES.find(th => th.key === settings.teema)?.label

  const requestHref = wivoMailto(t('settingsHome.requestSubject'), t('settingsHome.requestBody', {
    clinic: auth.clinic?.name ?? '', name: auth.profile?.full_name ?? '',
  }))
  const contactHref = wivoMailto(t('settingsHome.contactSubject'), t('settingsHome.requestBody', {
    clinic: auth.clinic?.name ?? '', name: auth.profile?.full_name ?? '',
  }))
  const clinicDone = !!auth.clinic?.name?.trim() && !!(auth.clinic?.address?.trim() || auth.clinic?.phone?.trim() || auth.clinic?.email?.trim())

  const tiles: Tile[] = [
    // ── Clinic: who you are and who works here
    g('kliinik', t('settingsHome.clinicDetails'), t('settingsHome.clinicDetailsDesc'), { section: 'clinic', keywords: t('settingsHome.kwClinic'), icon: { line: Building2 }, tone: 'indigo',
      chip: clinicDone ? { text: t('settingsHome.chipDone') } : { text: t('settingsHome.chipToFill'), warn: true } }),
    v('workers', isOwner, t('settingsHome.team'), t('settingsHome.teamDesc'), { section: 'clinic', keywords: t('settingsHome.kwTeam'), icon: { line: Users }, tone: 'teal',
      chip: n(people.length, t('settingsHome.chipPerson'), t('settingsHome.chipPeople')) }),
    g('litsents', t('settingsPage.licence'), t('settingsHome.licenceDesc'), { section: 'clinic', keywords: t('settingsHome.kwLicence'), icon: { line: KeyRound }, tone: 'amber' }),
    g('kalender', t('settingsHome.calendar'), t('settingsHome.calendarDesc'), { section: 'clinic', keywords: t('settingsHome.kwCalendar'), icon: { line: CalendarClock }, tone: 'sky' }),
    g('kasutajaliides', t('settingsHome.interface'), t('settingsHome.interfaceDesc'), { section: 'clinic', keywords: t('settingsHome.kwLook'), icon: { line: Palette }, tone: 'violet',
      chip: theme ? { text: theme } : null }),
    // ── Jobs & production: what you make and how it moves
    g('hinnad', t('settingsPage.workTypesAndPrices'), t('settingsHome.pricesDesc'), { section: 'jobs', keywords: t('settingsHome.kwPrices'), icon: { wivo: 'crown' }, tone: 'indigo',
      chip: n(settings.tooTuubid.length, t('settingsHome.chipType'), t('settingsHome.chipTypes')) }),
    g('etapid', t('settingsHome.stages'), t('settingsHome.stagesDesc'), { section: 'jobs', keywords: t('settingsHome.kwStages'), icon: { wivo: 'layering' }, tone: 'teal' }),
    g('juhtum', t('caseSetup.title'), t('settingsHome.caseSetupDesc'), { section: 'jobs', keywords: t('settingsHome.kwCase'), icon: { wivo: 'implant_crown' }, tone: 'violet' }),
    g('valikud', t('settingsPage.materials'), t('settingsHome.materialsDesc'), { section: 'jobs', keywords: t('settingsHome.kwMaterials'), icon: { wivo: 'staining' }, tone: 'amber',
      chip: settings.materjalid.length ? { text: String(settings.materjalid.length) } : null }),
    g('masinad', t('settingsPage.machines'), t('settingsHome.machinesDesc'), { section: 'jobs', keywords: t('settingsHome.kwMachines'), icon: { wivo: 'milling' }, tone: 'sky',
      chip: settings.masinad.length ? { text: String(settings.masinad.length) } : { text: t('settingsHome.chipNone'), warn: true } }),
    v('stock', stockOn, t('settingsHome.stock'), t('settingsHome.stockDesc'), { section: 'jobs', keywords: t('settingsHome.kwStock'), icon: { line: Package }, tone: 'emerald',
      chip: expiring ? { text: t('settingsHome.chipExpiring', { n: expiring }), warn: true } : low ? { text: t('settingsHome.chipLow', { n: low }), warn: true } : null }),
    // ── Money & pay
    g('arved', t('settingsHome.invoices'), t('settingsHome.invoicesDesc'), { section: 'money', keywords: t('settingsHome.kwInvoices'), icon: { line: FileText }, tone: 'indigo' }),
    v('tootasud', moduleOn('payroll') && sees('tootasud'), t('settingsHome.payRules'), t('settingsHome.payRulesDesc'), { section: 'money', keywords: t('settingsHome.kwPay'), icon: { line: Coins }, tone: 'emerald' }),
    g('maksud', t('settingsHome.taxes'), t('settingsHome.taxesDesc', { country: countryName(clinicCountry(auth.clinic)) }), { section: 'money', keywords: t('settingsHome.kwTaxes'), icon: { line: Euro }, tone: 'amber' }),
    settings.kliinilineRezhiim ? g('avalik', t('settingsPage.patientPriceList'), t('settingsHome.patientPriceListDesc'), { section: 'money', keywords: t('settingsHome.kwPublic'), icon: { line: Globe }, tone: 'sky' }) : null,
    // ── Clients & Network
    v('orders', networkOn, t('settingsHome.network'), t('settingsHome.networkDesc'), { section: 'clients', keywords: t('settingsHome.kwNetwork'), icon: { line: Network }, tone: 'indigo',
      chip: waiting ? { text: t('settingsHome.chipWaiting', { n: waiting }), warn: true } : null }),
    g('partnerlused', t('partners.partnerships'), t('settingsHome.partnersDesc'), { section: 'clients', keywords: t('settingsHome.kwPartners'), icon: { line: Handshake }, tone: 'teal' }),
    settings.kliinilineRezhiim ? g('broneering', t('settingsPage.onlineBooking'), t('settingsHome.onlineBookingDesc'), { section: 'clients', keywords: t('settingsHome.kwBooking'), icon: { line: CalendarCheck }, tone: 'sky' }) : null,
    g('epost', t('settingsHome.emailSending'), t('settingsHome.emailSendingDesc'), { section: 'clients', keywords: t('settingsHome.kwEmail'), icon: { line: Mail }, tone: 'violet' }),
    // ── App & data
    isOwner ? { key: 'phones', section: 'app' as const, title: t('setup.phones'), desc: t('settingsHome.phonesDesc'), keywords: t('settingsHome.kwPhones'),
      icon: { line: Smartphone }, tone: 'teal' as const, onClick: () => setPhones(true) } : null,
    g('auditilogi', t('audit.auditLog'), t('settingsHome.auditDesc'), { section: 'app', keywords: t('settingsHome.kwAudit'), icon: { line: ScrollText }, tone: 'slate' }),
    g('andmebaas', t('settingsPage.database'), t('settingsHome.databaseDesc'), { section: 'app', keywords: t('settingsHome.kwDatabase'), icon: { line: Database }, tone: 'slate' }),
    g('seadmed', t('devices.title'), t('settingsHome.devicesDesc'), { section: 'app', keywords: t('settingsHome.kwDevices'), icon: { line: MonitorSmartphone }, tone: 'sky' }),
    g('profiil', t('settingsPage.profile'), t('settingsHome.profileDesc'), { section: 'app', keywords: t('settingsHome.kwProfile'), icon: { line: User }, tone: 'indigo' }),
    g('turvalisus', t('security.title'), t('settingsHome.securityDesc'), { section: 'app', keywords: t('settingsHome.kwSecurity'), icon: { line: ShieldCheck }, tone: 'emerald' }),
    contactHref ? { key: 'contact', section: 'app' as const, title: t('settingsHome.contact'), desc: t('settingsHome.contactDesc'), keywords: '', icon: { line: LifeBuoy }, tone: 'rose' as const, href: contactHref } : null,
    requestHref ? { key: 'request', section: 'app' as const, title: t('settingsHome.requestFeature'), desc: t('settingsHome.requestFeatureDesc'), keywords: '', icon: { line: Lightbulb }, tone: 'amber' as const, href: requestHref } : null,
  ].filter((x): x is Tile => x !== null)

  const shown = query.trim() ? tiles.filter(x => tileMatches(x, query)) : tiles
  const sections = SECTIONS.filter(s => shown.some(x => x.section === s))
  const sectionTitle = (s: SectionKey) => ({
    clinic: t('settingsHome.sectionClinic'), jobs: t('settingsHome.sectionJobs'), money: t('settingsHome.sectionMoney'),
    clients: t('settingsHome.sectionClients'), app: t('settingsHome.sectionApp'),
  })[s]
  const sectionSub = (s: SectionKey) => ({
    clinic: t('settingsHome.sectionClinicSub'), jobs: t('settingsHome.sectionJobsSub'), money: t('settingsHome.sectionMoneySub'),
    clients: t('settingsHome.sectionClientsSub'), app: t('settingsHome.sectionAppSub'),
  })[s]
  // Used often (the board): the pages people open most, where they may.
  const often = ['hinnad', 'workers', 'etapid', 'tootasud', 'arved'].map(k => tiles.find(x => x.key === k)).filter((x): x is Tile => !!x)
  const oftenLabel: Record<string, string> = {
    hinnad: t('settingsHome.oftenPrices'), workers: t('settingsHome.oftenAddPerson'), etapid: t('settingsHome.oftenSteps'),
    tootasud: t('settingsHome.oftenPayRates'), arved: t('settingsHome.oftenNumbering'),
  }
  const jump = (s: SectionKey) => document.getElementById(`settings-section-${s}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })

  return (
    <div className="flex max-w-7xl items-start gap-6" data-settings-home>
      {/* The section menu (the board): on the page, so in the page's own ink. */}
      <nav aria-label={t('settingsHome.sections')} className="sticky top-0 hidden w-48 flex-shrink-0 flex-col gap-1 pt-2 lg:flex">
        <span className="px-2 pb-1 text-xs font-bold uppercase tracking-wider text-page-muted">{t('settingsPage.settings')}</span>
        {SECTIONS.filter(s => tiles.some(x => x.section === s)).map(s => (
          <button key={s} type="button" onClick={() => jump(s)}
            className="rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-page-ink hover:bg-page-ink/10">{sectionTitle(s)}</button>
        ))}
      </nav>

      <div className="min-w-0 flex-1 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-page-ink">{t('settingsPage.settings')}</h1>
            <p className="text-sm text-page-muted">{t('settingsHome.lead')}</p>
          </div>
          <label className="relative block w-full max-w-sm">
            <span className="sr-only">{t('settingsHome.search')}</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input className="input h-11 pl-9 text-sm" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('settingsHome.searchPlaceholder')} />
          </label>
        </div>

        {isOwner && !hidden && !query.trim() && (
          <SetupChecklist compact
            onOpenGroup={onOpenGroup}
            onOpenView={view => onOpenView?.(view)}
            onOpenCatalogue={() => (onOpenCatalogue ? onOpenCatalogue() : onOpenGroup('hinnad'))}
            onHide={() => setHidden(true)}
          />
        )}

        {!query.trim() && often.length > 0 && (
          <section className="space-y-2" aria-labelledby="settings-often-h">
            <h2 id="settings-often-h" className="text-xs font-bold uppercase tracking-wider text-page-muted">{t('settingsHome.usedOften')}</h2>
            <div className="flex flex-wrap gap-2">
              {often.map(x => (
                <button key={x.key} type="button" onClick={x.onClick} className="flex min-h-10 items-center gap-2 rounded-full bg-bg-card px-3.5 text-sm font-semibold text-ink shadow-card hover:text-accent">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${TONE[x.tone]}`} aria-hidden="true">
                    {'wivo' in x.icon ? <WivoIcon name={x.icon.wivo} size={16} /> : <x.icon.line size={14} strokeWidth={1.8} aria-hidden />}
                  </span>
                  {oftenLabel[x.key]}
                </button>
              ))}
            </div>
          </section>
        )}

        {query.trim() && shown.length === 0 && <p className="card p-5 text-base text-ink-muted">{t('settingsHome.noMatch', { q: query.trim() })}</p>}

        {sections.map(s => (
          <section key={s} id={`settings-section-${s}`} className="scroll-mt-4 space-y-3" aria-labelledby={`settings-section-${s}-h`}>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 id={`settings-section-${s}-h`} className="text-sm font-bold uppercase tracking-wider text-page-ink">{sectionTitle(s)}</h2>
              <span className="text-sm text-page-muted">{sectionSub(s)}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.filter(x => x.section === s).map(x => <TileButton key={x.key} tile={x} />)}
            </div>
          </section>
        ))}

        {isOwner && hidden && (
          <button type="button" onClick={() => { try { localStorage.removeItem(`wivo.setupHidden.${auth.clinicId ?? 'none'}`) } catch { /* private mode */ } setHidden(false) }}
            className="text-sm text-page-ink hover:underline">
            {t('settingsHome.showSetup')}
          </button>
        )}
      </div>

      {phones && <PhonesDialog onClose={() => setPhones(false)} />}
    </div>
  )
}
