/**
 * Made by scripts/smile-faces.py: do not edit. Each face's mouth opening in
 * its 512 x 512 picture (src/renderer/src/assets/smile/faces): left and right
 * corners, the upper and the lower lip at the middle.
 */
export const FACE_SIZE = 512

export interface FaceMouth { left: number; right: number; top: number; bottom: number }

export const FACE_MOUTHS: Record<string, FaceMouth> = {
  'female-40-tone1': { left: 151.4, right: 365.0, top: 279.4, bottom: 340.1 },
  'female-40-tone2': { left: 159.5, right: 370.8, top: 273.6, bottom: 333.5 },
  'female-40-tone3': { left: 137.5, right: 375.2, top: 290.4, bottom: 342.3 },
  'female-40-tone4': { left: 158.0, right: 368.6, top: 269.9, bottom: 332.1 },
  'female-40-tone5': { left: 143.4, right: 372.3, top: 271.4, bottom: 332.1 },
  'female-40-tone6': { left: 144.1, right: 376.0, top: 268.4, bottom: 335.7 },
  'female-65-tone1': { left: 156.5, right: 365.0, top: 270.6, bottom: 332.8 },
  'female-65-tone2': { left: 155.8, right: 376.0, top: 269.9, bottom: 332.8 },
  'female-65-tone3': { left: 155.1, right: 367.9, top: 269.9, bottom: 330.6 },
  'female-65-tone4': { left: 156.5, right: 375.2, top: 269.2, bottom: 331.3 },
  'female-65-tone5': { left: 145.6, right: 373.0, top: 267.7, bottom: 330.6 },
  'female-65-tone6': { left: 147.0, right: 374.5, top: 264.8, bottom: 330.6 },
  'male-40-tone1': { left: 154.3, right: 370.8, top: 277.2, bottom: 337.2 },
  'male-40-tone1-beard': { left: 148.5, right: 375.2, top: 276.5, bottom: 336.5 },
  'male-40-tone2': { left: 152.9, right: 368.6, top: 272.1, bottom: 337.9 },
  'male-40-tone2-beard': { left: 152.9, right: 370.1, top: 271.4, bottom: 337.2 },
  'male-40-tone3': { left: 146.3, right: 372.3, top: 286.0, bottom: 340.1 },
  'male-40-tone3-beard': { left: 147.0, right: 367.9, top: 286.7, bottom: 340.8 },
  'male-40-tone4': { left: 150.7, right: 371.6, top: 273.6, bottom: 336.5 },
  'male-40-tone4-beard': { left: 149.2, right: 369.4, top: 273.6, bottom: 336.5 },
  'male-40-tone5': { left: 146.3, right: 372.3, top: 273.6, bottom: 332.8 },
  'male-40-tone5-beard': { left: 152.1, right: 372.3, top: 272.1, bottom: 333.5 },
  'male-40-tone6': { left: 136.0, right: 376.0, top: 264.8, bottom: 327.7 },
  'male-40-tone6-beard': { left: 134.6, right: 375.2, top: 264.0, bottom: 327.7 },
  'male-65-tone1': { left: 148.5, right: 371.6, top: 269.2, bottom: 337.2 },
  'male-65-tone1-beard': { left: 149.2, right: 366.4, top: 267.7, bottom: 335.7 },
  'male-65-tone2': { left: 152.9, right: 366.4, top: 270.6, bottom: 334.3 },
  'male-65-tone2-beard': { left: 150.7, right: 365.7, top: 269.9, bottom: 333.5 },
  'male-65-tone3': { left: 142.6, right: 374.5, top: 280.9, bottom: 343.8 },
  'male-65-tone3-beard': { left: 146.3, right: 373.8, top: 279.4, bottom: 343.0 },
  'male-65-tone4': { left: 144.1, right: 373.8, top: 267.7, bottom: 333.5 },
  'male-65-tone4-beard': { left: 143.4, right: 372.3, top: 264.8, bottom: 332.8 },
  'male-65-tone5': { left: 139.7, right: 372.3, top: 268.4, bottom: 332.1 },
  'male-65-tone5-beard': { left: 139.0, right: 372.3, top: 267.7, bottom: 332.1 },
  'male-65-tone6': { left: 141.9, right: 375.2, top: 266.2, bottom: 332.8 },
  'male-65-tone6-beard': { left: 141.9, right: 374.5, top: 266.2, bottom: 332.1 },
}
