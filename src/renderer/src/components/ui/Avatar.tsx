/**
 * A person's initials in a circle (the 2026 look): on a job card's foot, the
 * top bar and the sidebar's account block. `title` names the person.
 */
import { initialsOf } from '../../lib/cardProgress'

const SIZE = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-sm',
} as const

/** What it sits on: a card (the job card's foot) or the page (the top bar), each with its own ink. */
const TONE = {
  card: 'bg-ink/[0.08] text-ink',
  page: 'bg-page-ink/[0.1] text-page-ink',
} as const

export function Avatar({ name, size = 'xs', tone = 'card', title, className = '' }: {
  name: string | null | undefined
  size?: keyof typeof SIZE
  tone?: keyof typeof TONE
  /** The tooltip; the name when absent. */
  title?: string
  className?: string
}) {
  return (
    <span title={title ?? name ?? undefined} aria-label={title ?? name ?? undefined} role="img" data-avatar
      className={`inline-flex flex-shrink-0 items-center justify-center rounded-full font-bold ${TONE[tone]} ${SIZE[size]} ${className}`}>
      {initialsOf(name)}
    </span>
  )
}
