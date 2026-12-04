/**
 * Each face's own data (S1, S2; Kevin 2026-12-04), in faces.json next to the
 * pictures (src/renderer/src/assets/smile/faces):
 *
 * - mouth: the mouth opening, measured from the picture's own transparent hole
 *   (scripts/smile-face-data.py): the teeth are placed by each face's box
 *   (its centre, its width, its lip line), never by numbers shared by all.
 * - sclera: the white of the eyes (CIELAB), which sets how white A1 is drawn
 *   and the photo's white balance (shared/smile faceShadeLab).
 * - tune: the hand corrections from the calibration screen (npm run
 *   smile:calibrate, dev only): the teeth's scale, x and y in pixels, and the
 *   lip line's height in pixels.
 */
import data from '../../../assets/smile/faces/faces.json'
import { tuneOf, type FaceTune, type Sclera } from '@shared/smile'

export { NO_TUNE, TUNE_LIMITS, tuneOf, type FaceTune } from '@shared/smile'

export const FACE_SIZE = 512

export interface FaceMouth { left: number; right: number; top: number; bottom: number }
export interface FaceData { mouth: FaceMouth; sclera: Sclera | null; tune: FaceTune }

export const FACES: Readonly<Record<string, FaceData>> = Object.fromEntries(
  Object.entries((data as { faces: Record<string, { mouth: FaceMouth; sclera: Sclera | null; tune?: unknown }> }).faces)
    .map(([name, f]) => [name, { mouth: f.mouth, sclera: f.sclera, tune: tuneOf(f.tune) }]),
)
