/** A thin progress bar (the 2026 look): the theme's teal on a faint track. */
export function ProgressBar({ done, total, label, className = '' }: {
  done: number
  total: number
  /** Said to a screen reader ("3 of 7 steps done"). */
  label: string
  className?: string
}) {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
      className={`block h-1.5 overflow-hidden rounded-full bg-ink/10 ${className}`}>
      <span className="block h-full rounded-full bg-progress transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </span>
  )
}
