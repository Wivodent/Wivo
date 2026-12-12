/**
 * The patient's history driving the case editor, click by click, and the
 * hook that reads it (Kevin 2026-12-03). Anna (by id): a crown on 13, an
 * implant on 26 (Straumann BLX RC, Ti base), 36 missing.
 *
 *   - Crown on 26: an implant crown, its implant details as TF-25-0010
 *     recorded them, and a note saying so (Undo takes it back).
 *   - Crown on 13: "Replace the existing crown?" Yes links the new crown to
 *     the old one; No makes it without a link; Cancel makes nothing.
 *   - 36 marked missing on the case: a crown on it asks 2.4.2's question.
 *   - useCaseHistory: only a patient linked by id, only with patients.read;
 *     another patient's history in the very next render; Edit job without
 *     its own job.
 *
 * The tests run without a browser: React's hooks are a small stand-in (as
 * toothSelection.test.ts), state that survives a render and a render after
 * every action.
 */
import { describe, it, expect, vi } from 'vitest'
import { EMPTY_CASE, normaliseCatalog, teethOf, type CaseState } from '@shared/case'
import { createEmptyNewJobState, type NewJobState } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { toothChains } from '@/lib/toothHistory'
import { HISTORY_JOBS, HISTORY_PATIENT_ID, HISTORY_TOOTH_ROWS, OTHER_PATIENT_ID } from '@/dev/previewCaseHistory'

// ─── A stand-in for React's hooks ──────────────────────────────────────────
const hooks = vi.hoisted(() => {
  const h = { slots: [] as unknown[], i: 0, mounted: false, effects: [] as (() => void)[] }
  const slot = <T>(init: () => T): { get: () => T; set: (v: T) => void } => {
    const k = h.i++
    if (!(k in h.slots)) h.slots[k] = init()
    return { get: () => h.slots[k] as T, set: v => { h.slots[k] = v } }
  }
  return {
    h,
    useState: <T>(init: T | (() => T)) => {
      const s = slot(() => (typeof init === 'function' ? (init as () => T)() : init))
      return [s.get(), (v: T | ((prev: T) => T)) => s.set(typeof v === 'function' ? (v as (prev: T) => T)(s.get()) : v)] as const
    },
    useRef: <T>(v: T) => slot(() => ({ current: v })).get(),
    useMemo: <T>(f: () => T) => { h.i++; return f() },
    useCallback: <T>(f: T) => { h.i++; return f },
    useEffect: (f: () => void) => { h.i++; if (!h.mounted) h.effects.push(f) },
  }
})
vi.mock('react', () => ({
  useState: hooks.useState, useRef: hooks.useRef, useMemo: hooks.useMemo, useCallback: hooks.useCallback, useEffect: hooks.useEffect,
}))

const TYPES = [
  { nimi: 'Kroon', hex: '#111', hind: 300 }, { nimi: 'Implantaadikroon', hex: '#333', hind: 900 },
] as WorkType[]
const catalog = normaliseCatalog(undefined)

// What useCaseHistory reads: the jobs list, the hand marks, the tooth history, the permission.
const db = vi.hoisted(() => ({ canRead: true, asked: [] as (string | null)[], teethEnabled: [] as boolean[] }))
vi.mock('@/hooks/useJobs', () => ({ useJobs: () => ({ data: HISTORY_JOBS }) }))
vi.mock('@/hooks/usePatientTeeth', () => ({ usePatientTeeth: (enabled: boolean) => { db.teethEnabled.push(enabled); return { data: enabled ? [] : undefined } } }))
vi.mock('@/hooks/useToothHistory', () => ({
  useToothHistory: (id: string | null) => { db.asked.push(id); return { data: id ? { supported: true, rows: HISTORY_TOOTH_ROWS.filter(r => r.patient_id === id) } : undefined, isLoading: false } },
}))
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ can: (p: string) => p !== 'patients.read' || db.canRead }) }))
vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: TYPES }) }))
vi.mock('@/context/PipelineContext', () => ({ usePipeline: () => ({ doneStageKey: 'valmis' }) }))

const { useCaseEditor } = await import('./useCaseEditor')
const { useCaseHistory } = await import('./useCaseHistory')
const { buildCaseHistory, missingToMark } = await import('./caseHistory')

const anna = buildCaseHistory({
  patientId: HISTORY_PATIENT_ID, jobs: HISTORY_JOBS.filter(j => j.patient_id === HISTORY_PATIENT_ID), types: TYPES,
  marks: new Map(), doneStageKey: 'valmis', chains: toothChains(HISTORY_TOOTH_ROWS),
})

/** The editor on Anna's case, with her recorded facts, re-rendered after every action. */
function editorOn(kase: CaseState = EMPTY_CASE) {
  hooks.h.slots = []
  hooks.h.mounted = false
  hooks.h.effects = []
  let state: NewJobState = { ...createEmptyNewJobState({ date: '2026-12-03' }), case: kase, patient: { name: 'Anna Sample', patientId: HISTORY_PATIENT_ID } }
  const patch = (p: Partial<NewJobState>) => { state = { ...state, ...p } }
  let current: ReturnType<typeof useCaseEditor>
  const render = () => {
    hooks.h.i = 0
    current = useCaseEditor({ state, patch, catalog, types: TYPES, toothChart: 28, recorded: anna.facts })
    for (const f of hooks.h.effects.splice(0)) f()
    hooks.h.mounted = true
  }
  render()
  const act = (f: (e: ReturnType<typeof useCaseEditor>) => unknown) => { f(current); render() }
  return { ed: () => current, act, kase: () => state.case ?? EMPTY_CASE }
}
const itemOn = (kase: CaseState, tooth: number) => kase.items.find(i => teethOf(i).includes(tooth))

describe('a recorded implant: new work on it is an implant crown with the recorded details', () => {
  it('Crown on 26 (the panel or the menu): an implant crown, Straumann BLX RC on a Ti base, said under the map; Undo takes it back', () => {
    const { ed, act, kase } = editorOn()
    act(e => e.applyTo([25, 26], 'crown'))
    // 26's implant crown (TF-25-0010) is recorded finished work: asked first.
    expect(ed().replaceAsk?.targets).toMatchObject([{ jobId: 'j-implant26', teeth: [26], restoration: 'implant_crown' }])
    act(e => e.answerReplace('replace'))
    expect(itemOn(kase(), 25)?.restoration).toBe('crown')
    const ic = itemOn(kase(), 26)!
    expect(ic.restoration).toBe('implant_crown')
    expect(ic.implantSpecs?.['26']).toEqual({ manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' })
    // What the job page reads (kruvid) follows the details.
    expect(ic.kruvid?.['26']).toBe('Straumann BLX RC')
    expect(ic.replaces).toMatchObject([{ jobId: 'j-implant26', teeth: [26] }])
    expect(ed().recordedNote).toEqual({ onImplant: [26], filled: [26], jobs: ['TF-25-0010'] })
    act(e => e.undo())
    expect(kase().items).toEqual([])
  })

  it('the crown brush painted over 25 and 26: 26 goes through the same pre-fill', () => {
    const { act, kase } = editorOn()
    act(e => e.setBrush('single'))
    act(e => e.paintTooth(25))
    act(e => e.paintTooth(26))
    act(e => e.answerReplace('add'))
    expect(itemOn(kase(), 26)?.restoration).toBe('implant_crown')
    expect(itemOn(kase(), 26)?.implantSpecs?.['26']?.manufacturer).toBe('Straumann')
  })

  it('a veneer on 26 is what was asked for: only a crown becomes an implant crown', () => {
    const { act, kase } = editorOn()
    act(e => e.applyTo([26], 'veneer'))
    // 26's implant crown is recorded finished work: the question first.
    act(e => e.answerReplace('add'))
    expect(itemOn(kase(), 26)?.restoration).toBe('veneer')
  })
})

describe('"Replace the existing crown?" on 13', () => {
  it('asked first, nothing made yet; Yes: the new crown is linked to TF-26-0003\'s crown', () => {
    const { ed, act, kase } = editorOn()
    act(e => e.applyTo([13], 'crown'))
    expect(kase().items).toEqual([])
    expect(ed().replaceAsk).toMatchObject({ teeth: [13], restoration: 'crown', targets: [{ jobId: 'j-crown13', itemId: 'i1', teeth: [13], jobCode: 'TF-26-0003' }] })
    act(e => e.answerReplace('replace'))
    expect(ed().replaceAsk).toBeNull()
    expect(itemOn(kase(), 13)?.replaces).toEqual([{ jobId: 'j-crown13', itemId: 'i1', teeth: [13], restoration: 'crown', jobCode: 'TF-26-0003' }])
  })

  it('No: made without a link; Cancel: nothing made', () => {
    const no = editorOn()
    no.act(e => e.applyTo([13], 'crown'))
    no.act(e => e.answerReplace('add'))
    expect(itemOn(no.kase(), 13)?.restoration).toBe('crown')
    expect(itemOn(no.kase(), 13)?.replaces).toBeUndefined()
    const cancel = editorOn()
    cancel.act(e => e.applyTo([13], 'crown'))
    cancel.act(e => e.answerReplace(null))
    expect(cancel.kase().items).toEqual([])
  })

  it('a bridge 12-14 over the crown on 13 asks too; an appliance over it does not', () => {
    const { ed, act, kase } = editorOn()
    act(e => e.applyTo([12, 14], 'bridge'))
    expect(ed().replaceAsk?.targets.map(x => x.teeth)).toEqual([[13]])
    act(e => e.answerReplace('replace'))
    expect(itemOn(kase(), 13)?.restoration).toBe('bridge')
    expect(itemOn(kase(), 13)?.replaces?.[0].jobId).toBe('j-crown13')
    const guard = editorOn()
    guard.act(e => e.applyTo([13], 'night_guard'))
    expect(guard.ed().replaceAsk).toBeNull()
  })
})

describe('36 recorded missing', () => {
  it('marked missing on the new case, so a crown on it asks 2.4.2\'s question', () => {
    expect(missingToMark(EMPTY_CASE, anna.facts)).toEqual([36])
    const { ed, act } = editorOn({ items: [], missing: [36] })
    act(e => e.applyTo([36], 'crown'))
    expect(ed().missingAsk).toMatchObject({ teeth: [36], missing: [36], bridge: [35, 36, 37] })
    expect(ed().replaceAsk).toBeNull()
  })
})

describe('useCaseHistory: whose history, read when', () => {
  const run = (id: string | null, opts?: { excludeJobId?: string | null }) => { hooks.h.i = 0; return useCaseHistory(id, opts) }

  it('a patient linked by id: theirs; the next patient: theirs in the very next render; none: nothing read', () => {
    db.canRead = true
    const a = run(HISTORY_PATIENT_ID)
    expect(a?.patientId).toBe(HISTORY_PATIENT_ID)
    expect(a?.facts.missing).toEqual([36])
    expect(a?.ready).toBe(true)
    const b = run(OTHER_PATIENT_ID)
    expect(b?.patientId).toBe(OTHER_PATIENT_ID)
    expect(b?.layer.kase.items.map(i => i.hambad)).toEqual(['11'])
    expect(b?.facts.implants.size).toBe(0)
    db.asked = []
    db.teethEnabled = []
    expect(run(null)).toBeNull()
    expect(db.asked).toEqual([null])
    expect(db.teethEnabled).toEqual([false])
  })

  it('without patients.read: nothing, and nothing read', () => {
    db.canRead = false
    db.asked = []
    db.teethEnabled = []
    expect(run(HISTORY_PATIENT_ID)).toBeNull()
    expect(db.asked).toEqual([null])
    expect(db.teethEnabled).toEqual([false])
    db.canRead = true
  })

  it('Edit job: the job being edited is not its own history', () => {
    const h = run(HISTORY_PATIENT_ID, { excludeJobId: 'j-crown13' })
    expect(h?.layer.kase.items.some(i => teethOf(i).includes(13))).toBe(false)
    expect(h?.facts.replaceable.has(13)).toBe(false)
    expect(h?.facts.implants.has(26)).toBe(true)
  })
})

