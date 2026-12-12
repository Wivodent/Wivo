/**
 * Whether the screen has had no pointer, key or touch for `minutes` (test
 * finding T9: an Accept screen left idle asks for a 4-digit PIN). 0 or less:
 * never idle. `active` false: not watched (and not idle). `wake()` starts the
 * clock again, after the PIN was right.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const

export function useIdle(minutes: number, active: boolean): { idle: boolean; wake: () => void } {
  const [idle, setIdle] = useState(false)
  const last = useRef(Date.now())
  const watching = active && minutes > 0

  useEffect(() => {
    if (!watching) { setIdle(false); return }
    last.current = Date.now()
    const mark = () => { last.current = Date.now() }
    EVENTS.forEach(e => window.addEventListener(e, mark, { passive: true, capture: true }))
    const timer = window.setInterval(() => {
      if (Date.now() - last.current >= minutes * 60_000) setIdle(true)
    }, 15_000)
    return () => {
      EVENTS.forEach(e => window.removeEventListener(e, mark, { capture: true }))
      window.clearInterval(timer)
    }
  }, [watching, minutes])

  const wake = useCallback(() => { last.current = Date.now(); setIdle(false) }, [])
  return { idle: watching && idle, wake }
}
