/**
 * Glass light (Kevin 2026-12-15): Wivo Glass without the backdrop blur, its
 * surfaces more opaque (<html data-glass="solid">, styles/index.css). Wivo
 * Glass is the default from 2.6.0, and blur costs a slow computer its speed:
 *
 * - **Reduce transparency** (Settings → Language & look), per device: on, it
 *   forces Glass light here; a person can turn it on or off.
 * - **The guard**: for about 3 s after the first page is shown, the frame
 *   times are sampled. Consistently slow (median over 25 ms) turns Reduce
 *   transparency on for this computer, remembered, with a one-time notice;
 *   the switch then says it was turned on automatically, and turning it off
 *   is respected (the guard never runs again once a person has chosen).
 * - **No GPU** (Electron's hardware acceleration off, a remote desktop, a
 *   software renderer; lib/glassSupport): always Glass light.
 *
 * Kept on this computer (localStorage), never on the profile: the same
 * person's fast desktop and slow laptop each keep their own.
 */
export const GLASS_LIGHT_KEY = 'wivo.glassLight'

export interface GlassLightPref {
  /** Glass light is on here (by the switch or the guard). */
  reduce: boolean
  /** The guard turned it on; the person has not touched the switch since. */
  auto: boolean
  /** The person used the switch: the guard leaves this computer alone. */
  chosen: boolean
  /** The guard's one-time notice was seen (or there was none to see). */
  noticeSeen: boolean
}

export interface GlassLightState extends GlassLightPref {
  /** No GPU to blur with: Glass light whatever the switch says. */
  gpuOff: boolean
}

const NONE: GlassLightPref = { reduce: false, auto: false, chosen: false, noticeSeen: true }

function storage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

function read(): GlassLightPref {
  try {
    const raw = storage()?.getItem(GLASS_LIGHT_KEY)
    if (!raw) return NONE
    const p = JSON.parse(raw) as Partial<GlassLightPref>
    return { reduce: p.reduce === true, auto: p.auto === true, chosen: p.chosen === true, noticeSeen: p.noticeSeen !== false }
  } catch {
    return NONE
  }
}

let state: GlassLightState = { ...read(), gpuOff: false }
const listeners = new Set<() => void>()

function update(next: Partial<GlassLightState>) {
  state = { ...state, ...next }
  try {
    const { reduce, auto, chosen, noticeSeen } = state
    storage()?.setItem(GLASS_LIGHT_KEY, JSON.stringify({ reduce, auto, chosen, noticeSeen }))
  } catch { /* storage refused: it holds for this session */ }
  if (typeof document !== 'undefined') applyGlassMode(document)
  listeners.forEach(l => l())
}

/** For useSyncExternalStore: the same object until something changes. */
export const glassLightState = (): GlassLightState => state
export function subscribeGlassLight(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Whether this computer draws Glass light now. */
export const glassLightOn = (s: GlassLightState = state): boolean => s.reduce || s.gpuOff

/** Marks <html>: data-glass="solid" for Glass light, nothing otherwise. */
export function applyGlassMode(doc: Document): void {
  const root = doc.documentElement
  if (glassLightOn()) root.dataset.glass = 'solid'
  else delete root.dataset.glass
}

/** lib/glassSupport at start: no GPU to blur with. */
export function setGpuOff(off: boolean): void {
  if (state.gpuOff !== off) update({ gpuOff: off })
  else if (typeof document !== 'undefined') applyGlassMode(document)
}

/** The Reduce transparency switch. A choice of the person's own: the guard leaves this computer alone from then on. */
export function setReduceTransparency(on: boolean): void {
  update({ reduce: on, auto: false, chosen: true, noticeSeen: true })
}

/** The guard's notice was read. */
export function dismissGlassNotice(): void {
  update({ noticeSeen: true })
}

/** The guard's verdict: enough frames, and their median over 25 ms. */
export const SLOW_MEDIAN_MS = 25
export function framesAreSlow(deltas: readonly number[]): boolean {
  // A frame over a second long is the window hidden or the computer busy elsewhere, not drawing.
  const real = deltas.filter(d => d > 0 && d < 1000)
  if (real.length < 20) return false
  const sorted = [...real].sort((a, b) => a - b)
  const mid = sorted.length / 2
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2
  return median > SLOW_MEDIAN_MS
}

export interface GuardDeps {
  raf: (cb: (time: number) => void) => number
  cancel: (id: number) => void
  /** The theme on screen now: the guard samples Wivo Glass only. */
  theme: () => string | undefined
  /** Whether the window is hidden (no frames are drawn then). */
  hidden: () => boolean
  durationMs?: number
}

const browserDeps = (): GuardDeps => ({
  raf: cb => requestAnimationFrame(cb),
  cancel: id => cancelAnimationFrame(id),
  theme: () => document.documentElement.dataset.theme,
  hidden: () => document.visibilityState === 'hidden',
})

/**
 * Samples the frames for about 3 s (once, after the first page is shown) and
 * turns Glass light on for this computer when they are consistently slow.
 * Does nothing where it is already on, where the person chose, or outside
 * Wivo Glass. Returns a stop.
 */
export function startGlassGuard(deps: GuardDeps = browserDeps()): () => void {
  if (state.chosen || glassLightOn() || deps.theme() !== 'glass' || deps.hidden()) return () => {}
  const duration = deps.durationMs ?? 3000
  const deltas: number[] = []
  let first: number | null = null
  let last: number | null = null
  let id = 0
  let stopped = false
  const frame = (time: number) => {
    if (stopped) return
    if (first === null) first = time
    if (last !== null) deltas.push(time - last)
    last = time
    if (time - first < duration) { id = deps.raf(frame); return }
    if (deps.theme() === 'glass' && !deps.hidden() && !state.chosen && framesAreSlow(deltas)) {
      update({ reduce: true, auto: true, noticeSeen: false })
    }
  }
  id = deps.raf(frame)
  return () => { stopped = true; deps.cancel(id) }
}

/** A phone with this much memory or less (navigator.deviceMemory, GB) gets Glass light without waiting for the guard. */
export const SMALL_DEVICE_GB = 2

/**
 * The phone app, at start: a phone the browser says is small is slow with
 * blur. As the guard's verdict: on once, said once, and a person's own choice
 * on the switch wins. A browser that does not tell (Safari) leaves it to the guard.
 */
export function glassLightForSmallDevice(memoryGb: number | undefined, theme: string | undefined): void {
  if (state.chosen || glassLightOn() || theme !== 'glass') return
  if (typeof memoryGb !== 'number' || memoryGb > SMALL_DEVICE_GB) return
  update({ reduce: true, auto: true, noticeSeen: false })
}

/** Tests only: start over from what this computer has stored. */
export function resetGlassLightForTests(): void {
  state = { ...read(), gpuOff: false }
}
