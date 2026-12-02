/**
 * A licence's signature, checked in a browser (the web app's connection,
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §4.4; RIGA-GO-LIVE.md B1.7). The same
 * bytes and the same keys as the desktop's check in src/main/license.ts, with
 * WebCrypto's Ed25519 instead of Node's crypto.
 *
 * `subtle` is passed in, so the test runs it with Node's own WebCrypto.
 */
import { LICENCE_PUBLIC_KEYS } from './keys'
import { parseToken, signingInput, type LicencePayload } from './token'

const hexBytes = (hex: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array((hex.match(/../g) ?? []).map(b => parseInt(b, 16)))

/** A copy on its own ArrayBuffer, which is what WebCrypto's types ask for. */
const own = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(bytes.length)
  out.set(bytes)
  return out
}

/** Whether this browser can check an Ed25519 signature at all. */
export async function webCryptoHasEd25519(subtle: SubtleCrypto | undefined): Promise<boolean> {
  if (!subtle) return false
  try {
    await subtle.importKey('raw', hexBytes(LICENCE_PUBLIC_KEYS[0] ?? '00'.repeat(32)), { name: 'Ed25519' }, false, ['verify'])
    return true
  } catch {
    return false
  }
}

/**
 * The payload of a token signed by one of the keys, or null. Never throws: a
 * browser without Ed25519 answers null, as for a bad signature (the caller
 * asks webCryptoHasEd25519 to tell the two apart).
 */
export async function verifyLicenceInBrowser(
  token: string,
  subtle: SubtleCrypto | undefined,
  keys: readonly string[] = LICENCE_PUBLIC_KEYS,
): Promise<LicencePayload | null> {
  const parsed = parseToken(token ?? '')
  if (!parsed || !subtle || keys.length === 0) return null
  const message = signingInput(parsed.payloadB64, parsed.payload.v)
  for (const hex of keys) {
    if (!/^[0-9a-f]{64}$/i.test(hex)) continue
    try {
      const key = await subtle.importKey('raw', hexBytes(hex), { name: 'Ed25519' }, false, ['verify'])
      if (await subtle.verify({ name: 'Ed25519' }, key, own(parsed.signature), own(message))) return parsed.payload
    } catch {
      // No Ed25519 here, or a malformed key: try the next, then give up.
    }
  }
  return null
}
