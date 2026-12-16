/**
 * Glass light's guard and its one-time notice (lib/glassLight). Mounted once
 * with the signed-in app (App.tsx): when it mounts the first page is on
 * screen, so the guard samples the frames from the next one for about 3 s.
 * If they were slow, Wivo Glass is drawn light on this computer from then on,
 * and this says so once, with where to change it.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { Sparkles, X } from 'lucide-react'
import { dismissGlassNotice, glassLightState, startGlassGuard, subscribeGlassLight } from '../lib/glassLight'
import { whenWindowOpens } from '../lib/firstScreen'
import { t } from '@/lib/i18n'
import { Layer } from './ui/Layer'

export function GlassLightNotice() {
  const s = useSyncExternalStore(subscribeGlassLight, glassLightState)

  useEffect(() => {
    // After the first page has been drawn and the window is open (on a desktop
    // start it loads hidden): two frames on, then the guard's 3 s.
    let stop = () => {}
    let a = 0
    const unwait = whenWindowOpens(() => {
      a = requestAnimationFrame(() => { const b = requestAnimationFrame(() => { stop = startGlassGuard() }); stop = () => cancelAnimationFrame(b) })
    })
    return () => { unwait(); cancelAnimationFrame(a); stop() }
  }, [])

  if (!s.auto || s.noticeSeen) return null
  return (
    <Layer>
      <div role="status" data-glass-light-notice
        className="fixed bottom-4 right-4 z-toast w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-bg-card p-4 shadow-panel">
        <div className="flex items-start gap-3">
          <Sparkles size={16} className="mt-0.5 flex-shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold text-ink">{t('glassLight.noticeTitle')}</p>
            <p className="text-xs text-ink-soft">{t('glassLight.noticeBody')}</p>
          </div>
          <button type="button" onClick={dismissGlassNotice} aria-label={t('glassLight.ok')}
            className="-mr-1 -mt-1 rounded-lg p-1 text-ink-muted hover:bg-bg-sidebar hover:text-ink">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={dismissGlassNotice} className="btn-primary text-xs">{t('glassLight.ok')}</button>
        </div>
      </div>
    </Layer>
  )
}
