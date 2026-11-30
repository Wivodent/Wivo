/**
 * The fields with nowhere to live.
 *
 * Glaze, texture, the free-text note, any material beyond the first and an
 * item's own stump shade / glaze / texture have no column on `jobs` (the
 * item's own also travel on its work item, `finish`). Rather than a migration plus a JobDetailPanel change for
 * four strings, they are folded into `kirjeldus` — one deterministic function,
 * so the text always reads the same way and the user can see and edit it on the
 * Edit page.
 *
 * This is LOSSY on a round trip: reopening a job cannot reconstruct which line
 * was the glaze. Acceptable because the wizard is create-only. If these ever
 * become first-class data, that is a migration, not a change here.
 */
import type { NewJobState } from './types'
import { baseTypeName } from './types'
import { parseTeeth, teethLabel } from '../case/teeth'

/**
 * The words in front of each folded line. The wizard passes them in the
 * person's language, so an English clinic's job does not read "Glasuur: Matt".
 * The default is the Estonian every older job was written with.
 */
export interface KirjeldusLabels {
  materials: string
  glaze: string
  texture: string
  note: string
  /** In front of an item's own stump shade. Default: the Estonian. */
  stump?: string
  /** A stored glaze or texture value as shown (the stored value is Estonian). */
  finish?: (value: string) => string
}

export const ESTONIAN_KIRJELDUS_LABELS: KirjeldusLabels = {
  materials: 'Materjalid', glaze: 'Glasuur', texture: 'Tekstuur', note: 'Märkus', stump: 'Köndivärv',
}

export function composeKirjeldus(state: NewJobState, labels: KirjeldusLabels = ESTONIAN_KIRJELDUS_LABELS): string | null {
  const L = labels
  const finish = L.finish ?? ((v: string) => v)
  const lines: string[] = []

  const description = state.description.trim()
  if (description) lines.push(description)

  // Only the first material reaches `job.materjal`. The rest live on their own
  // work items and are visible there, but a printed job sheet reads the
  // description — so they are named here too, next to the work they belong to.
  const perType = state.jobTypes
    .map(key => ({ key, m: state.materialByType[key]?.trim() }))
    .filter((x): x is { key: string; m: string } => !!x.m)
  const distinct = new Set(perType.map(x => x.m))
  if (distinct.size > 1) {
    lines.push(`${L.materials}: ${perType.map(x => `${baseTypeName(x.key)} — ${x.m}`).join(', ')}`)
  }

  const glaze = state.glaze?.trim()
  if (glaze) lines.push(`${L.glaze}: ${finish(glaze)}`)

  const texture = state.texture?.trim()
  if (texture) lines.push(`${L.texture}: ${finish(texture)}`)

  // An item with its own stump shade, glaze or texture ("Same for all items"
  // off in its More): one line each, naming its work and its teeth. The lines
  // above stay the job's, for every other item.
  for (const item of state.case?.items ?? []) {
    const f = item.finish
    const parts = [
      f?.dieShade?.trim() ? `${L.stump ?? 'Köndivärv'}: ${f.dieShade.trim()}` : null,
      f?.glaze?.trim() ? `${L.glaze}: ${finish(f.glaze.trim())}` : null,
      f?.texture?.trim() ? `${L.texture}: ${finish(f.texture.trim())}` : null,
    ].filter(Boolean)
    if (parts.length === 0) continue
    const what = [(item.too ?? '').trim(), teethLabel(parseTeeth(item.hambad))].filter(Boolean).join(' ')
    lines.push(`${what ? `${what} — ` : ''}${parts.join(', ')}`)
  }

  const notes = state.notes.trim()
  if (notes) lines.push(`${L.note}: ${notes}`)

  return lines.length > 0 ? lines.join('\n') : null
}
