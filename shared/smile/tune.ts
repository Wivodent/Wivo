/**
 * The smile's calibration (S2, Kevin 2026-12-04; relative form the same day),
 * set on the dev-only calibration screen (npm run smile:calibrate) and kept
 * in faces.json. Every number is relative to the face's own detected mouth
 * box, so one setting fits every face:
 *
 *   scale  the teeth's width, % of the size the mouth's width gives (100: the
 *          model's mouth span fills the mouth's width)
 *   x      the teeth left or right, % of the mouth's width (+ to the right)
 *   lip    the upper lip's line, up or down, % of the mouth's height (+ down):
 *          the teeth hang from it and its shadow starts there
 *   y      the teeth up or down from the lip line, % of the mouth's height
 *
 * One setting for all faces; a group's (same sex and age) over it; a face's
 * own over both. "Reset to shared" removes a face's own.
 */
export interface FaceTune { scale: number; x: number; y: number; lip: number }

export const NO_TUNE: Readonly<FaceTune> = { scale: 100, x: 0, y: 0, lip: 0 }

/** The sliders' ranges; a value outside is clamped, one that is not a number is none. */
export const TUNE_LIMITS: Readonly<Record<keyof FaceTune, readonly [number, number]>> = {
  scale: [70, 130], x: [-20, 20], y: [-60, 60], lip: [-50, 50],
}

/** A tune as read or sent: numbers in range (one decimal), anything else the default. */
export function tuneOf(v: unknown): FaceTune {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const one = (k: keyof FaceTune): number => {
    const raw = o[k]
    const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : NO_TUNE[k]
    const [lo, hi] = TUNE_LIMITS[k]
    return Math.round(Math.min(hi, Math.max(lo, n)) * 10) / 10
  }
  return { scale: one('scale'), x: one('x'), y: one('y'), lip: one('lip') }
}

export const sameTune = (a: FaceTune, b: FaceTune): boolean => a.scale === b.scale && a.x === b.x && a.y === b.y && a.lip === b.lip

/** A face's group: its sex and age ('female-40'), from its file name ('female-40-tone3-beard'). */
export function groupOf(name: string): string {
  return name.split('-').slice(0, 2).join('-')
}

/** Everything the calibration keeps: the shared setting, the groups' and the faces' own. */
export interface TuneSet {
  all: FaceTune
  groups: Record<string, FaceTune>
  faces: Record<string, FaceTune>
}

const NAME = /^(female|male)-(40|65)(-tone[1-6](-beard)?)?$/

/** A tune set as read: unknown names and broken values dropped. */
export function tuneSetOf(v: unknown): TuneSet {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const map = (m: unknown, ok: (k: string) => boolean): Record<string, FaceTune> => {
    const out: Record<string, FaceTune> = {}
    if (m && typeof m === 'object') for (const [k, t] of Object.entries(m)) if (ok(k)) out[k] = tuneOf(t)
    return out
  }
  return {
    all: tuneOf(o.all),
    groups: map(o.groups, k => NAME.test(k) && k.split('-').length === 2),
    faces: map(o.faces, k => NAME.test(k) && k.split('-').length > 2),
  }
}

export type TuneSource = 'face' | 'group' | 'all'

/** The setting a face is drawn with, and where it comes from. */
export function tuneFor(set: TuneSet, name: string): { tune: FaceTune; from: TuneSource } {
  if (set.faces[name]) return { tune: set.faces[name], from: 'face' }
  const g = set.groups[groupOf(name)]
  if (g) return { tune: g, from: 'group' }
  return { tune: set.all, from: 'all' }
}

/** What a face falls back to without its own setting. */
export function sharedTuneFor(set: TuneSet, name: string): { tune: FaceTune; from: 'group' | 'all' } {
  const g = set.groups[groupOf(name)]
  return g ? { tune: g, from: 'group' } : { tune: set.all, from: 'all' }
}

export type TuneScope = 'face' | 'group' | 'all' | 'reset'

/**
 * Save a setting:
 *   face   this face's own;
 *   group  for every face of this face's group (their own settings removed);
 *   all    for every face (every group's and face's own removed);
 *   reset  this face back to the shared one (its own removed).
 */
export function withScope(set: TuneSet, scope: TuneScope, name: string, tune: unknown): TuneSet {
  const t = tuneOf(tune)
  const g = groupOf(name)
  switch (scope) {
    case 'all': return { all: t, groups: {}, faces: {} }
    case 'group': {
      const faces = Object.fromEntries(Object.entries(set.faces).filter(([n]) => groupOf(n) !== g))
      return { all: set.all, groups: { ...set.groups, [g]: t }, faces }
    }
    case 'face': return { ...set, faces: { ...set.faces, [name]: t } }
    case 'reset': {
      const faces = { ...set.faces }
      delete faces[name]
      return { ...set, faces }
    }
  }
}

/**
 * The first, pixel form (a multiplier, then pixels of the 512 picture) in the
 * relative one, by the face's own mouth box.
 */
export function relativeTune(px: { scale?: number; x?: number; y?: number; lip?: number }, mouth: { left: number; right: number; top: number; bottom: number }): FaceTune {
  const w = mouth.right - mouth.left
  const h = mouth.bottom - mouth.top
  return tuneOf({
    scale: (px.scale ?? 1) * 100,
    x: ((px.x ?? 0) / w) * 100,
    y: ((px.y ?? 0) / h) * 100,
    lip: ((px.lip ?? 0) / h) * 100,
  })
}
