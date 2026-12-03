/**
 * One draft per case (2.4.2). Before, one draft for the whole computer: every
 * Add Job opened it, so the next case was built on top of it (two cases in one
 * draft), and creating that job or Start over deleted it (a draft gone).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createEmptyNewJobState, type NewJobState } from '@shared/wizard'
import { DRAFTS_KEY, LEGACY_DRAFT_KEY, clearDraft, draftOfSeed, draftSummary, listDrafts, readDraft, writeDraft } from './draft'
import { DraftPicker } from '../DraftPicker'
import { t } from '@/lib/i18n'

let store: Map<string, string>
let failWrites = false
const realStorage = (globalThis as { localStorage?: Storage }).localStorage
beforeEach(() => {
  store = new Map()
  failWrites = false
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (failWrites) throw new Error('QuotaExceeded'); store.set(k, v) },
    removeItem: (k: string) => { store.delete(k) },
  }
})
afterEach(() => { (globalThis as { localStorage?: unknown }).localStorage = realStorage })

const caseFor = (name: string, patientId: string | null, teeth: string): NewJobState => ({
  ...createEmptyNewJobState(),
  patient: { name, patientId },
  case: { items: [{ id: 'i', too: 'Kroon', hambad: teeth, restoration: 'crown' }], missing: [] },
})

describe('drafts, one per case', () => {
  it('two cases are two drafts: saving one never touches the other', () => {
    expect(writeDraft('a', caseFor('Anna', 'p1', '11,21'))).toBe(true)
    expect(writeDraft('b', caseFor('Boris', 'p2', '36'))).toBe(true)
    expect(writeDraft('a', { ...caseFor('Anna', 'p1', '11,21,22') })).toBe(true)
    expect(listDrafts().map(d => d.id).sort()).toEqual(['a', 'b'])
    expect(draftSummary(readDraft('b')!)).toEqual({ patient: 'Boris', teeth: 1 })
    expect(draftSummary(readDraft('a')!)).toEqual({ patient: 'Anna', teeth: 3 })
  })

  it('creating a job (or deleting its draft) deletes that case\'s draft only', () => {
    writeDraft('a', caseFor('Anna', 'p1', '11'))
    writeDraft('b', caseFor('Boris', 'p2', '36'))
    clearDraft('a')
    expect(listDrafts().map(d => d.id)).toEqual(['b'])
  })

  it('a treatment plan job finds its own draft by its seed key, never the draft of another case', () => {
    writeDraft('a', caseFor('Anna', 'p1', '11'))
    writeDraft('plan', { ...caseFor('Anna', 'p1', '21,22'), seedKey: 'plan:plan-1:v2:e21' })
    expect(draftOfSeed('plan:plan-1:v2:e21')?.id).toBe('plan')
    expect(draftOfSeed('plan:plan-1:v2:c17')).toBeNull()
  })

  it('the single draft of 2.4.1 is moved into the list, not lost', () => {
    store.set(LEGACY_DRAFT_KEY, JSON.stringify({ v: 4, savedAt: '2026-12-02T10:00:00.000Z', state: caseFor('Anna', 'p1', '15') }))
    const list = listDrafts()
    expect(list).toHaveLength(1)
    expect(draftSummary(list[0]).patient).toBe('Anna')
    expect(store.has(LEGACY_DRAFT_KEY)).toBe(false)
    expect(JSON.parse(store.get(DRAFTS_KEY)!).drafts).toHaveLength(1)
  })

  it('a draft of an older shape is not offered, and not deleted either', () => {
    store.set(DRAFTS_KEY, JSON.stringify({ drafts: [{ id: 'old', v: 3, savedAt: '2026-01-01', state: {} }] }))
    expect(listDrafts()).toEqual([])
    writeDraft('a', caseFor('Anna', 'p1', '11'))
    expect(JSON.parse(store.get(DRAFTS_KEY)!).drafts.map((d: { id: string }) => d.id)).toEqual(['old', 'a'])
  })

  it('a write that fails says so: the draft is never reported saved when it is not', () => {
    failWrites = true
    expect(writeDraft('a', caseFor('Anna', 'p1', '11'))).toBe(false)
  })

  it('the latest first', () => {
    store.set(DRAFTS_KEY, JSON.stringify({ drafts: [
      { id: 'x', v: 4, savedAt: '2026-12-01T09:00:00.000Z', state: caseFor('X', null, '11') },
      { id: 'y', v: 4, savedAt: '2026-12-03T09:00:00.000Z', state: caseFor('Y', null, '11') },
    ] }))
    expect(listDrafts().map(d => d.id)).toEqual(['y', 'x'])
  })
})

describe('Add Job lists the drafts first', () => {
  it('"Continue: <patient> · teeth: n · <time>" for each, then "Start new job"; the patient\'s own first from their card', () => {
    writeDraft('a', caseFor('Anna', 'p1', '11,21'))
    writeDraft('b', caseFor('Boris', 'p2', '36'))
    const html = renderToStaticMarkup(<DraftPicker drafts={listDrafts()} patientId="p2" onContinue={() => {}} onNew={() => {}} onDelete={() => {}} onClose={() => {}} />)
    expect(html).toContain(t('drafts.continue'))
    expect(html).toContain(t('drafts.teeth', { n: 2 }))
    expect(html.indexOf('Boris')).toBeLessThan(html.indexOf('Anna'))
    expect(html.indexOf('Anna')).toBeLessThan(html.indexOf(t('drafts.startNew')))
  })

  it('a draft with no patient yet still says what it is', () => {
    writeDraft('c', { ...createEmptyNewJobState(), case: { items: [{ id: 'i', too: 'Kroon', hambad: '14', restoration: 'crown' }], missing: [] } })
    const html = renderToStaticMarkup(<DraftPicker drafts={listDrafts()} onContinue={() => {}} onNew={() => {}} onDelete={() => {}} onClose={() => {}} />)
    expect(html).toContain(t('drafts.noPatient'))
  })
})
