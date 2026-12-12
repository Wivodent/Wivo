/**
 * sql/172: a clinic's database may follow the shared channel's `beta` list
 * (docs/PLAN-SELF-SERVE-ONBOARDING.md 5.3). The channel is still set once,
 * by `wivo-update` (wivo_instance_create), and never changes after; nothing
 * but stable, beta and test is a channel.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { freshDb } from './harness'

describe('sql/172, the beta channel', () => {
  it('an instance may be made on beta, and its channel never changes', async () => {
    const db = await freshDb()
    await db.query(`select public.wivo_instance_create('beta')`)
    expect((await db.query(`select channel from public.wivo_instance`)).rows).toEqual([{ channel: 'beta' }])
    await expect(db.query(`update public.wivo_instance set channel = 'stable'`)).rejects.toThrow(/nothing else changes/)
    await expect(db.query(`select public.wivo_instance_create('stable')`)).rejects.toThrow(/already an instance/)
  }, 120_000)

  it('stable and test still work; anything else is refused', async () => {
    for (const ok of ['stable', 'test']) {
      const db = await freshDb()
      await db.query(`select public.wivo_instance_create($1)`, [ok])
      expect((await db.query(`select channel from public.wivo_instance`)).rows).toEqual([{ channel: ok }])
    }
    const db = await freshDb()
    await expect(db.query(`select public.wivo_instance_create('nightly')`)).rejects.toThrow(/wivo_instance_channel_check/)
  }, 120_000)

  it('the migration is ASCII only and adds no table or function', () => {
    const text = readFileSync(join(__dirname, '..', '172_beta_channel.sql'))
    expect([...text].every(b => b < 128)).toBe(true)
    expect(text.toString('utf8')).not.toMatch(/create\s+(or\s+replace\s+)?(table|function)/i)
  })
})
