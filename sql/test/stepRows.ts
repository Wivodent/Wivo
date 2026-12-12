/**
 * Step rows with their own times, for sql/185 and sql/186's tests
 * (stepDurations, readyEstimate): a job with exactly the step rows given (the
 * insert trigger's own removed), the audit entries the node functions write,
 * and the lab's working-hours setting.
 */
import type { PGlite } from '@electric-sql/pglite'
import type { Tenant } from './harness'

export interface NodeSpec {
  key: string
  pos: number
  items?: string[] | null
  started?: string | null
  done?: string | null
  by?: string | null
  skipped?: string | null
  people?: string[]
}

export interface Item { id: string; too: string; hambad: string }

/** A job of clinic T made at `made`, with exactly these step rows (each made when the job was). */
export async function stepJob(db: PGlite, T: Tenant, made: string, items: Item[], nodes: NodeSpec[], due: string | null = null): Promise<{ id: string; nodes: string[] }> {
  const id = (await db.query<{ id: string }>(
    `insert into public.jobs (clinic_id, patsient, work_items, created_at, job_code, valmis_aeg)
     values ($1, 'P', $2::jsonb, $3::timestamptz, $4, $5::timestamptz) returning id`,
    [T.clinicId, JSON.stringify(items), made, `T-${Math.random().toString(36).slice(2, 8)}`, due])).rows[0].id
  await db.query(`delete from public.job_stage where job_id = $1`, [id])
  const ids: string[] = []
  for (const n of nodes) {
    const sid = (await db.query<{ id: string }>(
      `insert into public.job_stage (org_id, job_id, stage_key, position, work_item_ids, started_at, started_by, done_at, done_by, skipped_at, created_at)
       values ($1, $2, $3, $4, $5::text[], $6::timestamptz, case when $6::timestamptz is null then null else $7::uuid end, $8::timestamptz, $9::uuid, $10::timestamptz, $11::timestamptz)
       returning id`,
      [T.clinicId, id, n.key, n.pos, n.items ?? null, n.started ?? null, n.by ?? null, n.done ?? null, n.by ?? null, n.skipped ?? null, made])).rows[0].id
    for (const p of n.people ?? []) {
      await db.query(`insert into public.job_stage_person (job_stage_id, profile_id, org_id) values ($1, $2, $3)`, [sid, p, T.clinicId])
    }
    ids.push(sid)
  }
  return { id, nodes: ids }
}

/** An audit entry at a given moment, as the node functions write them. */
export async function stepAudit(db: PGlite, T: Tenant, jobId: string, action: string, detail: Record<string, unknown>, at: string): Promise<void> {
  await db.query(`insert into public.audit_log (org_id, user_id, action, object, detail, at) values ($1, null, $2, $3, $4::jsonb, $5::timestamptz)`,
    [T.clinicId, action, 'job:' + jobId, JSON.stringify(detail), at])
}

/** clinic_settings.calendar with the working hours (null: sent as not set) and the usual step hours. */
export async function setLabHours(db: PGlite, T: Tenant, hours: unknown, stepHours?: Record<string, number>): Promise<void> {
  const cal = { ajajoonAlgus: 7, labHours: hours ?? null, ...(stepHours ? { stepHours } : {}) }
  await db.query(`insert into public.clinic_settings (clinic_id, calendar) values ($1, $2::jsonb)
                  on conflict (clinic_id) do update set calendar = excluded.calendar`, [T.clinicId, JSON.stringify(cal)])
}
