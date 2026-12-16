/**
 * The phone app (spec, Phase 1b): "a picture or a message onto a job in a few
 * seconds — not the full Wivo". Today, my jobs, free steps, every job, a job
 * (steps, chat, photos, details), orders and settings, behind the menu that
 * the menu button, the logo and a swipe from the left edge open (PhoneMenu). No board, stock,
 * finance, invoices or admin.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { showConversation } from '../components/JobDetail/JobPageTabs'
import { usePermissions } from '../hooks/usePermissions'
import { NotificationBell } from '../components/NotificationBell'
import { notificationTarget } from '../lib/notificationTarget'
import { OrdersView } from '../components/Network/OrdersView'
import { parseRoute, routePath, type Route } from './route'
import { phoneMay } from './menu'
import { PhoneMenu } from './PhoneMenu'
import { PhoneBackBar, PhoneTopBar } from './ui'
import { requestJobTab } from './jobTab'
import { MobileToday } from './MobileToday'
import { MobileMyJobs } from './MobileMyJobs'
import { MobileFreeSteps } from './MobileFreeSteps'
import { MobileJobs } from './MobileJobs'
import { MobileJob } from './MobileJob'
import { MobileNewJob } from './MobileNewJob'
import { MobileSettings } from './MobileSettings'
import { PhoneVersionGuard } from './PhoneVersionGuard'
import { PushTurnOnNotice } from './PushTurnOnNotice'
import { PhoneGlass } from './PhoneGlass'
import { useWhatsNew } from '../components/WhatsNew'
import { DeviceReporter } from '../lib/devices'
import { t } from '@/lib/i18n'

/** The menu is a place in the history, so the phone's Back closes it. */
const inMenu = () => !!(history.state as { wivoMenu?: boolean } | null)?.wivoMenu

/** How long the closed menu stays drawn: its fade out (styles/index.css, phone-menu-out). */
const MENU_LEAVE_MS = 200

/** `open`, and for `ms` after it turns false `leaving`: time for a closing animation. */
function useLinger(open: boolean, ms: number): { mounted: boolean; leaving: boolean } {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  useEffect(() => {
    if (open || !mounted) return
    const timer = setTimeout(() => setMounted(false), ms)
    return () => clearTimeout(timer)
  }, [open, mounted, ms])
  return { mounted: open || mounted, leaving: !open && mounted }
}

/** A swipe that starts at the left edge and goes right opens the menu. */
function useEdgeSwipe(onSwipe: () => void) {
  const open = useRef(onSwipe)
  open.current = onSwipe
  useEffect(() => {
    let from: { x: number; y: number } | null = null
    const start = (e: TouchEvent) => {
      const p = e.touches[0]
      from = e.touches.length === 1 && p.clientX <= 24 ? { x: p.clientX, y: p.clientY } : null
    }
    const end = (e: TouchEvent) => {
      if (!from) return
      const p = e.changedTouches[0]
      const dx = p.clientX - from.x, dy = p.clientY - from.y
      from = null
      if (dx > 56 && dx > Math.abs(dy) * 1.5) open.current()
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchend', end, { passive: true })
    return () => {
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchend', end)
    }
  }, [])
}

export function MobileApp() {
  const { user, displayName } = useAuth()
  // The desktop menu's rules: every member has their own jobs (jobs.read shows all); Orders by its right.
  const may = phoneMay(usePermissions())
  const [route, setRoute] = useState<Route>(() => parseRoute(location.pathname))
  const [menu, setMenu] = useState(inMenu)
  const menuShown = useLinger(menu, MENU_LEAVE_MS)
  // Opens by itself once per person per version; Settings reopens it.
  const whatsNew = useWhatsNew(__APP_VERSION__)

  useEffect(() => {
    const onPop = () => { setRoute(parseRoute(location.pathname)); setMenu(inMenu()) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const go = useCallback((r: Route) => {
    history.pushState(null, '', routePath(r))
    setRoute(r)
    window.scrollTo(0, 0)
  }, [])
  // Opened straight on a job (a link): "back" has nowhere to go, so go home.
  const back = useCallback(() => {
    if (history.state === null && history.length <= 1) go({ name: 'home' })
    else history.back()
  }, [go])

  const openMenu = useCallback(() => {
    if (!inMenu()) history.pushState({ wivoMenu: true }, '', location.href)
    setMenu(true)
  }, [])
  const closeMenu = useCallback(() => {
    if (inMenu()) history.back()
    else setMenu(false)
  }, [])
  // A place from the menu takes the menu's own entry: Back returns to the screen under it.
  const goFromMenu = useCallback((r: Route) => {
    if (inMenu()) history.replaceState(null, '', routePath(r))
    else history.pushState(null, '', routePath(r))
    setMenu(false)
    setRoute(r)
    window.scrollTo(0, 0)
  }, [])
  useEdgeSwipe(openMenu)

  const openJob = useCallback((id: string) => go({ name: 'job', id }), [go])
  const initials = (displayName ?? '').trim().split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase()

  const bell = (
    <NotificationBell tone="page" onOpen={n => {
      // The desktop's answer (lib/notificationTarget). The phone has no "Shared with us".
      const target = notificationTarget(n, { isOwnJob: () => true, partnersOn: false })
      if (target?.to === 'job') {
        if (target.conversation) {
          showConversation(user?.id, target.jobId, target.stageId)
          requestJobTab(target.jobId, 'chat')
        }
        go({ name: 'job', id: target.jobId })
      }
      else if (target?.to === 'settings') go({ name: 'settings' })
      else if (target?.to === 'order') go({ name: 'orders', orderId: target.orderId })
      else if (target?.to === 'requests') go({ name: 'orders', requests: true })
    }} />
  )
  const jobScreens = route.name !== 'settings' && route.name !== 'orders'

  return (
    <div className="app-surface theme-page phone-app min-h-[100dvh] bg-bg text-ink" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <PhoneVersionGuard />
      <DeviceReporter />
      <PhoneGlass />
      {/* A job has its own bar (back and its "more"). */}
      {route.name === 'new' ? <PhoneBackBar onBack={back} right={bell} />
        : route.name === 'job' && may.jobs ? null
        : (
          <PhoneTopBar onMenu={openMenu} right={<>
            {bell}
            {route.name !== 'settings' && (
              <button type="button" onClick={() => go({ name: 'settings' })} aria-label={t('mobile.settings')} title={t('mobile.settings')}
                className="phone-round flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {initials || 'W'}
              </button>
            )}
          </>} />
        )}
      <PushTurnOnNotice />

      {jobScreens && !may.jobs && <p className="py-10 text-center text-sm text-page-muted">{t('mobile.noJobs')}</p>}
      {may.jobs && <>
        {route.name === 'home' && <MobileToday go={go} />}
        {route.name === 'my' && <MobileMyJobs onOpen={openJob} />}
        {route.name === 'free' && <MobileFreeSteps onOpen={openJob} />}
        {route.name === 'jobs' && <MobileJobs key={routePath(route)} onOpen={openJob} due={route.due} search={route.search} onClearDue={() => go({ name: 'jobs' })} />}
        {route.name === 'new' && (may.newJob
          ? <MobileNewJob onCreated={id => { history.replaceState(null, '', routePath({ name: 'job', id })); setRoute({ name: 'job', id }); window.scrollTo(0, 0) }} />
          : <p className="py-10 text-center text-sm text-page-muted">{t('jobDetail.readOnly', { perm: t('usePermissions.editJobs') })}</p>)}
        {route.name === 'job' && <MobileJob key={route.id} id={route.id} onClose={back} />}
      </>}
      {route.name === 'settings' && <MobileSettings onWhatsNew={whatsNew.open} />}
      {/* By the right to Orders; a notice about one order opens it, and the database decides. */}
      {route.name === 'orders' && (may.orders || route.orderId || route.requests) && (
        <div className="phone-orders">
          <OrdersView key={routePath(route)} focus={{ orderId: route.orderId, requests: route.requests, n: 1 }} onOpenJob={openJob} />
        </div>
      )}
      {route.name === 'orders' && !(may.orders || route.orderId || route.requests) && <p className="py-10 text-center text-sm text-page-muted">{t('mobile.noJobs')}</p>}
      {menuShown.mounted && <PhoneMenu leaving={menuShown.leaving} may={may} current={route.name} userId={user?.id ?? ''} onGo={goFromMenu} onClose={closeMenu} />}
      {whatsNew.dialog}
    </div>
  )
}
