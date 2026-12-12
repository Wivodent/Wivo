/**
 * Each face's own data (S1, S2; Kevin 2026-12-04), in faces.json next to the
 * pictures (src/renderer/src/assets/smile/faces):
 *
 * - mouth: the mouth opening, measured from the picture's own transparent hole
 *   (scripts/smile-face-data.py): the teeth are placed by each face's box
 *   (its centre, its width, its lip line), never by numbers shared by all.
 * - display (the file's): the display brightness, set on the same screen;
 *   the chips (config/vita.ts) and the picture both show the shades through
 *   it (shared/smile/shade.ts displayLab). Nothing is read from a face's
 *   picture for the colour: no exposure or white balance per face.
 * - crop (the file's): the picture's framing, the lower face, relative to each
 *   mouth box (shared/smile/crop.ts), set on the same screen.
 * - tune (the file's, not a face's): the calibration from the dev-only screen
 *   (npm run smile:calibrate), relative to each mouth box: one setting for
 *   all faces, a group's (same sex and age), a face's own (shared/smile/tune.ts).
 */
import data from '../../../assets/smile/faces/faces.json'
import { cropOf, displayOf, tuneFor, tuneSetOf, type FaceTune, type ShadeDisplay, type SmileCrop, type TuneSet, type TuneSource } from '@shared/smile'

export { NO_TUNE, TUNE_LIMITS, tuneOf, type FaceTune } from '@shared/smile'

export const FACE_SIZE = 512

export interface FaceMouth { left: number; right: number; top: number; bottom: number }
export interface FaceData { mouth: FaceMouth; tune: FaceTune; tuneFrom: TuneSource }

const file = data as unknown as { tune?: unknown; display?: unknown; crop?: unknown; faces: Record<string, { mouth: FaceMouth }> }

/** The calibration as committed. */
export const TUNES: TuneSet = tuneSetOf(file.tune)

/** The framing as committed (shared/smile/crop.ts): the lower face only, no eyes. */
export const CROP: SmileCrop = cropOf(file.crop)

/** The display brightness as committed: the chips and the picture use it. */
export const SHADE_DISPLAY: ShadeDisplay = displayOf(file.display)

export const FACES: Readonly<Record<string, FaceData>> = Object.fromEntries(
  Object.entries(file.faces).map(([name, f]) => {
    const { tune, from } = tuneFor(TUNES, name)
    return [name, { mouth: f.mouth, tune, tuneFrom: from }]
  }),
)
