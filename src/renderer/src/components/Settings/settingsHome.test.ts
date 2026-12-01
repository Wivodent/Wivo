/**
 * Settings' front page (the board SettingsHome, Kevin 2026-12-01): five
 * sections with a menu, a search over titles, descriptions and keywords, the
 * setup as a small ring, "Used often", tiles with an icon and a live status.
 * Only pages that exist: the board's tiles without a page go to the nearest
 * one, or are left out.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tileMatches, SECTIONS } from './settingsSearch'

const SRC = readFileSync(join(__dirname, 'SettingsHome.tsx'), 'utf8')
const PAGE = readFileSync(join(__dirname, '../SettingsPage.tsx'), 'utf8')
const SETUP = readFileSync(join(__dirname, 'SetupChecklist.tsx'), 'utf8')

describe('the search', () => {
  const tile = { title: 'Invoices', desc: 'Language, numbering, VAT, payment terms', keywords: 'VAT numbering payment terms invoice' }
  it('finds a setting by its title, its description or a keyword; every word must match', () => {
    expect(tileMatches(tile, 'vat')).toBe(true)
    expect(tileMatches(tile, 'Invo')).toBe(true)
    expect(tileMatches(tile, 'payment terms')).toBe(true)
    expect(tileMatches(tile, 'vat printer')).toBe(false)
    expect(tileMatches(tile, '  ')).toBe(true)
  })
})

describe('the page', () => {
  it('five sections, in the board\'s order, with a menu that jumps to them', () => {
    expect(SECTIONS).toEqual(['clinic', 'jobs', 'money', 'clients', 'app'])
    expect(SRC).toContain('<nav aria-label={t(\'settingsHome.sections\')}')
    expect(SRC).toContain("document.getElementById(`settings-section-${s}`)?.scrollIntoView")
  })

  it('every tile opens a settings group that exists, or a view of the app, or a mail link', () => {
    const groups = PAGE.slice(PAGE.indexOf('export type GroupKey ='), PAGE.indexOf('\n', PAGE.indexOf('export type GroupKey =')))
    for (const m of SRC.matchAll(/\bg\('([a-z]+)'/g)) expect(groups, m[1]).toContain(`'${m[1]}'`)
    const views = ['workers', 'stock', 'tootasud', 'orders']
    expect([...SRC.matchAll(/\bv\('([a-z]+)'/g)].map(m => m[1]).sort()).toEqual([...views].sort())
  })

  it('the board\'s pages that do not exist go to the nearest one, and Backups & export is left out', () => {
    expect(SRC).toContain("g('kasutajaliides'")   // Look → Language & look
    expect(SRC).toContain("g('arved'")            // Invoices → invoice settings
    expect(SRC).toContain("v('tootasud'")         // Pay rules → Payroll
    expect(SRC).toContain("g('epost'")            // E-mail & notices → E-mail sending
    expect(SRC).toContain("g('auditilogi'")       // Privacy & audit log → the audit log
    expect(SRC).not.toMatch(/key: 'backup|[gv]\('backup/)
  })

  it('live statuses from what the app has: people, work types, machines, materials, expiring stock, Network waiting', () => {
    for (const s of ["n(people.length,", "n(settings.tooTuubid.length,", 'settings.masinad.length', 'settings.materjalid.length',
      "t('settingsHome.chipExpiring', { n: expiring })", "t('settingsHome.chipWaiting', { n: waiting })"]) expect(SRC).toContain(s)
  })

  it('the setup is a small ring with the next step; "All steps" opens the list', () => {
    expect(SRC).toContain('<SetupChecklist compact')
    expect(SETUP).toContain('data-setup-ring')
    expect(SETUP).toContain("t('setup.allSteps', { n: counted.length })")
    expect(SETUP).toContain('const next = steps.find(s => s.done === false)')
  })

  it('used often: prices, add a person, steps, pay rates, invoice numbering', () => {
    expect(SRC).toContain("['hinnad', 'workers', 'etapid', 'tootasud', 'arved']")
  })
})
