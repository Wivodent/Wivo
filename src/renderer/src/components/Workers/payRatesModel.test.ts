/**
 * Pay rates, 2.6.1: which work types get a row in the turned-around clinic
 * table (the column filter), what the add form offers, and how individual
 * rates are listed.
 */
import { describe, it, expect } from 'vitest'
import type { WorkType } from '@shared/pricing/workTypes'
import { FORM_UNITS, ratesByPerson, resolvePick, stepColumns, tableRows, typesForUnit } from './payRatesModel'

const types: WorkType[] = [
  { nimi: 'Kroon', hex: '#1' },
  { nimi: 'Sild', hex: '#2' },
  { nimi: 'Inlay', hex: '#3', hiddenInPayRates: true },
  { nimi: 'Kaitse / splint', hex: '#4' },
  { nimi: 'Vana', hex: '#5', arhiivis: true },
  { nimi: 'Laminaat', hex: '#6' },
]
const clinic = (workType: string | null, profileId: string | null = null) => ({ workType, profileId })

describe('the clinic table: steps as columns, work types as rows', () => {
  it('the columns are the steps that pay, in the clinic\'s order: every step but the last ("done")', () => {
    const stages = [{ key: 'disain', label: 'Disain' }, { key: 'print', label: 'Printimine' }, { key: 'varvi', label: 'Värvimine' }, { key: 'valmis', label: 'Valmis' }]
    expect(stepColumns(stages).map(s => s.key)).toEqual(['disain', 'print', 'varvi'])
    expect(stepColumns([])).toEqual([])
    expect(stepColumns([{ key: 'valmis', label: 'Valmis' }])).toEqual([])
  })

  it('a row for every work type with at least one clinic rate, in the clinic\'s order; the rest wait in the group', () => {
    const rows = tableRows(types, [clinic(null), clinic('Laminaat'), clinic('kroon'), clinic('Laminaat')])
    expect(rows.paid).toEqual(['Kroon', 'Laminaat'])
    expect(rows.unpaid).toEqual(['Sild', 'Kaitse / splint'])
    expect(rows.hidden).toEqual(['Inlay'])
  })

  it('a person\'s own rate does not give a work type a row; the Default (no work type) never does', () => {
    const rows = tableRows(types, [clinic(null), clinic('Sild', 'mari')])
    expect(rows.paid).toEqual([])
    expect(rows.unpaid).toContain('Sild')
  })

  it('a type hidden from the table but with a rate keeps its row: the rate still pays', () => {
    expect(tableRows(types, [clinic('Inlay')]).paid).toEqual(['Inlay'])
    expect(tableRows(types, [clinic('Inlay')]).hidden).toEqual([])
  })

  it('an archived type: a row while a rate names it, otherwise nowhere; a rate for a type no longer listed keeps its row', () => {
    expect(tableRows(types, []).unpaid).not.toContain('Vana')
    expect(tableRows(types, []).hidden).not.toContain('Vana')
    expect(tableRows(types, [clinic('Vana'), clinic('Gone')]).paid).toEqual(['Vana', 'Gone'])
  })
})

describe('the add form offers only what the rates can hold', () => {
  it('per tooth or per job, the two units the screen has always offered', () => {
    expect(FORM_UNITS).toEqual(['tooth', 'job'])
  })

  it('per tooth leaves out the work types with no teeth (they would pay nothing); per job offers them', () => {
    const tooth = typesForUnit(types, 'tooth')
    expect(tooth).toContain('Kroon')
    expect(tooth).not.toContain('Kaitse / splint')
    expect(tooth).not.toContain('Vana')
    expect(typesForUnit(types, 'job')).toContain('Kaitse / splint')
    // Hidden from the table is not hidden from the form: a rate for it still pays.
    expect(typesForUnit(types, 'job')).toContain('Inlay')
  })

  it('"All" means every step and all work types (one rule per step, no work type)', () => {
    const steps = [{ key: 'disain' }, { key: 'print' }]
    expect(resolvePick({ profileId: 'mari', steps: 'all', workTypes: 'all', unit: 'tooth' }, steps, types))
      .toEqual({ people: ['mari'], steps: ['disain', 'print'], workTypes: null })
  })

  it('picked steps and work types are kept to what is on offer', () => {
    const steps = [{ key: 'disain' }, { key: 'print' }]
    const r = resolvePick({ profileId: 'mari', steps: ['print', 'valmis'], workTypes: ['Kroon', 'Kaitse / splint', 'Vana'], unit: 'tooth' }, steps, types)
    expect(r.steps).toEqual(['print'])
    expect(r.workTypes).toEqual(['Kroon'])
    expect(resolvePick({ profileId: 'mari', steps: ['print'], workTypes: ['Kaitse / splint'], unit: 'job' }, steps, types).workTypes)
      .toEqual(['Kaitse / splint'])
  })
})

describe('individual rates by person', () => {
  it('people by name; each one\'s rates in step order, all work types first', () => {
    const rates = [
      { id: 'a', profileId: 'p2', stageKey: 'print', workType: 'Kroon' },
      { id: 'b', profileId: 'p2', stageKey: 'disain', workType: 'Sild' },
      { id: 'c', profileId: 'p2', stageKey: 'disain', workType: null },
      { id: 'd', profileId: 'p1', stageKey: 'varvi', workType: null },
      { id: 'e', profileId: null, stageKey: 'disain', workType: null },
    ]
    const names: Record<string, string> = { p1: 'Tehnik', p2: 'Mari-Liis' }
    const groups = ratesByPerson(rates, id => names[id], ['disain', 'print', 'varvi'])
    expect(groups.map(g => g.name)).toEqual(['Mari-Liis', 'Tehnik'])
    expect(groups[0].rates.map(r => r.id)).toEqual(['c', 'b', 'a'])
    expect(groups[1].rates.map(r => r.id)).toEqual(['d'])
  })
})
