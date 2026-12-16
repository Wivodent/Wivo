import { describe, expect, it } from 'vitest'
import { createHash, webcrypto } from 'node:crypto'
import { fillInsecureCrypto } from './lanCrypto'

describe('npm run phone:test: crypto over http', () => {
  const insecure = () => ({
    getRandomValues: (a: Uint8Array) => webcrypto.getRandomValues(a),
  }) as { getRandomValues: (a: Uint8Array) => Uint8Array; randomUUID?: () => string; subtle?: { digest: (a: string, d: Uint8Array) => Promise<ArrayBuffer> } }

  it('fills in a version 4 UUID', () => {
    const c = insecure()
    fillInsecureCrypto(c)
    const a = c.randomUUID!()
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(c.randomUUID!()).not.toBe(a)
  })

  it('fills in SHA-256, the same bytes as the real one, and nothing else', async () => {
    const c = insecure()
    fillInsecureCrypto(c)
    const data = new Uint8Array(5000).map((_, i) => i % 251)
    expect(Buffer.from(await c.subtle!.digest('SHA-256', data)).toString('hex'))
      .toBe(createHash('sha256').update(data).digest('hex'))
    await expect(c.subtle!.digest('SHA-512', data)).rejects.toThrow(/not available/)
  })

  it('leaves a browser that has them alone', () => {
    const randomUUID = () => 'own'
    const subtle = {}
    const c = { getRandomValues: (a: Uint8Array) => a, randomUUID, subtle }
    fillInsecureCrypto(c)
    expect(c.randomUUID).toBe(randomUUID)
    expect(c.subtle).toBe(subtle)
  })
})
