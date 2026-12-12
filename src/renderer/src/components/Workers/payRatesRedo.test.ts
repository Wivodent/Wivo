/**
 * Pay rates says "Pay again on redo" in words (2.5.0): beside each step's box
 * whether it pays again or is free, and a line on what it means (a remake's
 * redone steps follow it too, sql/211).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { translate } from '@shared/i18n'

describe('Pay again on redo, said clearly', () => {
  it('each step says whether a redo pays, and the table says what it means', () => {
    const src = readFileSync(join(__dirname, 'PayRatesTab.tsx'), 'utf8')
    expect(src).toContain("redo.has(s.key) ? t('payRates.redoOn') : t('payRates.redoOff')")
    expect(src).toContain("t('payRates.redoHelp')")
  })

  it('the column and its help use the same name in every language, and the help names remakes', () => {
    for (const lang of ['en', 'et', 'ru', 'lv'] as const) {
      const name = translate(lang, 'payRates.redoPays')
      expect(translate(lang, 'payRates.redoHelp').startsWith(name)).toBe(true)
      expect(translate(lang, 'jobPay.legendRemake')).toContain(name)
      expect(translate(lang, 'revisionEditor.summaryPay')).toContain(name)
    }
    expect(translate('en', 'payRates.redoHelp')).toContain('remake')
  })
})
