/**
 * Add Job: an item's workflow (2.5.0). Chosen for the item in step 2, else
 * its work type's (Settings → Stages & templates, picked by itself), else
 * the job's.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { itemTemplateId, chooseItemTemplate } from './itemTemplate'

const templates = [{ id: 't-default' }, { id: 't-crown' }, { id: 't-implant' }, { id: 't-old', archived: true }]
const types = [{ nimi: 'Kroon', workflowId: 't-crown' }, { nimi: 'Implantaat', workflowId: 't-old' }, { nimi: 'Sild' }]
const ctx = (chosen?: Record<string, string>) => ({ chosen, types, templates, jobTemplateId: 't-default' })

describe('which workflow an item follows', () => {
  it('its work type\'s, picked by itself; else the job\'s', () => {
    expect(itemTemplateId({ id: 'a', too: 'Kroon' }, ctx())).toBe('t-crown')
    expect(itemTemplateId({ id: 'b', too: 'Sild' }, ctx())).toBe('t-default')
    // A link to an archived workflow is passed over.
    expect(itemTemplateId({ id: 'c', too: 'Implantaat' }, ctx())).toBe('t-default')
  })

  it('one chosen for the item in step 2 comes first; an archived choice is passed over', () => {
    expect(itemTemplateId({ id: 'a', too: 'Kroon' }, ctx({ a: 't-implant' }))).toBe('t-implant')
    expect(itemTemplateId({ id: 'b', too: 'Sild' }, ctx({ a: 't-implant' }))).toBe('t-default')
    expect(itemTemplateId({ id: 'a', too: 'Kroon' }, ctx({ a: 't-old' }))).toBe('t-crown')
  })

  it('choosing and taking a choice back', () => {
    expect(chooseItemTemplate(undefined, 'a', 't-implant')).toEqual({ a: 't-implant' })
    expect(chooseItemTemplate({ a: 't-implant', b: 't-crown' }, 'a', null)).toEqual({ b: 't-crown' })
  })
})

describe('where it is chosen', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8')
  it('step 2 shows each item\'s workflow next to its steps, and the flow builds from it', () => {
    expect(read('../steps/StepCase.tsx')).toContain('<ItemTemplates state={state} patch={patch} items={kase.items} templates={flow.templates} />')
    expect(read('useCaseFlow.ts')).toContain('itemTemplateId(item, { chosen: state.itemTemplates')
  })
  it('the work type\'s workflow is linked in Settings → Stages & templates, not in Case setup', () => {
    const settings = read('../../SettingsPage.tsx')
    const etapid = settings.slice(settings.indexOf("activeGroup === 'etapid'"))
    expect(etapid.slice(0, 4000)).toContain('<WorkflowsCard canEdit={canEditClinic} />')
    expect(read('../../Settings/CaseSetupSection.tsx')).not.toContain('<WorkflowsCard')
  })
})
