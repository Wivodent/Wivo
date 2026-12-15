/**
 * A segmented control (the 2026 look): a white track, the chosen part
 * filled (styles/index.css .segmented). A part may carry a count.
 */
import type { ReactNode } from 'react'

export interface SegmentedItem<K extends string> {
  key: K
  label: string
  /** A count beside the label; nothing when absent or 0. */
  count?: number
  /** Extra attributes for tests and the screenshots. */
  data?: string
}

export function Segmented<K extends string>({ items, value, onChange, label, countTone = 'plain', size = 'md' }: {
  items: readonly SegmentedItem<K>[]
  value: K
  onChange: (key: K) => void
  /** What the parts choose between (read by a screen reader). */
  label: string
  /** 'hand': the count in the free-step chip's colours. */
  countTone?: 'plain' | 'hand'
  /** 'sm': a card's own control (Overview's Today's plan). */
  size?: 'sm' | 'md'
}): ReactNode {
  return (
    <div role="group" aria-label={label} className={size === 'sm' ? 'segmented segmented-sm' : 'segmented'}>
      {items.map(item => {
        const on = item.key === value
        return (
          <button key={item.key} type="button" aria-pressed={on} onClick={() => onChange(item.key)} data-segment={item.data ?? item.key}>
            {item.label}
            {item.count !== undefined && item.count > 0 && (
              <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                on ? 'bg-seg-ink text-seg' : countTone === 'hand' ? 'bg-hand-fill text-hand-ink' : 'bg-ink/[0.08] text-ink-soft'
              }`}>{item.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
