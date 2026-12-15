/**
 * The round "i" next to a heading: the long explanation lives behind it, so
 * the screen itself carries only the short words.
 *
 * Opens on click (not hover: a hover tooltip is gone before an older reader
 * has finished reading it), closes on a second click, Escape or a click
 * anywhere else. The bubble is drawn at the body's level (ui/Layer), so no
 * card can cover it; the button names it (aria-controls) for a screen reader.
 */
import { useId, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { Floating } from './Layer'

export function InfoButton({ label, text, align = 'left' }: {
  /** What the button is about, for the screen reader: "Help: patient". */
  label: string
  text: string
  /** Which edge of the button the bubble lines up with. */
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()

  return (
    <span className="relative inline-flex">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(o => !o)}
        className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          open ? 'border-accent bg-accent-light text-accent-dark' : 'border-ink-faint/40 bg-bg-card text-ink-muted hover:text-ink hover:border-ink-faint'
        }`}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      <Floating anchor={button} open={open} onClose={() => setOpen(false)} placement={align === 'right' ? 'bottom-end' : 'bottom-start'}
        data="info-bubble" className="w-72 max-w-[80vw]">
        <span
          id={id}
          role="note"
          className="block rounded-xl border border-ink-faint/25 bg-bg-card shadow-card p-3 text-sm leading-relaxed text-ink-soft font-normal normal-case tracking-normal whitespace-normal"
        >
          {text}
        </span>
      </Floating>
    </span>
  )
}
