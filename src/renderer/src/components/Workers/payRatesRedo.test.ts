/**
 * Pay rates says "Pay again on redo" in words (2.5.0): beside each step's
 * switch (2.6.0; a box beside "free" read as if ticking made the step free)
 * "Paid again" or "Not paid", and a line on what it means (a remake's redone
 * steps follow it too, sql/211).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { translate } from '@shared/i18n'

describe('Pay again on redo, said clearly', () => {
  it('each step says whether a redo pays, and the table says what it means', () => {
    const src = readFileSync(join(__dirname, 'PayRatesTab.tsx'), 'utf8')
    expect(src).toContain("on ? t('payRates.redoOn') : t('payRates.redoOff')")
    expect(src).toContain('<RedoSwitch on={redo.has(s.key)}')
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

  it('the state beside the switch says what happens, never "free"', () => {
    expect(translate('en', 'payRates.redoOn')).toBe('Paid again')
    expect(translate('en', 'payRates.redoOff')).toBe('Not paid')
    for (const lang of ['en', 'et', 'ru', 'lv'] as const) {
      expect(translate(lang, 'payRates.redoOn')).not.toBe(translate(lang, 'payRates.redoOff'))
      expect(translate(lang, 'payRates.redoOff')).not.toMatch(/^(free|tasuta|бесплатно|bez maksas)$/i)
    }
  })
})
