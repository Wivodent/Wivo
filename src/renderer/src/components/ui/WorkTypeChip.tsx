/**
 * A work type's chip (the 2026 look): a pill in the type's own colour, its
 * text the colour mixed with the card's ink so it stays readable on the tint
 * in every theme. The type colours are data (Settings → Prices), not the theme's.
 */
export function WorkTypeChip({ label, hex, className = '' }: { label: string; hex: string; className?: string }) {
  return (
    <span className={`inline-flex max-w-full items-center truncate rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${className}`}
      style={{ backgroundColor: `${hex}1f`, color: `color-mix(in srgb, ${hex} 62%, rgb(var(--c-ink)))` }}>
      {label}
    </span>
  )
}
