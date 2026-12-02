/**
 * How a tooth chart is used, the same on the mouth map and the square chart:
 *   - pointer: a press and release on one tooth is a click (it adds the
 *     tooth to the selection or takes it off: toothSelection.ts; shift: a
 *     range; ctrl / cmd: the same as a click, also with a brush on);
 *     pressing and moving across teeth of one
 *     jaw sweeps a range, applied on release as ONE change (one Undo);
 *   - right-click, or a long press with a finger or pen, opens the menu;
 *   - `holdToSelect` (the Network order form on a phone): a finger sweeps only
 *     after holding a tooth, so a swipe over the chart scrolls the page; a tap
 *     takes one tooth, hold and slide takes several, hold and let go opens
 *     the menu. A mouse is as above;
 *   - a chart that is only shown (disabled) never keeps the page from scrolling;
 *   - keyboard: arrows move along a jaw and Up / Down to the other, Home /
 *     End, Enter / Space is a click (with Shift: range), the context-menu key
 *     or Shift+F10 opens the menu.
 * A tooth is any element with `data-case-fdi` inside the chart's root.
 */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react'
import { archOf, span } from '@shared/case'
import type { Mods } from './useCaseEditor'

const LONG_PRESS_MS = 500
/** How long a finger holds a tooth before sliding sweeps (holdToSelect). */
export const HOLD_MS = 350

export function useChartInput({ rootRef, upper, lower, disabled, holdToSelect, onTooth, onSweep, onMenu }: {
  rootRef: RefObject<HTMLElement>
  /** The jaws' teeth in the order they are drawn, left to right (mirrored in dentist view). */
  upper: readonly number[]
  lower: readonly number[]
  disabled?: boolean
  holdToSelect?: boolean
  onTooth: (tooth: number, mods: Mods) => void
  onSweep: (teeth: number[], start: number) => void
  onMenu: (tooth: number, x: number, y: number) => void
}) {
  const [focusTooth, setFocusTooth] = useState<number>(11)
  const [preview, setPreview] = useState<number[]>([])
  // `held`: holdToSelect, the finger has held the tooth long enough; sliding now sweeps, letting go opens the menu.
  const press = useRef<{ tooth: number; mods: Mods; sweeping: boolean; long: boolean; timer: number | null; pointerId: number; hold: boolean; held: boolean } | null>(null)

  useEffect(() => {
    const toothAt = (x: number, y: number): number | null => {
      const el = document.elementFromPoint(x, y)?.closest('[data-case-fdi]')
      if (!el || !rootRef.current?.contains(el)) return null
      const n = Number(el.getAttribute('data-case-fdi'))
      return Number.isInteger(n) ? n : null
    }
    const move = (e: PointerEvent) => {
      const p = press.current
      if (!p || e.pointerId !== p.pointerId || p.long) return
      // holdToSelect: before the hold a moving finger is the page's (it scrolls; the browser cancels this press).
      if (p.hold && !p.held) return
      const over = toothAt(e.clientX, e.clientY)
      if (over == null || archOf(over) !== archOf(p.tooth)) return
      if (over !== p.tooth || p.sweeping) {
        if (!p.sweeping && p.timer) { clearTimeout(p.timer); p.timer = null }
        p.sweeping = true
        setPreview(span(p.tooth, over))
      }
    }
    const up = (e: PointerEvent) => {
      const p = press.current
      if (!p || e.pointerId !== p.pointerId) return
      if (p.timer) clearTimeout(p.timer)
      press.current = null
      if (p.long) return
      // Held and let go where it began: the menu (as a long press is without holdToSelect).
      if (p.held && !p.sweeping) {
        setPreview([])
        const el = rootRef.current?.querySelector(`[data-case-fdi="${p.tooth}"]`)
        const r = el?.getBoundingClientRect()
        onMenu(p.tooth, r ? r.left + r.width / 2 : e.clientX, r ? r.bottom : e.clientY)
        return
      }
      if (p.sweeping) {
        const over = toothAt(e.clientX, e.clientY)
        const end = over != null && archOf(over) === archOf(p.tooth) ? over : null
        setPreview(prev => {
          const teeth = end != null ? span(p.tooth, end) : prev
          if (teeth.length > 0) onSweep(teeth, p.tooth)
          return []
        })
        return
      }
      onTooth(p.tooth, p.mods)
    }
    const cancel = (e: PointerEvent) => {
      const p = press.current
      if (!p || e.pointerId !== p.pointerId) return
      if (p.timer) clearTimeout(p.timer)
      press.current = null
      setPreview([])
    }
    // holdToSelect: once held, the finger's moves are the sweep's, not the page's scroll.
    const touchMove = (e: TouchEvent) => { if (press.current?.held && e.cancelable) e.preventDefault() }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('touchmove', touchMove, { passive: false })
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', touchMove)
    }
  }, [onTooth, onSweep, onMenu, rootRef])

  function pointerDown(e: React.PointerEvent<HTMLButtonElement>, tooth: number) {
    if (disabled || e.button === 2) return
    if (e.pointerType === 'mouse') e.preventDefault()
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* not captured */ }
    const target = e.currentTarget
    const hold = !!holdToSelect && e.pointerType !== 'mouse'
    const p = { tooth, mods: { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }, sweeping: false, long: false, timer: null as number | null, pointerId: e.pointerId, hold, held: false }
    if (hold) {
      p.timer = window.setTimeout(() => {
        p.held = true
        p.timer = null
        setPreview([tooth])
        try { navigator.vibrate?.(10) } catch { /* not on this device */ }
      }, HOLD_MS)
    } else if (e.pointerType !== 'mouse') {
      p.timer = window.setTimeout(() => {
        p.long = true
        const r = target.getBoundingClientRect()
        onMenu(tooth, r.left + r.width / 2, r.bottom)
      }, LONG_PRESS_MS)
    }
    press.current = p
    setFocusTooth(tooth)
  }

  function focusOn(tooth: number) {
    setFocusTooth(tooth)
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-case-fdi="${tooth}"]`)?.focus()
  }

  function keyDown(e: ReactKeyboardEvent<HTMLButtonElement>, tooth: number) {
    const row = archOf(tooth) === 'upper' ? upper : lower
    const other = archOf(tooth) === 'upper' ? lower : upper
    const i = row.indexOf(tooth)
    if (e.key === 'ArrowRight' && i < row.length - 1) { e.preventDefault(); focusOn(row[i + 1]) }
    else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); focusOn(row[i - 1]) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const toLower = e.key === 'ArrowDown'
      if ((toLower && archOf(tooth) === 'upper') || (!toLower && archOf(tooth) === 'lower')) {
        e.preventDefault()
        focusOn(other[Math.min(i, other.length - 1)])
      }
    } else if (e.key === 'Home') { e.preventDefault(); focusOn(row[0]) }
    else if (e.key === 'End') { e.preventDefault(); focusOn(row[row.length - 1]) }
    else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      onMenu(tooth, r.left + r.width / 2, r.bottom)
    }
  }

  /** The props every tooth button gets. */
  const toothProps = (tooth: number) => ({
    'data-case-fdi': tooth,
    tabIndex: tooth === focusTooth ? 0 : -1,
    disabled,
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => pointerDown(e, tooth),
    // A click from the keyboard (detail 0); the pointer's is handled on release.
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail === 0) onTooth(tooth, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }) },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => { e.preventDefault(); if (!disabled) onMenu(tooth, e.clientX, e.clientY) },
    onKeyDown: (e: ReactKeyboardEvent<HTMLButtonElement>) => keyDown(e, tooth),
    onFocus: () => setFocusTooth(tooth),
  })

  /**
   * The teeth's touch-action: a sweep may start at once ('none'), or the page
   * scrolls until a tooth is held (holdToSelect), or the chart is only shown.
   */
  const touchAction: 'none' | 'pan-x pan-y' = disabled || holdToSelect ? 'pan-x pan-y' : 'none'

  return { focusTooth, preview, toothProps, touchAction }
}
