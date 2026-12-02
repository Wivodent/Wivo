/**
 * The owner claim code (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.5): 16
 * characters from 32, read back forgivingly, hashed the same everywhere.
 */
import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import {
  CLAIM_ALPHABET, CLAIM_CODE_LENGTH, claimCodeSha256, formatClaimCode, makeClaimCode, normaliseClaimCode, ownerEmail, ownerPasswordOk,
} from './claimCode'

describe('a claim code', () => {
  it('is 16 characters from an alphabet of 32 without I, O, 0 and 1', () => {
    expect(CLAIM_ALPHABET).toHaveLength(32)
    expect(new Set(CLAIM_ALPHABET).size).toBe(32)
    for (const c of 'IO01') expect(CLAIM_ALPHABET).not.toContain(c)
    for (let i = 0; i < 50; i++) {
      const code = makeClaimCode()
      expect(code).toHaveLength(CLAIM_CODE_LENGTH)
      expect([...code].every(c => CLAIM_ALPHABET.includes(c))).toBe(true)
    }
  })

  it('takes every character from the random bytes without bias (the low five bits)', () => {
    expect(makeClaimCode(n => new Uint8Array(n).map((_, i) => i))).toBe(CLAIM_ALPHABET.slice(0, 16))
    expect(makeClaimCode(n => new Uint8Array(n).fill(255))).toBe('9'.repeat(16))
    expect(() => makeClaimCode(() => new Uint8Array(3))).toThrow()
  })

  it('is shown in four groups and read back however it was typed', () => {
    expect(formatClaimCode('K7QM3VXAP9DTHW2C')).toBe('K7QM-3VXA-P9DT-HW2C')
    for (const typed of ['K7QM-3VXA-P9DT-HW2C', 'k7qm 3vxa p9dt hw2c', ' K7QM3VXAP9DTHW2C ']) {
      expect(normaliseClaimCode(typed)).toBe('K7QM3VXAP9DTHW2C')
    }
    for (const bad of ['K7QM-3VXA-P9DT', 'K7QM-3VXA-P9DT-HW2CX', 'K7QM-3VXA-P9DT-HW2O', 'K7QM-3VXA-P9DT-HW21', 42, null, 'x'.repeat(65)]) {
      expect(normaliseClaimCode(bad)).toBeNull()
    }
  })

  it('its hash is the SHA-256 of the normalised code, in lower-case hex', async () => {
    const code = 'K7QM3VXAP9DTHW2C'
    expect(await claimCodeSha256(code)).toBe(createHash('sha256').update(code).digest('hex'))
  })
})

describe('the owner account', () => {
  it('an address with one @ and a dot in its domain, kept in lower case', () => {
    expect(ownerEmail('  Mari@Kliinik.EE ')).toBe('mari@kliinik.ee')
    for (const bad of ['mari', 'mari@kliinik', 'ma ri@kliinik.ee', `${'a'.repeat(250)}@b.ee`, null]) expect(ownerEmail(bad)).toBeNull()
  })

  it('a password of 10 characters at least and 72 bytes at most', () => {
    expect(ownerPasswordOk('123456789')).toBe(false)
    expect(ownerPasswordOk('1234567890')).toBe(true)
    expect(ownerPasswordOk('a'.repeat(72))).toBe(true)
    expect(ownerPasswordOk('a'.repeat(73))).toBe(false)
    expect(ownerPasswordOk('ä'.repeat(37))).toBe(false)
    expect(ownerPasswordOk(undefined)).toBe(false)
  })
})
