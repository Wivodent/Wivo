/**
 * A count says its word right for every number, in every language (2.6.0).
 * Earnings showed "Not paid yet: 1 lines" and "Confirms 1 lines": the texts
 * were plain strings with the plural fixed. A count is now a function of the
 * number, with each language's own rule:
 *
 *   - English: 1 line, 2 lines;
 *   - Estonian: after 1 the nominative, after any other number the
 *     partitive (1 töö, 2 tööd);
 *   - Russian: 1 / 2–4 / 5+ (1 строку, 3 строки, 5 строк, 21 строку, 11 строк);
 *   - Latvian: 1, 21, 31 … take the singular, 11 does not (1 vienība, 11 vienības).
 */
import { describe, it, expect } from 'vitest'
import { translate } from './index'

const say = (lang: 'en' | 'et' | 'ru' | 'lv', key: Parameters<typeof translate>[1], params: Record<string, unknown>) =>
  translate(lang, key, params)

describe('Earnings: lines', () => {
  it('"1 line" and "Confirms 1 line", never "1 lines"', () => {
    expect(say('en', 'workers.nLines', { n: 1 })).toBe('1 line')
    expect(say('en', 'workers.nLines', { n: 3 })).toBe('3 lines')
    expect(say('en', 'workers.confirmMovesLines', { n: 1, sum: '35.00' })).toBe('Confirms 1 line, 35.00 €, as one payout')
    expect(say('en', 'workers.confirmMovesLines', { n: 2, sum: '70.00' })).toBe('Confirms 2 lines, 70.00 €, as one payout')
    expect(say('en', 'payDownload.totalLines', { n: 1 })).toBe('Total · 1 line')
  })

  it('in Russian: 1 строку, 3 строки, 5 строк, 21 строку', () => {
    const ru = (n: number) => say('ru', 'workers.confirmMovesLines', { n, sum: '1' })
    expect(ru(1)).toContain('1 строку,')
    expect(ru(3)).toContain('3 строки,')
    expect(ru(5)).toContain('5 строк,')
    expect(ru(11)).toContain('11 строк,')
    expect(ru(21)).toContain('21 строку,')
  })
})

describe('English: one and many', () => {
  it.each([
    ['jobDetail.jobs', { count: 1 }, '1 job'],
    ['jobDetail.jobs', { count: 2 }, '2 jobs'],
    ['wizard.teeth2', { n: 1 }, '1 tooth'],
    ['wizard.teeth2', { n: 4 }, '4 teeth'],
    ['settingsHome.chipPeople', { n: 1 }, '1 person'],
    ['settingsHome.chipPeople', { n: 6 }, '6 people'],
    ['kioskPin.wrong', { n: 1 }, 'Wrong PIN. 1 try left.'],
    ['plan.untimed', { n: 1 }, '1 visit has no time yet.'],
    ['plan.untimed', { n: 2 }, '2 visits have no time yet.'],
    ['sidebar.stockNeedsAttention', { n: 1 }, '1 stock item needs attention'],
    ['jobCard.stepsTitle', { done: 1, total: 1 }, '1 of 1 step done'],
    ['app.someNotMoved', { n: 1, total: 3, e: 'x' }, '1 of 3 jobs was not moved: x'],
    ['revisionEditor.startAndAfter', { step: 'Design', n: 1 }, 'Design and the step after it'],
    ['revisionEditor.startAndAfter', { step: 'Design', n: 3 }, 'Design and the 3 steps after it'],
  ] as const)('%s %j', (key, params, text) => {
    expect(say('en', key, params)).toBe(text)
  })
})

describe('Estonian: 1 takes the nominative', () => {
  it.each([
    ['jobDetail.jobs', { count: 1 }, '1 töö'],
    ['jobDetail.jobs', { count: 2 }, '2 tööd'],
    ['wizard.teeth2', { n: 1 }, '1 hammas'],
    ['wizard.teeth2', { n: 5 }, '5 hammast'],
    ['thread.nMessages', { n: 1 }, '1 sõnum'],
    ['thread.nMessages', { n: 2 }, '2 sõnumit'],
    ['settingsHome.chipPeople', { n: 1 }, '1 inimene'],
    ['dashboard.invoiceInvoices', { label: 'Mai', count: 1 }, 'Mai · 1 arve'],
    ['dashboard.invoiceInvoices', { label: 'Mai', count: 4 }, 'Mai · 4 arvet'],
    ['sidebar.newWaitingForAReplyRequest', { newRequests: 1 }, '1 uus taotlus ootab vastust'],
    ['workers.confirmedMonthWasMonthsWere', { done: 1 }, ' (1 kuu jõudis kinnituda)'],
    ['workers.confirmedMonthWasMonthsWere', { done: 3 }, ' (3 kuud jõudsid kinnituda)'],
    ['revisionEditor.startAndAfter', { step: 'Disain', n: 1 }, 'Disain ja järgmine etapp'],
  ] as const)('%s %j', (key, params, text) => {
    expect(say('et', key, params)).toBe(text)
  })
})

describe('Russian and Latvian: their own rules', () => {
  it('Russian: implants and rules', () => {
    expect(say('ru', 'network.implantCountWarning', { work: 'X', n: 1, marked: 0 })).toBe('Для X обычно 1 имплантат; отмечено: 0.')
    expect(say('ru', 'network.implantCountWarning', { work: 'X', n: 4, marked: 0 })).toBe('Для X обычно 4 имплантата; отмечено: 0.')
    expect(say('ru', 'network.implantCountWarning', { work: 'X', n: 6, marked: 0 })).toBe('Для X обычно 6 имплантатов; отмечено: 0.')
    expect(say('ru', 'app.someNotMoved', { n: 1, total: 1, e: 'x' })).toBe('1 из 1 работы не перемещена: x')
    expect(say('ru', 'app.someNotMoved', { n: 2, total: 5, e: 'x' })).toBe('2 из 5 работ не перемещены: x')
  })

  it('Latvian: 1 and 21 singular, 11 plural', () => {
    expect(say('lv', 'framework.span', { teeth: '11–13', n: 1 })).toBe('11–13 · 1 vienība')
    expect(say('lv', 'framework.span', { teeth: '11–13', n: 3 })).toBe('11–13 · 3 vienības')
    expect(say('lv', 'plan.afterDays', { n: 1 })).toBe('pēc 1 dienas')
    expect(say('lv', 'plan.afterDays', { n: 11 })).toBe('pēc 11 dienām')
    expect(say('lv', 'plan.afterDays', { n: 21 })).toBe('pēc 21 dienas')
    expect(say('lv', 'serviceEditor.aboutMonths', { n: 1 })).toBe('apmēram 1 mēnesis')
    expect(say('lv', 'serviceEditor.aboutMonths', { n: 2 })).toBe('apmēram 2 mēneši')
  })
})

describe('no fixed plural slips back', () => {
  it('no English text puts a count before a fixed plural that 1 would get wrong', async () => {
    const { en } = await import('./en')
    // The counts that are always above one (a password's length, a cap) are named here.
    const ALWAYS_MANY = new Set([
      'workers.passwordMustBeAtLeast', 'workers.atLeastNCharacters', 'authConfirm.passwordTooShort', 'team.passwordRule',
      'audit.exportCapped', 'sendInvoice.errTooMany', 'topBar.manyJobsFound', 'setup.allSteps', 'payRates.shared',
      'overview.jobsPerWeek', 'overview.owedPerWeek', 'settingsPage.onlyForWorkingDayRowsDays',
      'framework.oneBarOffer', 'framework.oneBarPriceLine', 'framework.oneBarBillNote',
      'plan.labHintStepsWhy', 'plan.labHintPartnerWhy',
    ])
    const NOUNS = /\{\w+\} (jobs|lines|teeth|steps|visits|messages|files|orders|people|types|items|days|weeks|months|invoices|rules|units|implants|lots|tries|matches|revisions)\b/
    const fixed = Object.entries(en).filter(([k, v]) => typeof v === 'string' && NOUNS.test(v) && !ALWAYS_MANY.has(k)).map(([k]) => k)
    expect(fixed).toEqual([])
  })
})
