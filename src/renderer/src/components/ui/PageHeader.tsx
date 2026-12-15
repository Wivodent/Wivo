/**
 * A page's header (the 2026 look; Overview v2, 11): the big title with a
 * teal accent bar on its left and an optional line under it (the date on
 * Overview), beside it the page's views (a segmented control); on the right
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
      <div className="relative min-w-0 pl-5">
        <span className="page-title-bar absolute left-0 top-1 bottom-1 w-1.5 rounded-full" aria-hidden="true" data-page-title-bar />
        <h1 className="type-page text-page-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-[14px] font-normal text-page-muted">{subtitle}</p>}
      </div>
      {views}
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
