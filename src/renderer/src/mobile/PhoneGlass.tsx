/**
 * Wivo Glass on the phone, with the desktop's Glass light (lib/glassLight):
 * no GPU or a small phone draws it without blur, and so does a phone whose
 * frames are slow. The guard looks twice: once the first screen is drawn, and
 * at the first scroll, which is where blur costs a phone. Said once, with
 * where to change it (Settings → Reduce transparency).
 */
import { useEffect, useSyncExternalStore } from 'react'
import { Sparkles } from 'lucide-react'
import {
  dismissGlassNotice, glassLightForSmallDevice, glassLightState, startGlassGuard, subscribeGlassLight,
} from '../lib/glassLight'
import { markGlassSupport } from '../lib/glassSupport'
import { Layer } from '../components/ui/Layer'
import { t } from '@/lib/i18n'

export function PhoneGlass({ noticeBody }: {
  /** What the notice says, where the switch is not in Settings (Wivo Network: Profile). */
  noticeBody?: string
}) {
  const s = useSyncExternalStore(subscribeGlassLight, glassLightState)

  useEffect(() => {
    markGlassSupport()
    glassLightForSmallDevice((navigator as { deviceMemory?: number }).deviceMemory, document.documentElement.dataset.theme)
    let stop = () => {}
    let a = requestAnimationFrame(() => { a = requestAnimationFrame(() => { stop = startGlassGuard() }) })
    const onScroll = () => { stop(); stop = startGlassGuard() }
    window.addEventListener('scroll', onScroll, { passive: true, once: true })
    return () => {
      cancelAnimationFrame(a)
      window.removeEventListener('scroll', onScroll)
      stop()
    }
  }, [])

  if (!s.auto || s.noticeSeen) return null
  return (
    <Layer>
      <div role="status" data-glass-light-notice
        className="fixed inset-x-4 z-toast rounded-2xl border border-line bg-bg-card p-4 shadow-panel"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 5.75rem)' }}>
        <div className="flex items-start gap-3">
          <Sparkles size={18} className="mt-0.5 flex-shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold text-ink">{t('phone.glass.noticeTitle')}</p>
            <p className="text-[13px] text-ink-soft">{noticeBody ?? t('phone.glass.noticeBody')}</p>
          </div>
        </div>
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={dismissGlassNotice} className="btn-primary min-h-[44px] px-5 text-sm">{t('glassLight.ok')}</button>
        </div>
      </div>
    </Layer>
  )
}
