import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Floating } from './ui/Layer'
import {
  LayoutGrid, SquareKanban, CalendarDays, Inbox, Package, Handshake, User, Building2, Users,
  Receipt, Wallet, BarChart3, Archive, ScanLine, SlidersHorizontal, ChevronDown, ChevronUp,
  PanelLeftClose, PanelLeftOpen, Sparkles, LogOut, ChevronLeft, ChevronRight,
} from 'lucide-react'
import type { ViewMode } from '../types/view'
import wivoLogo from '../assets/Wivo Logo.png'
import { useSettings } from '../stores/useSettings'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../hooks/usePermissions'
import type { MenuPlace } from '@shared/permissions'
import { useRunningVersion } from '../providers/UpdateProvider'
import { useNewRequestCount } from '../hooks/useVisitRequests'
import { usePartnerOrgs } from '../hooks/usePartners'
import { useStockAlerts } from '../hooks/useStockAlerts'
import { usePlanJobsNeedingSetup } from '../hooks/useTreatmentPlans'
import { usePipeline } from '../context/PipelineContext'
import { useNewOrderCount, usePortalLive } from '../hooks/useNetworkPortal'
import { BugReportButton } from './BugReportButton'
import { DevAccountSwitch } from './Auth/AccountLists'
import { Avatar } from './ui/Avatar'
import { useWhatsNew } from './WhatsNew'
import { versionLine } from '../lib/buildInfo'
import { t } from '@/lib/i18n'

interface SidebarProps {
  view: ViewMode
  onViewChange: (v: ViewMode) => void
}

/** Below this width (of the app, after the text size) the sidebar shows its icons only (the 2026 look). */
export const SIDEBAR_ICONS_BELOW = 1280

/** How long the pointer rests on the icons before the full menu opens, and how long after it leaves it closes. */
export const PEEK_OPEN_MS = 150
export const PEEK_CLOSE_MS = 300
/** The open menu's slide to and from the icons' width (the nav surface's width transition, duration-150). */
export const NAV_SLIDE_MS = 150
/**
 * Everything that changes as the menu opens moves with its slide, at the same
 * pace, instead of jumping (Kevin 2026-12-16): the icons glide from the middle
 * of the rail to their place, the rows to their open height, each group's
 * line grows into its name, and the names fade in. Off with reduced motion.
 */
const SLIDE = 'duration-150 motion-reduce:transition-none'

/** The app's width in its own pixels: the window's, divided by the text size (#root's zoom). */
function useAppWidth(scale: number): number {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? SIDEBAR_ICONS_BELOW : window.innerWidth))
  useEffect(() => {
    const on = () => setW(window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return w / (scale || 1)
}

interface Item {
  key: ViewMode
  label: string
  icon: typeof LayoutGrid
  /** Also chosen on these views (Jobs: its Table view). */
  also?: readonly ViewMode[]
  badge?: { n: number; title: string; data?: string }
}

/**
 * The sidebar (the 2026 look, docs/design/2026-look): the logo, then the
 * menu in four groups (Work, People, Money, Lab), Settings and the person's
 * own block at the foot. Who sees each item: menuAllows (shared/permissions),
 * the clinical or lab half, the licence's modules; an item someone may not
 * see is not there, and a group with none is not either. A count is a thing
 * that needs someone (a request, an order, stock, a plan's job to set up).
 * Below 1280 px, or when the person folds it, the icons only.
 *
 * Icons only (a narrow window, or folded by the person): the full menu opens
 * over the page when a mouse or a pen rests on it (after PEEK_OPEN_MS; it
 * closes PEEK_CLOSE_MS after the pointer leaves, at once on a click), when
 * focus comes in from the keyboard (Esc closes it), and by a tap on the logo
 * (a tap outside closes it). The pointer's own type decides, never the
 * `(hover: hover)` media query: Windows can report that as false with a mouse
 * in hand. It is a layer: the sidebar keeps its 76 px, so the page never
 * moves. The open menu shows the names, so the icons carry no tooltips. In a
 * wide window with the menu open nothing pops up.
 *
 * Where the window has room for the full menu, its foot (above Settings) has
 * the one way to keep it: "Keep menu open" in the opened icons, "Collapse
 * menu" in the wide menu (saved per person, as the account menu's fold).
 */
export function Sidebar({ view, onViewChange }: SidebarProps) {
  const { settings, toggleRiba } = useSettings()
  const { role, displayName, clinic, signOut } = useAuth()
  const { sees, moduleOn, can } = usePermissions()
  // Orders from outside, through the Wivo Network (sql/138): the licence's
  // `portal`, for whoever handles jobs; its mark counts new orders and requests.
  // sql/163: Network orders need network.orders (owners and admins have it).
  const showOrders = moduleOn('portal') && can('network.orders')
  usePortalLive(showOrders)
  const newOrders = useNewOrderCount(showOrders)
  const running = useRunningVersion()
  // Opens by itself once per person per version; the account menu reopens it.
  const whatsNew = useWhatsNew(running)
  const newRequests = useNewRequestCount(sees('taotlused'))
  const stockAlerts = useStockAlerts()
  // T5 (sql/200): jobs made from treatment plans that still need a person, a due date or a shade.
  const { doneStageKey } = usePipeline()
  const { data: planSetup = 0 } = usePlanJobsNeedingSetup(doneStageKey, sees('board') && can('jobs.read'))
  // Only an organisation that has a partnership has partner jobs to look at.
  const { data: partners = [] } = usePartnerOrgs()
  const hasPartners = moduleOn('partners')
    && partners.some(p => p.status !== 'awaiting_inviter' && p.status !== 'awaiting_platform')
  const appWidth = useAppWidth(settings.tekstiSuurus)
  const wide = settings.ribaLaiendatud && appWidth >= SIDEBAR_ICONS_BELOW
  // The full menu over the page, wherever the icons are all there is: a narrow window, or folded.
  const canPeek = !wide
  const [peek, setPeek] = useState(false)
  const full = wide || (canPeek && peek)
  const asideRef = useRef<HTMLElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const later = (open: boolean, ms: number) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; setPeek(open) }, ms)
  }
  const closeNow = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setPeek(false) }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  // Closing, the open menu slides back to the icons' width (150 ms). It stays on its layer
  // (z-peek) until then: without it the page is drawn over the narrowing menu, and Glass's
  // cards show it through them for a moment (Kevin 2026-12-16).
  const [closing, setClosing] = useState(false)
  const wasOpen = useRef(false)
  const peekOpen = canPeek && peek
  useEffect(() => {
    const was = wasOpen.current
    wasOpen.current = peekOpen
    if (peekOpen) { setClosing(false); return }
    if (!was) return
    setClosing(true)
    const id = setTimeout(() => setClosing(false), NAV_SLIDE_MS + 50)
    return () => clearTimeout(id)
  }, [peekOpen])
  // The wide menu again (a wider window, or unfolded): nothing is left open.
  useEffect(() => { if (!canPeek) closeNow() }, [canPeek])
  // A tap (or click) outside closes it; the account menu it opened is drawn at the body's level, and is not outside.
  useEffect(() => {
    if (!peek) return
    const out = (e: PointerEvent) => {
      const at = e.target as Element | null
      if (!asideRef.current?.contains(at) && !at?.closest?.('[data-floating]')) closeNow()
    }
    document.addEventListener('pointerdown', out)
    return () => document.removeEventListener('pointerdown', out)
  }, [peek])
  const clinical = settings.kliinilineRezhiim
  const lab = settings.laboriRezhiim
  // `clinical`: only in WivoDental/WivoX; `lab`: only in WivoLab/WivoX; the rest belong to both.
  const shown = (place: MenuPlace, half?: 'clinical' | 'lab') =>
    (half !== 'clinical' || clinical) && (half !== 'lab' || lab) && sees(place)
  // Jobs: the board, or for someone who sees only the table, the table (its route still works).
  const jobsKey: ViewMode | null = lab ? (sees('board') ? 'board' : sees('table') ? 'table' : null) : null

  const groups: { label: string; items: (Item | false | null)[] }[] = [
    {
      label: t('sidebar.groupWork'),
      items: [
        shown('overview') && { key: 'overview', label: t('sidebar.overview'), icon: LayoutGrid },
        jobsKey && {
          key: jobsKey, label: t('sidebar.jobs'), icon: SquareKanban, also: ['board', 'table'],
          badge: planSetup > 0 && jobsKey === 'board' ? { n: planSetup, title: t('board.planJobsBadge', { n: planSetup }), data: 'plan-jobs' } : undefined,
        },
        shown('calendar') && { key: 'calendar', label: t('sidebar.calendar'), icon: CalendarDays },
        // Booking requests are patients asking for a visit: the clinical side only.
        shown('taotlused', 'clinical') && {
          key: 'taotlused', label: t('sidebar.requests'), icon: Inbox,
          badge: newRequests > 0 ? { n: newRequests, title: t('sidebar.newWaitingForAReplyRequest', { newRequests }) } : undefined,
        },
        showOrders && {
          key: 'orders', label: t('orders.menu'), icon: Package,
          badge: newOrders > 0 ? { n: newOrders, title: t('orders.newCount', { n: newOrders }) } : undefined,
        },
        hasPartners && { key: 'partner', label: t('partners.partnerJobs'), icon: Handshake },
      ],
    },
    {
      label: t('sidebar.groupPeople'),
      items: [
        shown('patients', 'clinical') && { key: 'patients', label: t('sidebar.patients'), icon: User },
        shown('kliendid', 'lab') && { key: 'kliendid', label: t('sidebar.clients'), icon: Building2 },
        role === 'owner' && { key: 'workers', label: t('sidebar.team'), icon: Users },
      ],
    },
    {
      label: t('sidebar.groupMoney'),
      items: [
        shown('arved') && { key: 'arved', label: t('sidebar.invoices'), icon: Receipt },
        shown('tootasud') && { key: 'tootasud', label: t('sidebar.payroll'), icon: Wallet },
        shown('stats') && { key: 'stats', label: t('sidebar.statistics'), icon: BarChart3 },
      ],
    },
    {
      label: t('sidebar.groupLab'),
      items: [
        shown('stock') && {
          key: 'stock', label: t('sidebar.stock'), icon: Archive,
          badge: stockAlerts > 0 ? { n: stockAlerts, title: t('sidebar.stockNeedsAttention', { n: stockAlerts }) } : undefined,
        },
        // Desktop only: the bridge to the scanner folder exists only there.
        // Part of the `jobs` module — a scan waiting to become a job is no use
        // to a clinic that cannot make one.
        !!window.wivo?.watchFolder && moduleOn('jobs') && { key: 'unsorted', label: t('unsorted.unsorted'), icon: ScanLine },
      ],
    },
  ]

  const item = ({ key, label, icon: Icon, also, badge }: Item) => {
    const active = view === key || !!also?.includes(view)
    return (
      <button key={key} type="button" onClick={() => { closeNow(); onViewChange(key) }}
        aria-current={active ? 'page' : undefined}
        className={`nav-item relative w-full flex items-center gap-3 overflow-hidden rounded-xl text-[15px] font-semibold ${SLIDE} transition-[color,background-color,padding,height] ${
          full ? 'pl-3 pr-3 h-10' : 'pl-[21px] pr-0 h-11'
        } [@media(max-height:880px)]:h-9`}>
        <Icon size={18} className="flex-shrink-0" aria-hidden="true" />
        {/* Closed, the name fades out but stays for a screen reader (no tooltip: the open menu shows it). */}
        <span className={`truncate ${SLIDE} transition-opacity ${full ? 'opacity-100' : 'opacity-0'}`}>{label}</span>
        {badge && (
          <span title={badge.title} aria-label={badge.title} data-sidebar-plan-jobs={badge.data === 'plan-jobs' ? '' : undefined}
            className={`count-badge absolute h-5 min-w-5 px-1.5 text-[11px] ${SLIDE} transition-[top,right] ${full ? 'top-[calc(50%-10px)] right-3' : 'top-0.5 right-1'}`}>
            {badge.n > 99 ? '99+' : badge.n}
          </span>
        )}
      </button>
    )
  }

  // A mouse or a pen opens it by resting on it; a touch has no hover, so the logo opens it.
  const hovers = (e: ReactPointerEvent) => e.pointerType === 'mouse' || e.pointerType === 'pen'
  return (
    // Normal flow, not position:fixed — the fixed panels (JobDetailPanel) are
    // viewport-anchored and are meant to overlay this. The aside keeps the
    // layout's width (76 or 248 px); the panel inside it is what widens, over
    // the page, when the icons open (the page never moves).
    <aside ref={asideRef}
      className={`app-sidebar relative ${wide ? 'w-[248px]' : 'w-[76px]'} flex-shrink-0 h-full transition-[width] duration-200 motion-reduce:transition-none`}
      data-sidebar={wide ? 'wide' : 'icons'}
      onPointerEnter={e => { if (canPeek && hovers(e)) later(true, PEEK_OPEN_MS) }}
      onPointerLeave={e => { if (canPeek && hovers(e)) later(false, PEEK_CLOSE_MS) }}
      // Focus from the keyboard (Tab) opens it; a click's focus does not (the click decides).
      onFocus={e => { if (canPeek && (e.target as HTMLElement).matches?.(':focus-visible')) { if (timer.current) clearTimeout(timer.current); setPeek(true) } }}
      // Focus moving into one of its menus (drawn at the body's level, ui/Layer) is still inside it.
      onBlur={e => { const to = e.relatedTarget as HTMLElement | null; if (canPeek && !asideRef.current?.contains(to) && !to?.closest?.('[data-floating]')) closeNow() }}
      onKeyDown={e => { if (e.key === 'Escape' && peek) { e.stopPropagation(); closeNow() } }}
    >
      <div
        className={`nav-surface absolute inset-y-0 left-0 flex flex-col ${wide ? 'w-full' : `transition-[width] duration-150 motion-reduce:transition-none ${
          // Open over the page: the menu's colour as glass that fades out to the right, no edge or
          // shadow (.nav-peek, styles/index.css).
          full ? 'nav-peek w-[248px] z-peek' : closing ? 'w-full z-peek' : 'w-full'}`}`}
        data-sidebar-open={!wide && full ? '' : undefined}
        data-sidebar-closing={!wide && !full && closing ? '' : undefined}
      >
      {/* pt-9 clears the macOS traffic lights (main/index.ts titleBarStyle:'hiddenInset').
          [-webkit-app-region:drag] restores the window drag this strip would otherwise eat. */}
      <div
        className="flex items-center gap-3 overflow-hidden pt-9 pb-5 px-[19px] [@media(max-height:880px)]:pb-3 [-webkit-app-region:drag]"
      >
        <img src={wivoLogo} alt="Wivo" data-sidebar-logo
          className={`w-[38px] h-[38px] rounded-xl flex-shrink-0 ${canPeek ? '[-webkit-app-region:no-drag]' : ''}`}
          // A tap opens and closes it; a mouse's click only opens it (its hover already has).
          onClick={canPeek ? e => { const touch = (e.nativeEvent as PointerEvent).pointerType === 'touch'; setPeek(p => touch ? !p : true) } : undefined} />
        <span aria-hidden="true" className={`font-bold text-[22px] text-nav tracking-tight whitespace-nowrap ${SLIDE} transition-opacity ${full ? 'opacity-100' : 'opacity-0'}`}>Wivo</span>
      </div>

      {/* no-drag: without it the drag region above would swallow every nav click */}
      <nav className={`flex-1 overflow-y-auto overflow-x-hidden [-webkit-app-region:no-drag] ${SLIDE} transition-[padding] ${full ? 'px-3.5' : 'px-2'}`}>
        {groups.map(group => {
          const items = group.items.filter((i): i is Item => !!i)
          if (items.length === 0) return null
          return (
            // A short window (a 1024 x 768 laptop, the window's least height 750) has every item in view:
            // rows of 36 px and less space between the groups, else the menu was cut through an icon.
            <div key={group.label} className="mb-4 [@media(max-height:880px)]:mb-2" role="group" aria-label={group.label}>
              {/* Closed a line, open the group's name: one row that grows (9 to 22 px) as the line fades into the name. */}
              <p aria-hidden={full ? undefined : true}
                className={`relative overflow-hidden px-3 text-[11px] leading-4 font-bold uppercase tracking-[0.12em] text-nav-muted whitespace-nowrap ${SLIDE} transition-[height] ${
                  full ? 'h-[22px] [@media(max-height:880px)]:h-5' : 'h-[9px] [@media(max-height:880px)]:h-[7px]'}`}>
                <span className={`${SLIDE} transition-opacity ${full ? 'opacity-100' : 'opacity-0'}`}>{group.label}</span>
                <span aria-hidden="true" className={`absolute inset-x-3 top-0 border-t border-nav/15 ${SLIDE} transition-opacity ${full ? 'opacity-0' : 'opacity-100'}`} />
              </p>
              <div className="space-y-1 [@media(max-height:880px)]:space-y-0.5">{items.map(item)}</div>
            </div>
          )
        })}
      </nav>

      <div className={`pb-4 pt-2 space-y-2 [-webkit-app-region:no-drag] ${SLIDE} transition-[padding] ${full ? 'px-3.5' : 'px-2'}`}>
        <div className="space-y-0.5">
          {/* Grows in with the open menu, so Settings below the list glides up instead of jumping. */}
          {appWidth >= SIDEBAR_ICONS_BELOW && (
            <div className={`overflow-hidden ${SLIDE} transition-[height,opacity] ${full ? 'h-8 opacity-100' : 'h-0 opacity-0'}`}>
              {full && (
                <button type="button" data-sidebar-keep={wide ? 'collapse' : 'keep'}
                  onClick={() => { closeNow(); toggleRiba() }}
                  className="nav-item w-full flex items-center gap-3 px-3 h-8 rounded-xl text-[13px] font-semibold whitespace-nowrap">
                  {wide ? <ChevronLeft size={18} className="flex-shrink-0" aria-hidden="true" /> : <ChevronRight size={18} className="flex-shrink-0" aria-hidden="true" />}
                  <span className="truncate">{wide ? t('sidebar.collapseMenu') : t('sidebar.keepMenuOpen')}</span>
                </button>
              )}
            </div>
          )}
          {item({ key: 'settings', label: t('sidebar.settings'), icon: SlidersHorizontal })}
        </div>
        <AccountBlock wide={full} name={displayName ?? ''}
          role={role === 'owner' ? t('workers.owner2') : t('workers.staffMember')} clinicName={clinic?.name ?? ''}
          onToggleWide={toggleRiba} folded={!settings.ribaLaiendatud} canFold={appWidth >= SIDEBAR_ICONS_BELOW}
          whatsNew={whatsNew.open ?? undefined} signOut={signOut}
          bugReport={<BugReportButton screen={view} version={running} compact={false} tone="menu" />}
          version={
            // The LIVE version, not the build-time constant — the constant goes
            // stale in dev and reported a version the app was not running.
            <span title={versionLine('Wivo', running)}>v{versionLine(null, running)}</span>
          } />
      </div>
      </div>
      {whatsNew.dialog}
    </aside>
  )
}

/**
 * The person's own block at the sidebar's foot: their initials, name, role
 * and clinic; it opens their menu (What's new, report a problem, fold the
 * sidebar, sign out, the version running).
 */
function AccountBlock({ wide, name, role, clinicName, onToggleWide, folded, canFold, whatsNew, signOut, bugReport, version }: {
  wide: boolean
  name: string
  role: string
  clinicName: string
  onToggleWide: () => void
  folded: boolean
  canFold: boolean
  whatsNew?: () => void
  signOut: () => void
  bugReport: React.ReactNode
  version: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const line = [role, clinicName].filter(Boolean).join(' · ')
  return (
    <div className="relative" data-account-block>
      <button ref={button} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu"
        title={wide ? t('sidebar.account') : undefined} aria-label={t('sidebar.account')}
        className={`nav-item w-full flex items-center gap-2.5 overflow-hidden rounded-xl bg-nav/10 ${SLIDE} transition-[color,background-color,padding] ${wide ? 'p-2.5' : 'p-2 pl-[14px]'}`}>
        <Avatar name={name} size="sm" className="!bg-bg-card !text-ink" />
        {/* Closed, the name fades out (the button's own label says whose it is). */}
        <span aria-hidden="true" className={`min-w-0 flex-1 text-left leading-tight ${SLIDE} transition-opacity ${wide ? 'opacity-100' : 'opacity-0'}`}>
          <span className="block truncate text-sm font-bold text-nav">{name}</span>
          <span className="block truncate text-xs text-nav-muted">{line}</span>
        </span>
        <span aria-hidden="true" className={`flex-shrink-0 text-nav-muted ${SLIDE} transition-opacity ${wide ? 'opacity-100' : 'opacity-0'}`}>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>
      {/* At the body's level (ui/Layer), above the open icon menu it may open from; a click outside or Escape closes it. */}
      <Floating anchor={button} open={open} onClose={() => setOpen(false)} placement="top-start" role="menu" data="account-menu"
        className="w-64 rounded-card bg-bg-card p-1.5 shadow-panel border border-line">
          {!wide && (
            <p className="px-2.5 pt-1.5 pb-2 leading-tight">
              <span className="block text-sm font-bold text-ink">{name}</span>
              <span className="block text-xs text-ink-muted">{line}</span>
            </p>
          )}
          {whatsNew && (
            <button type="button" role="menuitem" onClick={() => { setOpen(false); whatsNew() }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink hover:bg-bg-sidebar">
              <Sparkles size={15} aria-hidden="true" />{t('whatsNew.menu')}
            </button>
          )}
          <div role="none" className="rounded-lg px-2.5 py-2 hover:bg-bg-sidebar">{bugReport}</div>
          {canFold && (
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onToggleWide() }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink hover:bg-bg-sidebar">
              {folded ? <PanelLeftOpen size={15} aria-hidden="true" /> : <PanelLeftClose size={15} aria-hidden="true" />}
              {folded ? t('sidebar.expandSidebar') : t('sidebar.collapseSidebar')}
            </button>
          )}
          {/* A development build only: switch account without signing out (lib/devAccounts). */}
          <div role="none" className="px-1"><DevAccountSwitch /></div>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); signOut() }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-semibold text-ink hover:bg-bg-sidebar">
            <LogOut size={15} aria-hidden="true" />{t('topBar.signOut')}
          </button>
          <p className="border-t border-line mt-1 px-2.5 pt-2 pb-1 text-[11px] text-ink-muted font-mono">{version}</p>
      </Floating>
    </div>
  )
}
