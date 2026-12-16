/**
 * Settings → Language & look → Reduce transparency (lib/glassLight): on this
 * computer only, Wivo Glass without the blur (Glass light). Says when the
 * frame guard turned it on, and the person can turn it back off; with no GPU
 * it is always on here, and says why.
 */
import { useSyncExternalStore } from 'react'
import { glassLightOn, glassLightState, setReduceTransparency, subscribeGlassLight } from '../../lib/glassLight'
import { t } from '@/lib/i18n'

export function ReduceTransparencySection({ phone = false }: {
  /** The phone app's Settings: the same switch, in a phone's words. */
  phone?: boolean
}) {
  const s = useSyncExternalStore(subscribeGlassLight, glassLightState)
  const on = glassLightOn(s)
  return (
    <section data-reduce-transparency>
      <h3 className="text-sm font-semibold text-ink mb-1">{t('glassLight.reduceTransparency')}</h3>
      <p className="text-xs text-ink-faint mb-3 max-w-xl">{t(phone ? 'phone.glass.reduceHelp' : 'glassLight.reduceHelp')}</p>
      <label className={`flex items-center gap-2 text-sm text-ink ${phone ? 'min-h-[44px]' : ''} ${s.gpuOff ? 'opacity-60' : ''}`}>
        <input type="checkbox" role="switch" aria-checked={on} checked={on} disabled={s.gpuOff}
          onChange={e => setReduceTransparency(e.target.checked)} data-reduce-transparency-switch />
        {t('glassLight.reduceTransparency')}
      </label>
      {s.gpuOff && <p className="mt-1.5 max-w-xl text-[11px] text-ink-faint" data-glass-light-why="gpu">{t(phone ? 'phone.glass.gpuOff' : 'glassLight.gpuOff')}</p>}
      {!s.gpuOff && s.reduce && s.auto && (
        <p className="mt-1.5 max-w-xl text-[11px] text-ink-faint" data-glass-light-why="auto">{t(phone ? 'phone.glass.autoOn' : 'glassLight.autoOn')}</p>
      )}
    </section>
  )
}
