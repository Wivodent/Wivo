/**
 * Wivo Network's frame for a signed-in person, in Wivo Glass (the boards in
 * docs/design/2026-look/network-v2/, docs/NETWORK-V2.md):
 *
 *   from 1024 px  a navy sidebar (Orders, Network, Account; the language and
 *                 the account at the bottom) and a bar on the page with the
 *                 search, New order and the bell
 *   below that    the screen's title on the page and a frosted tab bar:
 *                 Orders, Labs, the round "+" for New order, Messages, Profile
 *
 * NetworkApp's Home provides the nav (NetNavContext); without it (signing in,
 * the second factor, the terms) there is no frame.
 */
import { createContext, type MutableRefObject, type ReactNode } from 'react'
import { Building2, ChevronLeft, ClipboardList, FileText, MessageCircle, Plus, Search, User } from 'lucide-react'
import { initials } from '../../lib/orderView'
import networkLogo from '../../../mobile-static/network-icon-192.png'
import { t } from '@/lib/i18n'

/** The second word of the product's name under the logo: a name, the same in every language. */
const PRODUCT = 'Network'

/** The places the frame leads to. New order is an action, not one of them. */
export type NetTab = 'orders' | 'drafts' | 'labs' | 'messages' | 'profile'

export interface NetNav {
  wide: boolean
  /** Where the person is now; null on a screen that belongs to none (an invite). */
  tab: NetTab | 'new' | null
  go: (tab: NetTab) => void
  newOrder: () => void
  canNew: boolean
  openCount: number
  draftCount: number
  unreadMessages: number
  account: { name: string; line: string }
  bell: ReactNode
  search: { value: string; set: (value: string) => void }
  /** A form with unsaved work answers here before the frame leaves it: false keeps the person on it. */
  guard: MutableRefObject<(() => Promise<boolean>) | null>
}

export const NetNavContext = createContext<NetNav | null>(null)

function Badge({ n, tone }: { n: number; tone: 'alert' | 'count' }) {
  if (n <= 0) return null
  return (
    <span aria-hidden="true" className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${tone === 'alert' ? 'bg-rose-600 text-white' : 'bg-nav-bg/70 text-nav'}`}>
      {n > 99 ? '99+' : n}
    </span>
  )
}

function Sidebar({ nav, language }: { nav: NetNav; language: ReactNode }) {
  const item = (on: boolean, onClick: () => void, Icon: typeof ClipboardList, label: string, badge = 0, disabled = false) => (
    <li>
      <button type="button" onClick={onClick} disabled={disabled} aria-current={on ? 'page' : undefined}
        title={disabled ? t('network.newOrderNeedsClinic') : undefined}
        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors disabled:opacity-50 ${on ? 'bg-accent font-semibold text-white' : 'text-nav hover:bg-nav/10'}`}>
        <Icon size={18} aria-hidden="true" />
        <span className="min-w-0 flex-1 break-words">{label}</span>
        <Badge n={badge} tone="count" />
      </button>
    </li>
  )
  const group = (label: string, items: ReactNode) => (
    <div className="space-y-1">
      <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-nav-muted">{label}</p>
      <ul className="space-y-0.5">{items}</ul>
    </div>
  )
  return (
    <aside className="app-sidebar sticky top-0 z-topbar h-[100dvh] w-60 shrink-0 p-3 print:hidden">
      <div className="net-sidebar-panel flex h-full flex-col gap-6 overflow-y-auto rounded-3xl px-3 py-5 text-nav">
        <div className="flex items-center gap-2.5 px-2">
          <img src={networkLogo} alt="" width={36} height={36} className="h-9 w-9 rounded-xl" />
          <span className="min-w-0 leading-tight">
            <span className="block text-lg font-bold">Wivo</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-nav-muted">{PRODUCT}</span>
          </span>
        </div>
        <nav aria-label={t('network.navLabel')} className="space-y-5">
          {group(t('network.sideOrders'), <>
            {item(nav.tab === 'orders', () => nav.go('orders'), ClipboardList, t('network.myOrders'), nav.openCount)}
            {item(nav.tab === 'new', nav.newOrder, Plus, t('network.newOrder'), 0, !nav.canNew)}
            {item(nav.tab === 'drafts', () => nav.go('drafts'), FileText, t('network.tabDrafts'), nav.draftCount)}
          </>)}
          {group(t('network.sideNetwork'),
            item(nav.tab === 'labs', () => nav.go('labs'), Building2, t('network.labsTitle')))}
          {group(t('network.sideAccount'),
            item(nav.tab === 'profile', () => nav.go('profile'), User, t('network.navProfile')))}
        </nav>
        <div className="mt-auto space-y-3">
          {language}
          <button type="button" onClick={() => nav.go('profile')} className="flex w-full items-center gap-2.5 rounded-2xl bg-nav/10 p-2 text-left hover:bg-nav/15">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white" aria-hidden="true">{initials(nav.account.name)}</span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">{nav.account.name}</span>
              <span className="block truncate text-xs text-nav-muted">{nav.account.line}</span>
            </span>
          </button>
        </div>
      </div>
    </aside>
  )
}

/**
 * The phone's tabs: a frosted bar floating over the page, four places of the
 * same width and New order as the round "+" in the middle.
 */
export function BottomNav({ nav }: { nav: NetNav }) {
  const item = (key: NetTab, Icon: typeof ClipboardList, label: string, badge = 0) => {
    const on = nav.tab === key || (key === 'orders' && nav.tab === 'drafts')
    return (
      <button type="button" onClick={() => nav.go(key)} aria-current={on ? 'page' : undefined}
        aria-label={badge > 0 ? t('network.navMessagesUnread', { n: badge }) : undefined}
        className={`flex min-h-14 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? 'font-bold text-accent' : 'text-ink-muted'}`}>
        <span className="relative">
          <Icon size={22} aria-hidden="true" />
          {badge > 0 && <span className="absolute -right-3 -top-1.5"><Badge n={badge} tone="alert" /></span>}
        </span>
        <span className="max-w-full break-words text-center leading-tight">{label}</span>
      </button>
    )
  }
  return (
    <nav aria-label={t('network.navLabel')} data-net-tabbar className="pointer-events-none fixed inset-x-3 z-topbar print:hidden"
      style={{ bottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}>
      <div className="net-frost pointer-events-auto mx-auto flex max-w-md items-stretch rounded-[28px] border px-1">
        {item('orders', ClipboardList, t('network.navOrders'))}
        {item('labs', Building2, t('network.navLabs'))}
        <span className="flex min-w-0 flex-1 basis-0 items-start justify-center">
          <button type="button" onClick={nav.newOrder} disabled={!nav.canNew} data-new-order-fab
            aria-label={t('network.newOrder')} title={nav.canNew ? t('network.newOrder') : t('network.newOrderNeedsClinic')}
            className="-mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-seg text-seg-ink shadow-lg ring-4 ring-white/70 disabled:opacity-60">
            <Plus size={28} aria-hidden="true" /></button>
        </span>
        {item('messages', MessageCircle, t('network.navMessages'), nav.unreadMessages)}
        {item('profile', User, t('network.navProfile'))}
      </div>
    </nav>
  )
}

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} aria-label={t('mobile.back')}
      className="net-frost flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-page-ink">
      <ChevronLeft size={24} aria-hidden="true" /></button>
  )
}

export function NetFrame({ nav, children, onBack, title, subtitle, right, wide, fill, flow, footer, language }: {
  nav: NetNav; children: ReactNode; onBack?: () => void; title?: string; subtitle?: string; right?: ReactNode
  /** On a computer: the screen takes the whole width (columns); without it, one readable column. */
  wide?: boolean
  /** The screen is its content at full height (the phone's conversation): only the content's own box scrolls. */
  fill?: boolean
  /** The screen is a step of a flow (New order, Order again): no tabs on a phone until it ends or is left; the flow's own bar is at the bottom. */
  flow?: boolean
  footer?: ReactNode; language: ReactNode
}) {
  if (nav.wide) {
    return (
      <div className="app-surface theme-page flex min-h-[100dvh] bg-bg text-ink">
        <Sidebar nav={nav} language={language} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 py-3 pl-2 pr-5 print:hidden">
            {onBack && <Back onBack={onBack} />}
            <label className="relative block w-full max-w-md">
              <span className="sr-only">{t('network.searchAll')}</span>
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 z-[1] -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input type="search" value={nav.search.value} placeholder={t('network.searchAll')}
                onChange={e => { nav.search.set(e.target.value); if (nav.tab !== 'orders') nav.go('orders') }}
                className="net-frost h-11 w-full rounded-full border pl-11 pr-4 text-sm text-ink outline-none placeholder:text-ink-muted focus-visible:ring-2 focus-visible:ring-accent" />
            </label>
            <span className="ml-auto flex shrink-0 items-center gap-2">
              {nav.tab !== 'new' && (
                <button type="button" onClick={nav.newOrder} disabled={!nav.canNew} title={nav.canNew ? undefined : t('network.newOrderNeedsClinic')}
                  className="flex min-h-11 items-center gap-1.5 rounded-full bg-seg px-5 text-sm font-semibold text-seg-ink disabled:opacity-50">
                  <Plus size={18} aria-hidden="true" /> {t('network.newOrder')}</button>
              )}
              {nav.bell}
            </span>
          </header>
          <main className="min-w-0 flex-1 pb-8 pl-2 pr-5">
            {(title || right) && (
              <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
                <div className="min-w-0">
                  {title && <h1 className="text-2xl font-bold text-page-ink">{title}</h1>}
                  {subtitle && <p className="text-sm text-page-muted">{subtitle}</p>}
                </div>
                {right}
              </div>
            )}
            <div className={`space-y-4 ${wide ? '' : 'max-w-2xl'}`}>{children}</div>
            {footer}
          </main>
        </div>
      </div>
    )
  }
  return (
    <div className={`app-surface theme-page bg-bg text-ink ${fill ? 'flex h-[100dvh] flex-col' : 'min-h-[100dvh]'}`}
      style={fill ? undefined : { paddingBottom: flow ? 'env(safe-area-inset-bottom)' : 'calc(6rem + env(safe-area-inset-bottom))' }}>
      <header className={`${fill ? 'shrink-0' : 'sticky top-0'} z-40 flex min-h-14 items-center gap-2 px-4 py-2 ${onBack ? 'net-frost border-b' : ''}`}
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        {onBack && <Back onBack={onBack} />}
        <span className="min-w-0 flex-1">
          {title && <span className={`block truncate font-bold leading-tight text-page-ink ${onBack ? 'text-base' : 'text-2xl'}`}>{title}</span>}
          {subtitle && <span className="block truncate text-xs text-page-muted">{subtitle}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {right}
          {!onBack && nav.bell}
        </span>
      </header>
      {fill
        ? <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        : <main className="mx-auto max-w-2xl space-y-4 p-4">{children}</main>}
      {footer}
      {!fill && !flow && <BottomNav nav={nav} />}
    </div>
  )
}
