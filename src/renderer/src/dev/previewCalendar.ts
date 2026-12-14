/**
 * DEV ONLY: the calendar preview's made-up visits (?page=calendar, the 2026
 * look's 05): this week, Monday to Friday, a dozen visits of the default visit
 * types. Names are made up; the types by their place in DEFAULT_VISIT_TYPES
 * (their names are the clinic's own words, read as data).
 */
import { DEFAULT_VISIT_TYPES } from '../config/visitTypes'

const type = (i: number) => DEFAULT_VISIT_TYPES[i].nimi
const monday = (() => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
})()
const at = (day: number, h: number, m = 0) => {
  const d = new Date(monday)
  d.setDate(d.getDate() + day)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

let n = 0
const visit = (day: number, h: number, m: number, min: number, who: string, kind: number, doctor: string | null) => ({
  id: `v-${++n}`, patient_id: null, patsient: who, arst: doctor, tyyp: type(kind), algus: at(day, h, m), kestus_min: min,
  markus: null, staatus: 'planeeritud', teeth: [], created_at: at(-7, 9), updated_at: at(-7, 9),
})

export const CALENDAR_VISITS = [
  visit(0, 9, 0, 60, 'Anna Kalnina', 1, 'Dr. Ozola'),
  visit(0, 10, 30, 90, 'Janis Ozols', 5, 'Dr. Berzins'),
  visit(0, 13, 0, 120, 'Liga Berzina', 2, 'Dr. Berzins'),
  visit(0, 16, 0, 30, 'Peteris Liepa', 0, null),
  visit(1, 8, 30, 60, 'Ilze Krumina', 0, null),
  visit(1, 10, 0, 90, 'Test Test', 3, 'Dr. Berzins'),
  visit(1, 12, 30, 60, 'Ruta Kalna', 1, null),
  visit(1, 15, 0, 120, 'Edgars Vitols', 5, 'Dr. Berzins'),
  visit(2, 9, 0, 120, 'Marta Zarina', 2, 'Dr. Berzins'),
  visit(2, 11, 30, 60, 'Oskars Lapa', 1, null),
  visit(2, 14, 0, 90, 'Kristine Abolina', 5, 'Dr. Ozola'),
  visit(3, 8, 0, 60, 'Nikolai Reisman', 0, null),
  visit(3, 9, 30, 90, 'Dace Priede', 5, 'Dr. Berzins'),
  visit(3, 13, 0, 60, 'Ainars Eglitis', 1, null),
  visit(3, 14, 30, 150, 'Sandra Roze', 2, 'Dr. Berzins'),
  visit(4, 9, 0, 60, 'Valdis Sprogis', 1, null),
  visit(4, 11, 0, 90, 'Inese Luse', 3, 'Dr. Berzins'),
  visit(4, 15, 0, 60, 'Gunta Ziema', 0, null),
]
