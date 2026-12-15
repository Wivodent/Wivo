/**
 * The app's layers (Kevin 2026-12-15). Everything that floats is drawn at the
 * body's level, never inside the card or panel it was opened from: a card is
 * its own stacking context (Glass's backdrop-filter, a transform, an
 * animation) and a later card painted over a dropdown inside an earlier one
 * (the bell's list under Outstanding and Production). A backdrop-filter also
 * makes its element the frame of every position:fixed thing inside it, so a
 * dialog opened from a frosted card was held inside that card.
 *
 * One z-index scale, tokens in styles/index.css (Tailwind z-page … z-toast):
 *   page 0 · topbar 100 · peek 200 (the open icon menu) · popover 300 ·
 *   modal 400 · modal-popover 500 (a dropdown inside a dialog) · toast 600.
 * A dialog drawn by another dialog steps one higher (z-modal is 401 inside
 * it), so it is on top even when both open in the same moment; dialogs side by
 * side stack by when they opened.
 *
 *   <Layer>            a dialog, a full-screen page, a side panel: at the body.
 *   <Floating anchor>  a dropdown, a popover, a tooltip, a menu: at the body,
 *                      placed by its anchor, closed by a click outside or Escape.
 */
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type CSSProperties, type ReactNode, type RefObject,
} from 'react'
import { createPortal } from 'react-dom'

const noSubscribe = () => () => {}
/**
 * True in the app, false while React renders on the server (the tests'
 * renderToStaticMarkup cannot draw a portal): there the layer is drawn in place.
 */
export function useCanPortal(): boolean {
  return useSyncExternalStore(noSubscribe, () => typeof document !== 'undefined', () => false)
}

/**
 * A floating box drawn by another one (the Calendar's filter holds filter
 * menus; a menu may open a dialog) sits elsewhere in the body, not inside it.
 * It tells every box it was opened from that it is theirs, so a click in it is
 * not "outside" them, and Escape closes only the innermost.
 */
type Register = (el: HTMLElement, on: boolean) => void
const ParentLayer = createContext<Register | null>(null)
/** How many Layers deep this one is drawn: each steps its dialogs and toasts one higher. */
const LayerDepth = createContext(0)

function useOwnLayers(): { inside: (n: Node) => boolean; hasChild: () => boolean; register: Register } {
  const parent = useContext(ParentLayer)
  const children = useRef(new Set<HTMLElement>())
  const register = useCallback<Register>((el, on) => {
    if (on) children.current.add(el); else children.current.delete(el)
    parent?.(el, on)
  }, [parent])
  const inside = useCallback((n: Node) => [...children.current].some(c => c.contains(n)), [])
  const hasChild = useCallback(() => children.current.size > 0, [])
  return { inside, hasChild, register }
}

/** Tells the boxes this one was opened from that it exists. */
function useTellParent(el: RefObject<HTMLElement | null>, on: boolean) {
  const parent = useContext(ParentLayer)
  useLayoutEffect(() => {
    const node = el.current
    if (!parent || !on || !node) return
    parent(node, true)
    return () => parent(node, false)
  }, [parent, on, el])
}

/**
 * A dialog, a full-screen page or a side panel, drawn at the body's level. Its
 * own root keeps its position:fixed and takes z-modal (or z-toast); the marker
 * around it takes no box (display: contents) and tells the stylesheet that
 * what is inside is on a layer (Glass draws its cards solid).
 */
export function Layer({ children }: { children: ReactNode }) {
  const can = useCanPortal()
  const own = useRef<HTMLDivElement>(null)
  useTellParent(own, true)
  const { register } = useOwnLayers()
  const depth = useContext(LayerDepth)
  // The marker takes no box, but what is inside inherits its steps.
  const steps = depth > 0
    ? { '--z-modal': `calc(400 + ${depth})`, '--z-toast': `calc(600 + ${depth})` } as CSSProperties
    : undefined
  const marked = (
    <div ref={own} data-layer="" style={{ display: 'contents', ...steps }}>
      <LayerDepth.Provider value={depth + 1}>
        <ParentLayer.Provider value={register}>{children}</ParentLayer.Provider>
      </LayerDepth.Provider>
    </div>
  )
  return can ? createPortal(marked, document.body) : marked
}

/** A point or box on screen to place by, when no element is there (a point on a chart's curve). */
export type VirtualAnchor = { getBoundingClientRect: () => { top: number; bottom: number; left: number; right: number; width: number; height: number } }

export type Placement = 'bottom-start' | 'bottom-end' | 'bottom' | 'top-start' | 'top-end' | 'top'

/** Whether an element sits inside a dialog or a panel (something position:fixed): its dropdowns go above it. */
function insideFixed(el: Element | null): boolean {
  for (let n = el?.parentElement ?? null; n && n !== document.body; n = n.parentElement) {
    if (getComputedStyle(n).position === 'fixed') return true
  }
  return false
}

/** Where a floating box of this size goes by its anchor: flipped when it does not fit, held inside the window. */
export function placeFloating(
  a: { top: number; bottom: number; left: number; right: number; width: number },
  box: { width: number; height: number },
  placement: Placement, offset: number,
  view: { width: number; height: number },
): { top: number; left: number } {
  const M = 8
  const wantTop = placement.startsWith('top')
  const below = a.bottom + offset
  const above = a.top - offset - box.height
  const fitsBelow = below + box.height <= view.height - M
  const fitsAbove = above >= M
  const top = wantTop ? (fitsAbove || !fitsBelow ? above : below) : (fitsBelow || !fitsAbove ? below : above)
  const align = placement.endsWith('start') ? 'start' : placement.endsWith('end') ? 'end' : 'center'
  const left = align === 'start' ? a.left : align === 'end' ? a.right - box.width : a.left + a.width / 2 - box.width / 2
  return {
    top: Math.max(M, Math.min(top, view.height - box.height - M)),
    left: Math.max(M, Math.min(left, view.width - box.width - M)),
  }
}

/**
 * A dropdown, popover, tooltip or menu, at the body's level on the popover
 * layer (above a dialog when opened from one), placed by its anchor and kept
 * there while the page scrolls or the window changes size. A click outside it
 * and its anchor, or Escape, calls onClose (a tooltip has none).
 */
export function Floating({
  anchor, open, onClose, placement = 'bottom-start', offset = 8, matchWidth = false,
  className = '', style, children, role, label, data = 'floating',
}: {
  anchor: RefObject<HTMLElement | null> | HTMLElement | VirtualAnchor | null
  open: boolean
  onClose?: () => void
  placement?: Placement
  offset?: number
  /** As wide as its anchor (a search field's results). */
  matchWidth?: boolean
  className?: string
  style?: CSSProperties
  children: ReactNode
  role?: string
  label?: string
  /** Its data-* name, for tests and screenshots. */
  data?: string
}) {
  const can = useCanPortal()
  const box = useRef<HTMLDivElement>(null)
  const { inside, hasChild, register } = useOwnLayers()
  useTellParent(box, open)
  const [pos, setPos] = useState<{ top: number; left: number; width?: number; z: string } | null>(null)
  const anchorBox = useCallback((): HTMLElement | VirtualAnchor | null => (anchor && 'current' in anchor ? anchor.current : anchor), [anchor])
  const anchorEl = useCallback((): HTMLElement | null => {
    const a = anchorBox()
    return a instanceof HTMLElement ? a : null
  }, [anchorBox])

  const place = useCallback(() => {
    const a = anchorBox()
    const el = box.current
    if (!a || !el) return
    const r = a.getBoundingClientRect()
    const width = matchWidth ? r.width : undefined
    const size = { width: width ?? el.offsetWidth, height: el.offsetHeight }
    const at = placeFloating(r, size, placement, offset, { width: window.innerWidth, height: window.innerHeight })
    setPos(p => {
      const z = p?.z ?? (a instanceof HTMLElement && insideFixed(a) ? 'var(--z-modal-popover)' : 'var(--z-popover)')
      return p && p.top === at.top && p.left === at.left && p.width === width && p.z === z ? p : { ...at, width, z }
    })
  }, [anchorBox, matchWidth, placement, offset])

  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    place()
  }, [open, place])

  // Kept by its anchor while anything scrolls or the window or the box changes size.
  useEffect(() => {
    if (!open) return
    let frame = 0
    const again = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place) }
    window.addEventListener('scroll', again, true)
    window.addEventListener('resize', again)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(again) : null
    if (box.current) ro?.observe(box.current)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', again, true); window.removeEventListener('resize', again); ro?.disconnect() }
  }, [open, place])

  // Closed by a click outside it and its anchor, or by Escape (focus back on the anchor).
  useEffect(() => {
    if (!open || !onClose) return
    const down = (e: PointerEvent) => {
      const t = e.target as Node
      if (box.current?.contains(t) || anchorEl()?.contains(t) || inside(t)) return
      onClose()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || hasChild()) return
      e.stopPropagation()
      onClose()
      anchorEl()?.focus?.()
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true) }
  }, [open, onClose, anchorEl, inside, hasChild])

  if (!open) return null
  const body = (
    <div ref={box} role={role} aria-label={label} data-floating="" {...(data !== 'floating' ? { [`data-${data}`]: '' } : {})}
      className={className}
      style={{
        position: 'fixed', top: pos?.top ?? 0, left: pos?.left ?? 0, width: pos?.width,
        zIndex: pos?.z ?? 'var(--z-popover)',
        // Measured first, then shown where it belongs (no flash at the corner).
        visibility: pos ? undefined : 'hidden',
        ...style,
      }}>
      <ParentLayer.Provider value={register}>{children}</ParentLayer.Provider>
    </div>
  )
  return can ? createPortal(body, document.body) : body
}
