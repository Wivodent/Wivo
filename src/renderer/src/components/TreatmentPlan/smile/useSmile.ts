/**
 * The smile illustration's pictures, made once per face, teeth, size and
 * label (smileRender, loaded only when the first picture is asked for: three
 * and the faces stay out of the main bundle) and kept for the session.
 */
import { useEffect, useState } from 'react'
import { faceName, smileTeethKey, type SmileFace, type SmileTooth } from '@shared/smile'

export interface SmileAsk {
  face: SmileFace
  teeth: readonly SmileTooth[]
  size: number
  stamp: string
}

export type SmileState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'unavailable' }

const keyOf = (a: SmileAsk) => [faceName(a.face), a.size, a.stamp, smileTeethKey(a.teeth)].join('|')
const cache = new Map<string, Promise<string>>()

/** The picture as a PNG data URL; rejects when this computer cannot draw it. */
export function smileImage(a: SmileAsk): Promise<string> {
  const k = keyOf(a)
  let p = cache.get(k)
  if (!p) {
    p = import('./smileRender').then(m => m.renderSmile(a))
    p.catch(() => cache.delete(k))
    if (cache.size >= 40) cache.delete(cache.keys().next().value as string)
    cache.set(k, p)
  }
  return p
}

/** One state per ask, in order; null asks are 'none'. */
export function useSmileImages(asks: readonly (SmileAsk | null)[]): SmileState[] {
  const keys = asks.map(a => (a ? keyOf(a) : ''))
  const joined = keys.join('#')
  const [done, setDone] = useState<ReadonlyMap<string, SmileState>>(() => new Map())
  useEffect(() => {
    let live = true
    for (const a of asks) {
      if (!a) continue
      const k = keyOf(a)
      smileImage(a).then(
        url => { if (live) setDone(m => new Map(m).set(k, { status: 'ready', url })) },
        () => { if (live) setDone(m => new Map(m).set(k, { status: 'unavailable' })) },
      )
    }
    return () => { live = false }
    // The asks are the same while their keys are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined])
  return keys.map(k => (k ? done.get(k) ?? { status: 'loading' } : { status: 'none' }))
}
