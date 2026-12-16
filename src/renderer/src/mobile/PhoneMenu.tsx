/**
 * The phone app's menu (docs/design/2026-look/mobile-v2): the whole screen in
 * navy with soft light waves, big places to go, the last jobs opened on this
 * phone, and New job, search and Settings at the thumb. Closed by the ✕, a
 * swipe to the left, the phone's Back, or by going somewhere. How it opens and
 * closes is in styles/index.css ("The menu").
 */
import { useEffect, useRef, type CSSProperties } from 'react'
import background from '../assets/illustrations/phone-menu-bg.webp'
import { useQuery } from '@tanstack/react-query'
import { Briefcase, Home, Layers, Package, Plus, Search, Settings, User, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Layer } from '../components/ui/Layer'
import { phoneMenuItems, type PhoneMay, type PhoneMenuKey } from './menu'
import { recentJobIds } from './recentJobs'
import type { Route } from './route'
import { WivoMark } from './ui'
import { t } from '@/lib/i18n'

const PLACES: Record<PhoneMenuKey, { icon: typeof Home; label: () => string }> = {
  home: { icon: Home, label: () => t('phone.menu.today') },
  my: { icon: User, label: () => t('phone.menu.myJobs') },
  free: { icon: Layers, label: () => t('phone.menu.freeSteps') },
  jobs: { icon: Briefcase, label: () => t('phone.menu.jobs') },
  // The desktop sidebar's icon for Orders.
  orders: { icon: Package, label: () => t('phone.menu.orders') },
}

// Fetched with the app, so the first opening does not wait for it.
if (typeof Image !== 'undefined') new Image().src = background

/** Its turn in the opening: each comes in a little after the one before. */
const turn = (i: number) => ({ '--i': i }) as CSSProperties

interface RecentRow { id: string; patsient: string | null; job_code: string | null }

function useRecentJobs(userId: string): RecentRow[] {
  const ids = recentJobIds(userId)
  const { data = [] } = useQuery<RecentRow[]>({
    queryKey: ['jobs', 'phone-recent', userId, ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const { data: rows, error } = await supabase.from('jobs').select('id, patsient, job_code').in('id', ids)
      if (error) throw error
      return (rows ?? []) as RecentRow[]
    },
  })
  // In the order they were opened; a job deleted or no longer mine to see drops out.
  return ids.flatMap(id => data.filter(r => r.id === id))
}

export function PhoneMenu({ may, current, userId, leaving = false, onGo, onClose }: {
  /** Closed, and fading out: still drawn, no longer in the way. */
  leaving?: boolean
  may: PhoneMay
  current: Route['name']
  userId: string
  onGo: (r: Route) => void
  onClose: () => void
}) {
  const recent = useRecentJobs(may.jobs ? userId : '')
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => { close.current?.focus({ preventScroll: true }) }, [])
  // The page behind stays where it is while the menu is up.
  useEffect(() => {
    if (leaving) return
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = was }
  }, [leaving])

  const touch = useRef<{ x: number; y: number } | null>(null)
  const items = phoneMenuItems(may)

  return (
    <Layer>
      <div role="dialog" aria-modal="true" aria-label={t('phone.menu.label')} data-phone-menu
        data-leaving={leaving || undefined} aria-hidden={leaving || undefined}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }}
        onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
        onTouchEnd={e => {
          const from = touch.current
          touch.current = null
          if (!from) return
          const dx = e.changedTouches[0].clientX - from.x
          const dy = e.changedTouches[0].clientY - from.y
          if (dx < -60 && Math.abs(dx) > Math.abs(dy) * 1.5) onClose()
        }}
        className="phone-menu fixed inset-0 z-modal flex flex-col text-white"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <div className="phone-menu-bg" style={{ backgroundImage: `url("${background}")` }} aria-hidden="true" />
        <div className="relative mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-4">
          <div className="phone-menu-head flex items-center justify-between pl-2">
            <span className="flex items-center gap-2.5">
              <WivoMark size={36} />
              <span className="text-[30px] font-bold leading-none tracking-tight">Wivo</span>
            </span>
            <button ref={close} type="button" onClick={onClose} aria-label={t('phone.menu.close')}
              className="phone-frost flex h-12 w-12 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <X size={26} aria-hidden="true" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4">
            <nav aria-label={t('phone.menu.label')} className="flex flex-col gap-0.5">
              {items.map((key, i) => {
                const { icon: Icon, label } = PLACES[key]
                const on = key === current
                return (
                  <button key={key} type="button" data-phone-menu-item={key} aria-current={on ? 'page' : undefined}
                    onClick={() => onGo({ name: key })} style={turn(i)}
                    className={`phone-menu-in flex min-h-[52px] items-center gap-4 rounded-2xl px-5 text-left text-[23px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${on ? 'phone-frost' : 'border border-transparent active:bg-white/10'}`}>
                    <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
                    {label()}
                  </button>
                )
              })}
            </nav>

            {recent.length > 0 && (
              <section className="phone-menu-in mt-6" style={turn(items.length)}>
                <h2 className="px-5 pb-2 text-xs font-bold uppercase tracking-[0.14em] text-white/70">{t('phone.menu.recent')}</h2>
                <ul className="phone-frost divide-y divide-white/10 overflow-hidden rounded-2xl" data-phone-recent>
                  {recent.map(j => (
                    <li key={j.id}>
                      <button type="button" onClick={() => onGo({ name: 'job', id: j.id })}
                        className="flex min-h-[48px] w-full items-center gap-3 px-4 py-2 text-left active:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
                        <User size={20} className="flex-shrink-0 text-white/80" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{j.patsient || '—'}</span>
                        <span className="max-w-[46%] flex-shrink-0 truncate font-mono text-[11px] text-white/70">{j.job_code}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="phone-menu-up flex items-center justify-between gap-3 pt-2" style={turn(items.length + 1)}>
            {may.newJob ? (
              <button type="button" onClick={() => onGo({ name: 'new' })} data-phone-new-job
                className="phone-menu-new flex min-h-[54px] items-center gap-2 rounded-full px-6 text-[19px] font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
                <Plus size={22} aria-hidden="true" /> {t('mobile.newJob')}
              </button>
            ) : <span />}
            <span className="flex items-center gap-1 rounded-full bg-white p-1 text-[#1b2140] shadow-panel">
              {may.jobs && (
                <button type="button" onClick={() => onGo({ name: 'jobs', search: true })} aria-label={t('phone.menu.search')} title={t('phone.menu.search')}
                  className="flex h-[46px] w-[46px] items-center justify-center rounded-full active:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2140]">
                  <Search size={24} aria-hidden="true" />
                </button>
              )}
              <button type="button" onClick={() => onGo({ name: 'settings' })} aria-label={t('mobile.settings')} title={t('mobile.settings')}
                className="flex h-[46px] w-[46px] items-center justify-center rounded-full active:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2140]">
                <Settings size={24} aria-hidden="true" />
              </button>
            </span>
          </div>
        </div>
      </div>
    </Layer>
  )
}
