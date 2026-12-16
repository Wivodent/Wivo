/**
 * For `npm run phone:test` only: a phone opens that server over plain http on
 * the local network, and a browser gives such a page no crypto.randomUUID and
 * no crypto.subtle. Uploads need both (lib/uploadQueue: an id and a SHA-256),
 * so the two are filled in. Injected by the test-mode dev server
 * (vite.mobile.config.ts); no build contains it.
 */
import { Sha256 } from '../lib/sha256Stream'

interface CryptoLike {
  getRandomValues: (a: Uint8Array) => Uint8Array
  randomUUID?: unknown
  subtle?: unknown
}

export function fillInsecureCrypto(c: CryptoLike): void {
  if (typeof c.randomUUID !== 'function') {
    Object.defineProperty(c, 'randomUUID', {
      configurable: true,
      value: () => {
        const b = c.getRandomValues(new Uint8Array(16))
        b[6] = (b[6] & 0x0f) | 0x40
        b[8] = (b[8] & 0x3f) | 0x80
        const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
      },
    })
  }
  if (!c.subtle) {
    Object.defineProperty(c, 'subtle', {
      configurable: true,
      value: {
        digest: async (algorithm: string | { name: string }, data: ArrayBuffer | ArrayBufferView) => {
          const name = typeof algorithm === 'string' ? algorithm : algorithm.name
          if (name.toUpperCase() !== 'SHA-256') throw new Error(`${name} is not available over http in npm run phone:test`)
          const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data)
          const hex = new Sha256().update(bytes).digestHex()
          return Uint8Array.from(hex.match(/../g)!, x => parseInt(x, 16)).buffer
        },
      },
    })
  }
}

if (typeof window !== 'undefined' && window.crypto) fillInsecureCrypto(window.crypto)
