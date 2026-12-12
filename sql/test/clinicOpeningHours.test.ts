/**
 * sql/205 (Kevin, 2026-12-04; S5): booking a plan's visits warns when the
 * slot is taken or outside the clinic's hours. clinic_opening_hours() gives
 * the hours and the chairs from the booking settings to someone who may read
 * the calendar, and nothing else from them (the website's payment settings
 * stay with owners and admins); another clinic's hours never.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, grant, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let doctor: string
let noCalendar: string
let other: string

const BRONEERING = {
  tooajad: { 1: [{ algus: '08:00', lopp: '16:00' }], 2: [{ algus: '10:00', lopp: '18:00' }] },
  pausid: [{ algus: '12:00', lopp: '12:30' }], puhkused: ['2026-12-24'], kohti: 2, samm: 15,
  visiiditasu: 25, valuuta: 'EUR', tagasiUrl: 'https://clinic.example/back', automaatKinnitus: true,
}

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Other')
  doctor = await createUser(db, 'Dr Kask')
  noCalendar = await createUser(db, 'Assistant')
  other = await createUser(db, 'Dr Other')
  for (const [id, t] of [[doctor, A], [noCalendar, A], [other, B]] as const) {
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [t.clinicId, id])
  }
  await grant(db, A, doctor, ['visits.read'])
  await grant(db, B, other, ['visits.read'])
  await db.query(`insert into public.clinic_settings (clinic_id, broneering) values ($1, $2::jsonb)
                  on conflict (clinic_id) do update set broneering = excluded.broneering`, [A.clinicId, JSON.stringify(BRONEERING)])
}, 120_000)

const hours = async (id: string) =>
  (await rowsAs<{ h: Record<string, unknown> | null }>(db, { id }, `select public.clinic_opening_hours() as h`))[0].h

describe('the clinic’s opening hours for booking a plan visit', () => {
  it('someone who may read the calendar gets the hours, breaks, closed days, chairs and step, and nothing else', async () => {
    const h = await hours(doctor)
    expect(h).toEqual({ tooajad: BRONEERING.tooajad, pausid: BRONEERING.pausid, puhkused: BRONEERING.puhkused, kohti: 2, samm: 15 })
    expect(JSON.stringify(h)).not.toMatch(/visiiditasu|tagasiUrl|valuuta|automaatKinnitus|example/)
  })

  it('without visits.read: nothing', async () => {
    expect(await hours(noCalendar)).toBeNull()
  })

  it('another clinic’s member gets their own clinic’s (none set), never this one’s', async () => {
    expect(await hours(other)).toBeNull()
  })

  it('a clinic that has set no hours: nothing', async () => {
    await db.query(`update public.clinic_settings set broneering = '{}'::jsonb where clinic_id = $1`, [A.clinicId])
    expect(await hours(doctor)).toBeNull()
    await db.query(`update public.clinic_settings set broneering = $2::jsonb where clinic_id = $1`, [A.clinicId, JSON.stringify(BRONEERING)])
  })
})
