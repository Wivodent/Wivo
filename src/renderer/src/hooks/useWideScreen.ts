/**
 * Is the window at least Tailwind's `xl` (1280 px) wide? For a layout that
 * moves whole pieces between columns, not only their widths (Add Job's What
 * on the left, How and who on the right: StepCase). Without a window (the
 * server-side render of the tests) it is false: the stacked layout.
 */
import { useSyncExternalStore } from 'react'

export const WIDE_QUERY = '(min-width: 1280px)'

const media = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY) : null

function subscribe(onChange: () => void): () => void {
  const m = media()
  if (!m) return () => {}
  m.addEventListener('change', onChange)
  return () => m.removeEventListener('change', onChange)
}

export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, () => media()?.matches ?? false, () => false)
}
