/**
 * The desktop start's "first screen ready" (lib/firstScreen, which says what
 * that means), and what the window shows when it has taken too long.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import wivoLogo from '../assets/Wivo Logo.png'
import {
  SETTLE_MS, afterDrawn, firstScreenDrawn, isFirstScreenReady, sendFirstScreen, subscribeFirstScreen,
} from '../lib/firstScreen'
import { t } from '@/lib/i18n'

/** Renders nothing. Mounted with a screen that can be the first one; `when` false while it still waits for something. */
export function FirstScreen({ when = true }: { when?: boolean }) {
  useEffect(() => {
    if (!when || isFirstScreenReady()) return
    let cancel = () => {}
    const timer = setTimeout(() => { cancel = afterDrawn(firstScreenDrawn) }, SETTLE_MS)
    return () => { clearTimeout(timer); cancel() }
  }, [when])
  return null
}

/**
 * Over everything, when the main process says the start has taken too long
 * and until a real first screen is drawn. The app keeps loading underneath:
 * if it gets there, this goes away by itself.
 */
export function StartTimeout() {
  const [late, setLate] = useState(false)
  const ready = useSyncExternalStore(subscribeFirstScreen, isFirstScreenReady)
  useEffect(() => window.wivo?.onStartTimeout?.(() => setLate(true)), [])
  const up = late && !ready
  // Drawn first, then the window may open on it.
  useEffect(() => (up ? afterDrawn(sendFirstScreen) : undefined), [up])

  if (!up) return null
  return (
    <div data-start-timeout role="alert"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-nav-bg p-6">
      <div className="w-full max-w-sm space-y-4 rounded-2xl bg-bg-card p-6 text-center shadow-panel">
        <img src={wivoLogo} alt="Wivo" className="mx-auto h-16 w-16 rounded-xl" />
        <h1 className="text-base font-semibold text-ink">{t('startup.slowTitle')}</h1>
        <p className="text-sm text-ink-soft">{t('startup.slowBody')}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary w-full justify-center">
          {t('startup.tryAgain')}
        </button>
      </div>
    </div>
  )
}
