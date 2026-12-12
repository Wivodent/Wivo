/**
 * sql/182 (docs/PLAN-PATIENT-CARD.md, "What needs a migration" 4): a visit
 * names its teeth (visits.teeth), so a tooth's history lists its visits. The
 * teeth are part of the visit: read and written exactly as the visit
 * (visits.read / visits.write, the clinic, no patient-role login, the second
 * factor). Only FDI teeth. An old build (2.4.0) reads visits with `select *`,
 * creates them without teeth and saves its form without emptying them.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-visit-teeth.sql'), 'utf8')

async function member(d: PGlite, t: Tenant, name: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'assistant' where id = $2`, [t.clinicId, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

describe('visits.teeth (sql/182)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let desk: string, viewer: string, noVisits: string, patientLogin: string
  let patient: string, visit: string

  const teethAs = (who: string | 'anon', mfa = true) =>
    rowsAs<{ teeth: number[] }>(db, who === 'anon' ? 'anon' : { id: who, mfa }, `select teeth from public.visits where id = $1`, [visit])
      .catch((e: Error) => e.message)

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    desk = await member(db, A, 'Front Desk', ['visits.read', 'visits.write'])
    viewer = await member(db, A, 'Viewer', ['visits.read'])
    noVisits = await member(db, A, 'No visits', ['patients.read'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Mari Maasikas') returning id`, [A.clinicId])).rows[0].id
    visit = (await rowsAs<{ id: string }>(db, { id: desk },
      `insert into public.visits (clinic_id, patient_id, patsient, algus, teeth) values ($1, $2, 'Mari Maasikas', now(), '{21,22}') returning id`,
      [A.clinicId, patient]))[0].id
  }, 120_000)

  it('visits.write saves the teeth with the visit; visits.read reads them', async () => {
    expect(await teethAs(viewer)).toEqual([{ teeth: [21, 22] }])
    await rowsAs(db, { id: desk }, `update public.visits set teeth = '{21,22,11}' where id = $1`, [visit])
    expect(await teethAs(desk)).toEqual([{ teeth: [21, 22, 11] }])
    expect(await rowsAs(db, { id: viewer }, `update public.visits set teeth = '{}' where id = $1 returning 1`, [visit])).toEqual([])
  })

  it('a tooth\'s visits: the ones naming it', async () => {
    await rowsAs(db, { id: desk }, `insert into public.visits (clinic_id, patient_id, patsient, algus, teeth) values ($1, $2, 'Mari Maasikas', now(), '{36}')`, [A.clinicId, patient])
    const on21 = await rowsAs<{ id: string }>(db, { id: viewer }, `select id from public.visits where patient_id = $1 and teeth @> '{21}'`, [patient])
    expect(on21.map(r => r.id)).toEqual([visit])
  })

  it('without visits.read, another clinic, a patient-role login, anon and a password-only session: nothing, no change', async () => {
    expect(await teethAs(noVisits)).toEqual([])
    expect(await teethAs(B.ownerId)).toEqual([])
    expect(await teethAs(patientLogin)).toEqual([])
    expect(await teethAs('anon')).toMatch(/permission denied/)
    expect(await teethAs(desk, false)).toEqual([])
    for (const who of [B.ownerId, patientLogin, noVisits]) {
      expect(await rowsAs(db, { id: who }, `update public.visits set teeth = '{11}' where id = $1 returning 1`, [visit])).toEqual([])
    }
    expect(await rowsAs(db, { id: desk, mfa: false }, `update public.visits set teeth = '{11}' where id = $1 returning 1`, [visit])).toEqual([])
    expect((await db.query<{ teeth: number[] }>(`select teeth from public.visits where id = $1`, [visit])).rows[0].teeth).toEqual([21, 22, 11])
  })

  it('only FDI teeth', async () => {
    for (const bad of ['{19}', '{51}', '{0}', '{99}']) {
      expect(await errorAs(db, { id: desk }, `update public.visits set teeth = $2 where id = $1`, [visit, bad])).toMatch(/visits_teeth_valid/)
    }
    expect(await errorAs(db, { id: desk }, `update public.visits set teeth = null where id = $1`, [visit])).toMatch(/null/)
  })

  it('an old build: `select *` has them; a visit it creates has none; saving its form keeps them', async () => {
    const whole = await rowsAs<Record<string, unknown>>(db, { id: desk }, `select * from public.visits where id = $1`, [visit])
    expect(whole[0]).toMatchObject({ patsient: 'Mari Maasikas', teeth: [21, 22, 11] })
    // 2.4.0's VisitForm: patient, name, referrer, type, start, length, note, state.
    await rowsAs(db, { id: desk },
      `update public.visits set patient_id = $2, patsient = 'Mari Maasikas', arst = 'Dr Luks', tyyp = 'Kontroll', algus = now(),
         kestus_min = 45, markus = 'Moved', staatus = 'saabunud', updated_at = now() where id = $1`, [visit, patient])
    expect((await db.query<{ teeth: number[]; kestus_min: number }>(`select teeth, kestus_min from public.visits where id = $1`, [visit])).rows[0])
      .toEqual({ teeth: [21, 22, 11], kestus_min: 45 })
    const made = await rowsAs<Record<string, unknown>>(db, { id: desk },
      `insert into public.visits (clinic_id, patient_id, patsient, arst, tyyp, algus, kestus_min, markus, staatus)
       values ($1, $2, 'Mari Maasikas', null, null, now(), 30, null, 'planeeritud') returning *`, [A.clinicId, patient])
    expect(made[0].teeth).toEqual([])
  })

  it('the read-only check passes', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.map(r => r.check).join('\n')).toContain('visits naming teeth: 2 of 3')
  })
})
