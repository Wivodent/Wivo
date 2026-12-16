/**
 * Every text the app has in English is there in Estonian, Russian and
 * Latvian too (2.6.0). The new Overview came without Latvian, so a clinic
 * working in Latvian read its Overview in English; a missing key falls back
 * to English without a word, so only a test sees it.
 */
import { describe, it, expect } from 'vitest'
import { en, type MessageKey } from './en'
import { et } from './et'
import { ru } from './ru'
import { lv } from './lv'

describe('every language has every text', () => {
  for (const [name, dict] of [['et', et], ['ru', ru], ['lv', lv]] as const) {
    it(name, () => {
      const missing = (Object.keys(en) as MessageKey[]).filter(k => !(k in dict))
      expect(missing).toEqual([])
    })
  }
})
