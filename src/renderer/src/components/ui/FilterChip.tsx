/**
 * A filter chip on the page (the 2026 look): a white pill, pressed filled
 * (styles/index.css .chip-filter). Its edge 3:1 on the page in every theme.
 */
import type { ReactNode } from 'react'

export function FilterChip({ pressed, onClick, children, icon, data }: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
  icon?: ReactNode
  /** A data attribute's value, for the tests. */
  data?: string
}) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className="chip-filter" data-filter-chip={data}>
      {icon}
      {children}
    </button>
  )
}
