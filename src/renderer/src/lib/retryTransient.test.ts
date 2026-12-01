/** Mark done, one click (test copy 2026-12-01): a try that timed out or lost its connection is made once more. */
import { describe, it, expect, vi } from 'vitest'
import { isTransient, retryTransient } from './retryTransient'

describe('retryTransient', () => {
  it('knows a timeout, a lock, a lost connection; not a refusal or a rule', () => {
    for (const e of [{ code: '57014' }, { code: '40P01' }, { code: '55P03' }, { status: 504 }, new TypeError('Failed to fetch'), { message: 'NetworkError when attempting to fetch resource.' }]) {
      expect(isTransient(e), JSON.stringify(e)).toBe(true)
    }
    for (const e of [{ code: '42501' }, { code: '22023', message: 'This step waits for an earlier step' }, null, { status: 400 }]) {
      expect(isTransient(e), JSON.stringify(e)).toBe(false)
    }
  })

  it('a timed-out first try is made once more; the second answer counts', async () => {
    const call = vi.fn().mockRejectedValueOnce({ code: '57014', message: 'canceling statement due to statement timeout' }).mockResolvedValueOnce('done')
    expect(await retryTransient(call)).toBe('done')
    expect(call).toHaveBeenCalledTimes(2)
  })

  it('never more than twice; any other error at once', async () => {
    const slow = vi.fn().mockRejectedValue({ code: '57014' })
    await expect(retryTransient(slow)).rejects.toEqual({ code: '57014' })
    expect(slow).toHaveBeenCalledTimes(2)
    const refused = vi.fn().mockRejectedValue({ code: '42501' })
    await expect(retryTransient(refused)).rejects.toEqual({ code: '42501' })
    expect(refused).toHaveBeenCalledTimes(1)
  })
})
