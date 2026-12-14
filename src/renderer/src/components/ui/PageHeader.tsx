/**
 * A page's header (the 2026 look): the big title, beside it the page's
 * views (a segmented control) and under it an optional line; on the right
 * the page's own controls. Straight on the page, so on-background colours.
 */
import type { ReactNode } from 'react'

export function PageHeader({ title, subtitle, views, actions, className = '' }: {
  title: string
  subtitle?: ReactNode
  /** Beside the title: the page's views (Segmented). */
  views?: ReactNode
  /** On the right: filter chips and the page's own buttons. */
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${className}`} data-page-header>
      <div className="min-w-0">
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-page-ink">{title}</h1>
        {subtitle && <p className="text-sm text-page-muted">{subtitle}</p>}
      </div>
      {views}
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
