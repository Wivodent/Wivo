/**
 * sql/163: a Network order's job gets its flow as Add Job builds it, item by
 * item, from each work type's template and the default doers; the items are
 * named by their place in the order. And the client sees its case as it sent
 * it, on the mouth map, read only, with no step, doer or price of the clinic.
 */
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { orderFlow, orderFlowSteps, flowToSend, orderFlowItems } from './orderFlow'
import { buildFlow, setNodePeople, setNodeSkipped, addStepAfter, mergeNodes } from '@shared/workflow/flow'
import { orderCase } from './orderView'
import type { TemplateRow } from './workflowTemplates'
import type { WivoOrderV3 } from '@shared/network/order'
import { ClientCaseView } from '../mobile/network/ClientCaseView'
import { t } from './i18n'

const stage = (stageKey: string, position: number, people: string[] = [], over: Record<string, unknown> = {}) =>
  ({ stageKey, position, optional: false, defaultOn: true, onlyIf: [], orderer: false, payRole: null, people, ...over })
const tpl = (id: string, stages: ReturnType<typeof stage>[], isDefault = false): TemplateRow =>
  ({ id, name: id, isDefault, archived: false, stages, updatedAt: null })
const TEMPLATES = [
  tpl('crown', [stage('disain', 0, ['jaan']), stage('freesimine', 1), stage('valmis', 2)], true),
  tpl('veneer', [stage('disain', 0, ['mari']), stage('kihtimine', 1, ['anna']), stage('implant', 2, [], { onlyIf: ['implants_gt_1'] }), stage('valmis', 3)]),
]
const ORDER = ['disain', 'freesimine', 'kihtimine', 'implant', 'valmis']
const v3 = (items: WivoOrderV3['items']): WivoOrderV3 => ({ format: 'wivo-order', version: 3, items, shade: null, due: null, patient_ref: 'R', notes: null })
const item = (work_type: string, teeth: string, over: Partial<WivoOrderV3['items'][number]> = {}) =>
  ({ work_type, teeth, options: {}, implants: '', abutment: null, ...over })

describe('the flow an order is accepted with', () => {
  it('each item its work type\'s template, the clinic defaults for a step nobody is on; the shared Done step once', () => {
    const order = { work_type: 'Zirconia crown', payload: v3([item('Zirconia crown', '11'), item('Veneer', '12,22')]) }
    const flow = orderFlow(order, {
      templates: TEMPLATES, types: [{ nimi: 'Veneer', workflowId: 'veneer' }, { nimi: 'Zirconia crown' }],
      clinicDefaults: { freesimine: ['janis'] }, stageOrder: ORDER, templateId: null,
    })!
    expect(flow.map(n => [n.stage_key, n.items, n.people])).toEqual([
      ['disain', ['0'], ['jaan']], ['disain', ['1'], ['mari']],
      ['freesimine', ['0'], ['janis']], ['kihtimine', ['1'], ['anna']],
      // As Add Job: one node per item until someone puts them together (Do together).
      ['valmis', ['0'], []], ['valmis', ['1'], []],
    ])
  })

  it('a step only for more than one implant comes with the item\'s implants; a v2 order is one item; no template: none', () => {
    const ctx = { templates: TEMPLATES, types: [{ nimi: 'Veneer', workflowId: 'veneer' }], clinicDefaults: {}, stageOrder: ORDER, templateId: null }
    const two = orderFlow({ work_type: 'Veneer', payload: v3([item('Veneer', '14,15', { implants: '14,15' })]) }, ctx)!
    expect(two.map(n => n.stage_key)).toContain('implant')
    const v2 = orderFlow({ work_type: 'Veneer', payload: { format: 'wivo-order', version: 2, work_type: 'Veneer', teeth: '11', options: {}, implants: '', abutment: null, shade: null, due: null, patient_ref: 'R', notes: null } as never }, ctx)!
    expect(v2.every(n => n.items.join() === '0')).toBe(true)
    expect(orderFlow({ work_type: 'X', payload: v3([item('X', '11')]) }, { ...ctx, templates: [] })).toBeNull()
  })

  it('the template chosen in the dialog for an item whose work type has none', () => {
    const flow = orderFlow({ work_type: 'Zirconia crown', payload: v3([item('Zirconia crown', '11')]) }, {
      templates: TEMPLATES, types: [], clinicDefaults: {}, stageOrder: ORDER, templateId: 'veneer',
    })!
    expect(flow.map(n => n.stage_key)).toEqual(['disain', 'kihtimine', 'valmis'])
  })
})

describe('the client\'s case, read only', () => {
  const order = v3([
    item('Zirconia crown', '11,21', { restoration: 'crown', shade: 'A2', material: 'KATANA' }),
    item('Bridge', '24,25,26', { restoration: 'bridge', pontics: '25', note: 'Light occlusion' }),
  ])
  it('the order as a case: the kinds, teeth, pontics, shade, material and note', () => {
    const c = orderCase(order)
    expect(c.items.map(i => [i.too, i.hambad, i.restoration])).toEqual([['Zirconia crown', '11,21', 'crown'], ['Bridge', '24,25,26', 'bridge']])
    expect(c.items[1]).toMatchObject({ bridge: true, pontics: '25', note: 'Light occlusion' })
    expect(c.items[0]).toMatchObject({ shade: { base: 'A2' }, materjal: 'KATANA' })
  })
  it('drawn on the mouth map with its items; nothing to press; no step, doer or price', () => {
    const html = renderToStaticMarkup(<ClientCaseView order={order} catalog={[]} />)
    expect(html).toContain(t('networkCase.yourCase'))
    expect(html).toContain('Zirconia crown')
    expect(html).toContain(t('caseDetails.pontics', { teeth: '25' }))
    expect(html).toContain('Light occlusion')
    expect(html).not.toMatch(/<button(?![^>]*disabled)/)
    expect(html).not.toMatch(/€|flow\.|data-node/)
  })
})

// Test copy 2026-12-01: the clinic edits the flow BEFORE Accept; Accept (and Quote) send exactly that.
describe('the flow edited in the Accept dialog', () => {
  const ctx = {
    templates: TEMPLATES, types: [{ nimi: 'Veneer', workflowId: 'veneer' }, { nimi: 'Zirconia crown' }],
    clinicDefaults: { freesimine: ['janis'] }, stageOrder: ORDER, templateId: null,
  }
  const order = { work_type: 'Zirconia crown', payload: v3([item('Zirconia crown', '13'), item('Veneer', '12,22')]) }

  it('unedited: the same nodes as before (orderFlow)', () => {
    const built = orderFlowSteps(order, ctx)!
    expect(built.ids).toEqual(['0', '1'])
    expect(flowToSend(built.steps, built.ids, ORDER)).toEqual(orderFlow(order, ctx))
  })

  it('people changed, one left with nobody, a step skipped, a step added, Design done together: sent as edited', () => {
    const built = orderFlowSteps(order, ctx)!
    let steps = built.steps
    const nodes = () => buildFlow(steps, built.ids, ORDER)
    const at = (key: string, item: string) => nodes().find(n => n.stageKey === key && n.itemIds.includes(item))!
    steps = setNodePeople(steps, at('disain', '0'), ['mari'])
    steps = setNodePeople(steps, at('freesimine', '0'), [])
    steps = setNodeSkipped(steps, at('kihtimine', '1'), true)
    steps = addStepAfter(steps, at('disain', '1'), 'implant', ['anna'])
    steps = mergeNodes(steps, at('disain', '0'), at('disain', '1'))
    const sent = flowToSend(steps, built.ids, ORDER)!
    expect(sent.map(n => [n.stage_key, n.items, n.people, n.skipped])).toEqual([
      ['disain', ['0', '1'], ['mari'], false],
      ['freesimine', ['0'], [], false],
      // Added right after Design, before Layering.
      ['implant', ['1'], ['anna'], false],
      ['kihtimine', ['1'], ['anna'], true],
      ['valmis', ['0'], [], false], ['valmis', ['1'], [], false],
    ])
  })

  it('everything skipped: nothing sent (the database uses the template); the items named as the flow names them', () => {
    const built = orderFlowSteps(order, ctx)!
    let steps = built.steps
    for (const n of buildFlow(steps, built.ids, ORDER)) steps = setNodeSkipped(steps, n, true)
    expect(flowToSend(steps, built.ids, ORDER)).toBeNull()
    expect(orderFlowItems(order).map(i => [i.id, i.too, i.hambad])).toEqual([['0', 'Zirconia crown', '13'], ['1', 'Veneer', '12,22']])
  })
})
