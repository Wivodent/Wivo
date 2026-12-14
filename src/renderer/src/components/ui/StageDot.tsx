/**
 * A step's dot in a column header (the 2026 look, docs/design/2026-look/01):
 * the stage's own colour, which the clinic picks (stage.hex). A mark beside
 * the step's name, never the only thing that says which step it is.
 */
export function StageDot({ hex }: { hex?: string | null }) {
  return (
    <span className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${hex ? '' : 'bg-ink-muted'}`}
      style={hex ? { backgroundColor: hex } : undefined} aria-hidden="true" data-stage-dot />
  )
}
