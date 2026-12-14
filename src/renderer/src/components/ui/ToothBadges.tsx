import { t } from '@/lib/i18n'

interface ToothBadgesProps {
  hambad: string | null
  max?: number
  /**
   * FDI numbers that sit on an IMPLANT, comma-separated. Those chips are drawn
   * dark with a screw mark.
   *
   * On an implant bridge only two or three of the units carry it and the rest
   * are pontics, and that difference decides the screw cost — so a row of
   * identical numbers is a row that hides the one thing worth seeing.
   */
  implantaadid?: string | null
}

const split = (s: string | null | undefined): string[] =>
  (s ?? '').split(',').map(part => part.trim()).filter(Boolean)

export function ToothBadges({ hambad, max = 4, implantaadid }: ToothBadgesProps) {
  if (!hambad) return null

  const teeth = split(hambad)
  const implants = new Set(split(implantaadid))

  const visible = teeth.slice(0, max)
  const extra = teeth.length - max

  return (
    <div className="flex flex-wrap gap-1" data-teeth>
      {visible.map((tooth) => {
        const isImplant = implants.has(tooth)
        return (
          <span
            key={tooth}
            title={isImplant ? t('ui.toothOnAnImplant', { tooth }) : undefined}
            // The 2026 look: a small white box with a hairline, the number in the card's ink.
            className={`relative inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1.5 text-[12px] font-semibold tabular-nums leading-none ${
              isImplant
                ? 'border-ink bg-ink text-bg-card'
                : 'border-line bg-bg-card text-ink'
            }`}
          >
            {tooth}
            {/* A dot, not an icon: these chips are 20px tall and sit five to a
                board card, where anything with strokes turns to mud. */}
            {isImplant && (
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-hand-edge ring-1 ring-bg-card"
              />
            )}
          </span>
        )
      })}
      {extra > 0 && (
        <span className="inline-flex h-6 items-center text-[12px] font-semibold text-ink-muted px-1 leading-none">
          +{extra}
        </span>
      )}
    </div>
  )
}
