/**
 * The case editor's state (docs/ADD-JOB-PLAN.md §2): the case itself lives in
 * the wizard (`state.case`, saved with the draft); this hook keeps what is
 * only about editing it: Undo / Redo, the selection, the brush and its
 * options, which item is being edited.
 *
 * Every change goes through `commit`, which also works out the per-type fields
 * the rest of the wizard reads (shared/wizard/fromCase), fills the work type
 * and material label of new items (shared/case/editor) and keeps `kruvid` in
 * step with the implant settings.
 *
 * Two ways of working, on the same screen (item 14):
 *   - SELECT: click teeth (each click adds one, or takes it away again:
 *     toothSelection.ts), shift-click or drag for a range, then say what they
 *     are (the panel's buttons, or the right-click / long-press menu). Once
 *     something is made of them, the selection is empty again.
 *   - A BRUSH: set its options, then click or sweep teeth to paint. The brush
 *     stays until another is chosen.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { NewJobState } from '@shared/wizard'
import { wizardFieldsFromCase, keepDesignSplit } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import {
  EMPTY_CASE, CATEGORY_OF, JOINED, OVERLAY, WHOLE_ARCH,
  applyRestoration, extendItem, shrinkItem, ownerOf, teethOf, removeItem, toggleImplant,
  resolveSpec, resolveItems, withImplantCodes, withSharedFields, archOf, span, chartOrder, chartTeeth,
  missingUnder, bridgeOverMissing, sameAsTooth, specOf, spansByArch, settleFrameworks, updateItem,
  type CaseCatalog, type CaseItem, type CaseSpec, type CaseState, type Category, type ImplantSpec,
  type Method, type ReplacedWork, type Restoration, type Shade,
} from '@shared/case'
import { clickTooth, addTooth, startRange, addArch, type Mods, type ToothSelection } from './toothSelection'
import { filledFrom, implantTeeth, replaceTargets, withRecorded, type RecordedFacts } from './recordedFacts'
import {
  askForAddBar, askForOption, applyExisting, applySame, applyWhich, editBarAsk, existingAsk, lastItemAsk,
  type BarAsk, type WhichAnswer,
} from './frameworkAsk'
import { frameworkTypeFor } from '@shared/pricing/workTypes'

export type { Mods } from './toothSelection'

export type Brush = 'select' | Category

/**
 * A crown (inlay, onlay, veneer, temporary) asked for on a tooth marked
 * missing (2.4.2). It used to drop the mark without a word; now the editor
 * asks: an implant crown, or a bridge pontic (`bridge`: the bridge it would
 * be, null when no tooth on both sides can hold one).
 */
export interface MissingAsk {
  teeth: number[]
  restoration: Restoration
  extra?: Partial<CaseSpec>
  missing: number[]
  bridge: number[] | null
}

/**
 * Work asked for on teeth where the patient's history records finished work
 * (caseHistory): "Replace the existing crown?" Yes links the new item to the
 * earlier one (CaseItem.replaces); No makes it without a link.
 */
export interface ReplaceAsk {
  teeth: number[]
  restoration: Restoration
  extra?: Partial<CaseSpec>
  /** The earlier work on these teeth, one per earlier item. */
  targets: (ReplacedWork & { day: string | null })[]
}

/** What the last change took from the patient's history: teeth made as implant crowns on a recorded implant, teeth whose implant details were filled in, from which jobs. */
export interface RecordedNote {
  onImplant: number[]
  filled: number[]
  /** The codes of the jobs the details came from. */
  jobs: string[]
}

/** What a brush paints with. Remembered per brush while the wizard is open. */
export interface BrushSpec {
  restoration: Restoration
  materialId: string | null
  /** A material typed under "Other..." (2.4.2), when materialId is null. */
  materjal?: string
  method: Method | null
  /** A method typed under "Other..." (2.4.2), when method is null. */
  methodOther?: string
  shade: Shade
  masina: string | null
  implant: ImplantSpec
  connector?: CaseSpec['connector']
  cantilever?: boolean
  designMode: string | null
}

const DEFAULT_RESTORATION: Record<Category, Restoration> = {
  single: 'crown', bridge: 'bridge', implant: 'implant_crown', bar: 'bar', guard: 'night_guard', denture: 'denture_full',
}

const emptySpec = (restoration: Restoration): BrushSpec => ({
  restoration, materialId: null, method: null, shade: {}, masina: null,
  implant: restoration === 'bar' ? { connection: 'multi_unit' } : {}, designMode: null,
})

const HISTORY_LIMIT = 100

/**
 * What every change of the case goes through before it is kept (`commit`):
 * each item's `kruvid` worked out from its implant settings (withImplantCodes)
 * and the designer's teeth kept with their items (keepDesignSplit). Pure, so
 * Edit job can settle the case it opens with the same rule (JobDetail/jobEdit):
 * an item nobody touched is then the same before and after any change.
 */
export function settleCase(prev: CaseState, designByType: Record<string, number[]>, next: CaseState): CaseState {
  const out = { ...next, items: next.items.map(withImplantCodes) }
  return keepDesignSplit(prev, designByType, out)
}

/**
 * A change made in the editor, settled: settleCase, then every bar's items
 * and teeth (settleFrameworks, docs/PLAN-FRAMEWORK.md §5.6: a tooth added to
 * a crown on a bar widens the bar). Not the case Edit job opens with: that
 * is settleCase alone, so a stored bar is shown as stored (§9.3).
 */
export function settleEdit(prev: CaseState, designByType: Record<string, number[]>, next: CaseState): CaseState {
  return settleFrameworks(settleCase(prev, designByType, next))
}

export function useCaseEditor({ state, patch, catalog, types, toothChart = 28, lockedTypes, recorded = null, bars = true }: {
  state: NewJobState
  patch: (p: Partial<NewJobState>) => void
  catalog: CaseCatalog
  /** The clinic's tooth chart (Settings → Case setup): 28 (no wisdom teeth) or 32. */
  toothChart?: 28 | 32
  types: readonly WorkType[]
  /**
   * Items whose work type is already chosen when the editor opens (Edit job:
   * every item of the job). A change of material or method then keeps the
   * type, as for a type chosen by hand; "Pick automatically" lets go of it.
   */
  lockedTypes?: readonly string[]
  /**
   * What the patient's history records (caseHistory, useCaseHistory): a
   * crown on a recorded implant is an implant crown with the implant's
   * recorded details, and work on recorded finished work asks "Replace the
   * existing crown?". Absent (no linked patient, no patients.read): none.
   */
  recorded?: RecordedFacts | null
  /**
   * A shared framework (bar) can be made (docs/PLAN-FRAMEWORK.md §5). False:
   * the Network's order form (a bar travels only with order version 4,
   * step 8): options are stored as options, and no bar is offered.
   */
  bars?: boolean
}) {
  const kase: CaseState = state.case ?? EMPTY_CASE
  const [past, setPast] = useState<CaseState[]>([])
  const [future, setFuture] = useState<CaseState[]>([])
  // "New job on 21" from the patient card: that tooth selected when the step opens, read once.
  const [selection, setSelection] = useState<number[]>(() => state.selectTeeth ?? [])
  useEffect(() => {
    if (state.selectTeeth) patch({ selectTeeth: undefined })
    // Once, on opening: the seed is cleared so a later return to the step starts empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [anchor, setAnchor] = useState<number | null>(null)
  /** The tooth menu's "Select from here to…": the range's first tooth, waiting for the click on its last. */
  const [rangeFrom, setRangeFrom] = useState<number | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [brush, setBrushState] = useState<Brush>('select')
  const [specs, setSpecs] = useState<Record<Category, BrushSpec>>(() => ({
    single: emptySpec('crown'), bridge: emptySpec('bridge'), implant: emptySpec('implant_crown'),
    bar: emptySpec('bar'), guard: emptySpec('night_guard'), denture: emptySpec('denture_full'),
  }))
  /** The item the current brush stroke series is adding to; a new brush or new options start a new one. */
  const brushItem = useRef<string | null>(null)
  /** "Show wisdom teeth" on a 28-tooth chart, for this job. */
  const [showWisdom, setShowWisdom] = useState(false)
  /** The teeth the chart shows; a whole jaw is these (a case with a wisdom tooth shows all 32). */
  const chart = useMemo(() => chartTeeth(toothChart, kase, showWisdom), [toothChart, kase, showWisdom])
  /** The question for a crown on a missing tooth, while it waits for an answer. */
  const [missingAsk, setMissingAsk] = useState<MissingAsk | null>(null)
  /** "Replace the existing crown?", while it waits for an answer. */
  const [replaceAsk, setReplaceAsk] = useState<ReplaceAsk | null>(null)
  /** What the last change took from the patient's history (an implant crown on a recorded implant), said under the map. */
  const [recordedNote, setRecordedNote] = useState<RecordedNote | null>(null)
  /** Items whose work type was chosen by hand: a change of material does not re-pick it. */
  const [typeLocked, setTypeLocked] = useState<Set<string>>(() => new Set(lockedTypes ?? []))
  /** A question about a bar, while it waits for an answer (FrameworkDialog). */
  const [barAsk, setBarAsk] = useState<BarAsk | null>(null)

  /** THE way the case changes. `made`: new items to give a work type and label. */
  const commit = useCallback((next: CaseState, made: readonly string[] = [], record = true) => {
    // A design split made on step 3 stays with its items through any change here; bars follow their items (settleEdit).
    const out = settleEdit(kase, state.designByType, made.length ? resolveItems(next, made, catalog, types) : next)
    if (record) {
      setPast(p => [...p.slice(-HISTORY_LIMIT + 1), kase])
      setFuture([])
      // A bar left on no item asks whether it goes too; an item added next to a bar asks whether it is on it (§5.4, §12).
      if (bars) {
        const ask = lastItemAsk(kase, out) ?? (made.length ? existingAsk(out, made) : null)
        if (ask) setBarAsk(ask)
      }
    }
    const derived = wizardFieldsFromCase(out)
    const { productionMethod, ...fields } = derived
    patch({
      case: out,
      ...fields,
      machine: out.items.find(i => i.masina?.trim())?.masina ?? state.machine,
      ...(productionMethod && !state.productionMethod ? { productionMethod } : {}),
    })
    if (activeId && !out.items.some(i => i.id === activeId)) setActiveId(null)
    return out
  }, [catalog, types, kase, patch, state.machine, state.productionMethod, state.designByType, activeId])

  const undo = useCallback(() => {
    if (past.length === 0) return
    const prev = past[past.length - 1]
    setPast(p => p.slice(0, -1))
    setFuture(f => [kase, ...f])
    brushItem.current = null
    commit(prev, [], false)
  }, [past, kase, commit])

  const redo = useCallback(() => {
    if (future.length === 0) return
    const next = future[0]
    setFuture(f => f.slice(1))
    setPast(p => [...p, kase])
    brushItem.current = null
    commit(next, [], false)
  }, [future, kase, commit])

  const spec = brush === 'select' ? null : specs[brush]

  /** A brush's options, resolved to what applyRestoration takes. */
  const caseSpecOf = useCallback((b: BrushSpec, restoration = b.restoration): CaseSpec => resolveSpec({
    restoration,
    materialId: b.materialId,
    ...(!b.materialId && b.materjal?.trim() ? { materjal: b.materjal.trim() } : {}),
    method: b.method,
    ...(!b.method && b.methodOther?.trim() ? { methodOther: b.methodOther.trim() } : {}),
    ...(b.shade.base ? { shade: b.shade } : {}),
    ...(b.masina ? { masina: b.masina } : {}),
    ...(CATEGORY_OF[restoration] === 'implant' || restoration === 'bar' ? { implant: b.implant } : {}),
    ...(JOINED.has(restoration) && b.connector ? { connector: b.connector } : {}),
    ...(restoration === 'bridge' && b.cantilever ? { cantilever: true } : {}),
    ...(b.designMode ? { designMode: b.designMode } : {}),
  }, catalog, types), [catalog, types])

  const setBrush = useCallback((b: Brush) => {
    setBrushState(b)
    brushItem.current = null
    setAnchor(null)
    setRangeFrom(null)
    if (b !== 'select' && b !== 'bar') setSelection([])
  }, [])

  const setBrushSpec = useCallback((b: Category, patchSpec: Partial<BrushSpec>) => {
    setSpecs(s => ({ ...s, [b]: { ...s[b], ...patchSpec } }))
    brushItem.current = null
  }, [])

  /**
   * Apply a restoration to teeth (panel buttons, the menu, quick jobs). The options come from that kind's brush.
   * `replace`: the answer to "Replace the existing crown?" (the earlier work to link, or false: no link); absent: not asked yet.
   */
  const applyTo = useCallback((teeth: readonly number[], restoration: Restoration, extra?: Partial<CaseSpec>, replace?: readonly ReplacedWork[] | false) => {
    if (teeth.length === 0) return null
    const asked = extra?.restoration ?? restoration
    // A missing tooth under a crown: ask first (answerMissing), never drop the mark.
    const gone = missingUnder(kase, teeth, asked)
    if (gone.length > 0) {
      setMissingAsk({ teeth: chartOrder(teeth), restoration, extra, missing: gone, bridge: bridgeOverMissing(kase, teeth, chart.row) })
      return null
    }
    // Finished work recorded on these teeth: ask whether this replaces it (answerReplace).
    if (replace === undefined && !OVERLAY.has(asked)) {
      // A bridge covers the teeth between the two chosen too (14 and 16 chosen: 15 is under it).
      const covered = asked === 'bridge' || asked === 'implant_bridge' ? spansByArch(chartOrder(teeth)).flat() : teeth
      const targets = replaceTargets(recorded, covered)
      if (targets.length > 0) {
        setReplaceAsk({ teeth: chartOrder(teeth), restoration, extra, targets })
        return null
      }
    }
    // A crown on a recorded implant is an implant crown (the person changes it in the item if not).
    const onImplant = extra?.restoration ? [] : implantTeeth(recorded, teeth, restoration)
    const own = specs[CATEGORY_OF[restoration]]
    const s = { ...caseSpecOf(own, restoration), ...(extra ?? {}) }
    let r = applyRestoration(kase, teeth.filter(t => !onImplant.includes(t)), s, { row: chart.row })
    if (onImplant.length > 0) {
      const ic = applyRestoration(r.state, onImplant, { ...caseSpecOf(own, 'implant_crown'), implant: specs.implant.implant }, { row: chart.row })
      r = { state: ic.state, made: [...r.made, ...ic.made] }
    }
    const shared = withSharedFields(r.state, r.made, catalog, types)
    const out = withRecorded(shared, r.made, recorded, replace || [])
    commit(out, r.made)
    const filled = filledFrom(shared, out, r.made)
    const jobs = [...new Set(filled.map(tt => recorded?.implants.get(tt)?.jobCode).filter((c): c is string => !!c))]
    setRecordedNote(onImplant.length > 0 || filled.length > 0 ? { onImplant, filled, jobs } : null)
    // Made: the selection is used up (2.4.1); the next click starts a new one.
    setSelection([])
    setAnchor(null)
    setRangeFrom(null)
    if (r.made[0]) setActiveId(r.made[0])
    return r.made[0] ?? null
  }, [caseSpecOf, specs, kase, commit, chart, catalog, types, recorded])

  /** Painting on, tooth by tooth: a tooth with something recorded on it goes through applyTo (its question, its pre-fill). */
  const recordedOn = useCallback((teeth: readonly number[], r: Restoration): boolean =>
    !!recorded && !OVERLAY.has(r) && (replaceTargets(recorded, teeth).length > 0 || implantTeeth(recorded, teeth, r).length > 0), [recorded])

  /** Several applies as one Undo step (quick jobs on both jaws). */
  const applyMany = useCallback((steps: { teeth: number[]; spec: CaseSpec }[]) => {
    let next = kase
    const made: string[] = []
    for (const st of steps) {
      const base = caseSpecOf(specs[CATEGORY_OF[st.spec.restoration]], st.spec.restoration)
      // A quick job's crowns leave out a tooth marked missing: it stays missing (2.4.2).
      const gone = missingUnder(next, st.teeth, st.spec.restoration)
      const teeth = st.teeth.filter(t => !gone.includes(t))
      if (teeth.length === 0) continue
      const r = applyRestoration(next, teeth, { ...base, ...st.spec, implant: { ...(base.implant ?? {}), ...(st.spec.implant ?? {}) } }, { row: chart.row })
      next = r.state
      made.push(...r.made)
    }
    commit(withRecorded(withSharedFields(next, made, catalog, types), made, recorded), made)
    setSelection([])
    setAnchor(null)
    setRangeFrom(null)
    if (made[0]) setActiveId(made[0])
  }, [kase, caseSpecOf, specs, commit, chart, catalog, types, recorded])

  /** The selection's owner when every selected tooth is in that one item. */
  const ownerOfSelection = useCallback((sel: number[], c: CaseState = kase): string | null => {
    const owners = new Set(sel.map(t => ownerOf(c, t)?.id ?? null))
    return owners.size === 1 ? [...owners][0] : null
  }, [kase])

  /** The selection, its anchor and a waiting range, as one; the panel follows the item every selected tooth is in. */
  const take = useCallback((next: ToothSelection) => {
    setSelection(next.selection)
    setAnchor(next.anchor)
    setRangeFrom(next.rangeFrom)
    setActiveId(ownerOfSelection(next.selection))
  }, [ownerOfSelection])
  const now = useMemo<ToothSelection>(() => ({ selection, anchor, rangeFrom }), [selection, anchor, rangeFrom])

  /** A click on a tooth while selecting: it goes in, or out if it was in (toothSelection.ts). */
  const select = useCallback((tooth: number, mods: Mods = {}) => take(clickTooth(now, tooth, mods)), [take, now])

  /** The tooth menu: "Add to selection", "Select from here to…", "Select whole arch". */
  const addToSelection = useCallback((tooth: number) => take(addTooth(now, tooth)), [take, now])
  const selectFrom = useCallback((tooth: number) => take(startRange(now, tooth)), [take, now])
  const selectArch = useCallback((tooth: number) => take(addArch(now, chart.row(archOf(tooth)))), [take, now, chart])

  /** Cancel a waiting "Select from here to…": the teeth chosen so far stay. */
  const cancelRange = useCallback(() => setRangeFrom(null), [])

  /** Let go of the selection (Clear, Escape), and of a waiting "Select from here to…". */
  const clearSelection = useCallback(() => {
    setSelection([])
    setAnchor(null)
    setRangeFrom(null)
  }, [])

  /** One tooth with the brush on (click, keyboard, 3D). */
  const paintTooth = useCallback((tooth: number, mods: Mods = {}) => {
    // Ctrl-click selects with a brush on too; so does the click that ends "Select from here to…".
    if (brush === 'select' || mods.ctrl || rangeFrom != null) { select(tooth, mods); return }
    const b = specs[brush]
    const r = b.restoration
    const current = brushItem.current ? kase.items.find(i => i.id === brushItem.current) ?? null : null

    if (WHOLE_ARCH.has(r)) {
      // An arch appliance: a second click on the same jaw takes it off.
      const there = kase.items.find(i => i.restoration === r && teethOf(i).some(t => archOf(t) === archOf(tooth)))
      if (there) { commit(removeItem(kase, there.id)); return }
      applyTo([...chart.row(archOf(tooth))], r)
      return
    }
    if (r === 'bar') {
      // Implant positions: on an existing bar a click moves an implant; otherwise it is chosen for the next bar.
      const bar = ownerOf(kase, tooth)
      if (bar?.restoration === 'bar') { commit(toggleImplant(kase, tooth)); setActiveId(bar.id); return }
      setSelection(s => (s.includes(tooth) ? s.filter(t => t !== tooth) : chartOrder([...s, tooth])))
      return
    }
    if (JOINED.has(r)) {
      if (current) {
        commit(teethOf(current).includes(tooth) ? shrinkItem(kase, current.id, [tooth]) : extendItem(kase, current.id, [tooth]))
        setActiveId(current.id)
        return
      }
      if (anchor == null || archOf(anchor) !== archOf(tooth) || anchor === tooth) {
        setAnchor(tooth)
        setSelection([tooth])
        return
      }
      brushItem.current = applyTo(span(anchor, tooth), r)
      return
    }
    // Single teeth, an implant crown, a partial denture, a guide or a wax-up: tooth by tooth into one item.
    if (current && current.restoration === r) {
      if (!teethOf(current).includes(tooth) && (missingUnder(kase, [tooth], r).length > 0 || recordedOn([tooth], r))) { applyTo([tooth], r); return }
      commit(teethOf(current).includes(tooth) ? shrinkItem(kase, current.id, [tooth]) : extendItem(kase, current.id, [tooth]))
      setActiveId(current.id)
      return
    }
    brushItem.current = applyTo([tooth], r)
  }, [brush, specs, kase, select, commit, applyTo, anchor, rangeFrom, chart, recordedOn])

  /** A sweep (drag) across teeth, as one change. `adding` false when it started on a tooth already painted. */
  const paintSweep = useCallback((teeth: number[], startTooth: number) => {
    if (teeth.length === 0) return
    setRangeFrom(null)
    if (brush === 'select') {
      const removing = selection.includes(startTooth) && teeth.length > 1
      const next = removing ? selection.filter(t => !teeth.includes(t)) : chartOrder([...new Set([...selection, ...teeth])])
      setSelection(next)
      setAnchor(teeth[teeth.length - 1])
      setActiveId(ownerOfSelection(next))
      return
    }
    const r = specs[brush].restoration
    if (WHOLE_ARCH.has(r)) { paintTooth(startTooth); return }
    if (r === 'bar') { setSelection(s => chartOrder([...new Set([...s, ...teeth])])); return }
    const current = brushItem.current ? kase.items.find(i => i.id === brushItem.current) ?? null : null
    if (current && current.restoration === r) {
      const removing = teethOf(current).includes(startTooth)
      if (!removing && (missingUnder(kase, teeth, r).length > 0 || recordedOn(teeth.filter(tt => !teethOf(current).includes(tt)), r))) { applyTo(teeth, r); return }
      commit(removing ? shrinkItem(kase, current.id, teeth) : extendItem(kase, current.id, teeth))
      setActiveId(current.id)
      return
    }
    brushItem.current = applyTo(JOINED.has(r) ? span(teeth[0], teeth[teeth.length - 1]) : teeth, r)
  }, [brush, selection, specs, kase, commit, applyTo, paintTooth, ownerOfSelection, recordedOn])

  /**
   * The answer to the missing-tooth question: an implant crown on each missing
   * tooth (the others get what was asked for), or the bridge over them with
   * each missing tooth a pontic. Either keeps the tooth marked missing; one
   * Undo step. null: nothing is made.
   */
  const answerMissing = useCallback((choice: 'implant' | 'bridge' | null) => {
    const ask = missingAsk
    setMissingAsk(null)
    if (!ask || !choice || (choice === 'bridge' && !ask.bridge)) return
    const own = specs[CATEGORY_OF[ask.restoration]]
    const steps: { teeth: number[]; spec: CaseSpec }[] = choice === 'bridge'
      ? [{ teeth: ask.bridge!, spec: caseSpecOf(own, 'bridge') }]
      : [
          { teeth: ask.teeth.filter(t => !ask.missing.includes(t)), spec: { ...caseSpecOf(own, ask.restoration), ...(ask.extra ?? {}) } },
          { teeth: ask.missing, spec: { ...caseSpecOf(own, 'implant_crown'), implant: specs.implant.implant } },
        ]
    let next = kase
    const made: string[] = []
    for (const st of steps) {
      if (st.teeth.length === 0) continue
      const r = applyRestoration(next, st.teeth, st.spec, { row: chart.row })
      next = r.state
      made.push(...r.made)
    }
    commit(withSharedFields(next, made, catalog, types), made)
    setSelection([])
    setAnchor(null)
    setRangeFrom(null)
    brushItem.current = null
    if (made.length) setActiveId(made[made.length - 1])
  }, [missingAsk, specs, caseSpecOf, kase, chart, commit, catalog, types])

  /** "Copy from…" in the tooth menu: these teeth get what tooth `source` has; a missing one is asked about first. */
  const sameAs = useCallback((source: number, teeth: readonly number[]) => {
    const from = ownerOf(kase, source)
    if (!from) return
    const targets = teeth.filter(t => t !== source)
    if (missingUnder(kase, targets, from.restoration ?? 'other').length > 0) { applyTo(targets, from.restoration ?? 'other', specOf(from)); return }
    const r = sameAsTooth(kase, source, teeth)
    commit(r.state, r.made)
    if (r.made[0]) setActiveId(r.made[0])
    setSelection([])
    setAnchor(null)
    setRangeFrom(null)
  }, [kase, applyTo, commit])

  /** The answer to "Replace the existing crown?": linked to the earlier work, made without a link, or nothing made (null). */
  const answerReplace = useCallback((choice: 'replace' | 'add' | null) => {
    const ask = replaceAsk
    setReplaceAsk(null)
    if (!ask || !choice) return
    brushItem.current = null
    applyTo(ask.teeth, ask.restoration, ask.extra, choice === 'replace' ? ask.targets : false)
  }, [replaceAsk, applyTo])

  /** Work type chosen by hand for an item: kept when its material changes. */
  const lockType = useCallback((id: string, locked: boolean) => {
    setTypeLocked(s => { const n = new Set(s); if (locked) n.add(id); else n.delete(id); return n })
  }, [])

  const active: CaseItem | null = useMemo(() => kase.items.find(i => i.id === activeId) ?? null, [kase, activeId])

  // ── A shared framework (bar): docs/PLAN-FRAMEWORK.md §5 ───────────────────

  /**
   * An item's options changed (the item editor, the tooth menu). An option a
   * framework type stands for is not stored: it asks about a bar instead
   * (§5.1). Everything else is stored as always.
   */
  const setOptions = useCallback((id: string, valikud: Record<string, string[]> | undefined) => {
    const item = kase.items.find(i => i.id === id)
    if (!item) return
    const before = new Set(Object.values(item.valikud ?? {}).flat())
    const added = Object.values(valikud ?? {}).flat().filter(o => !before.has(o))
    const barOption = bars ? added.find(o => frameworkTypeFor(types, o)) : undefined
    if (barOption) {
      const ask = askForOption(kase, item, barOption, types)
      if (ask) {
        // The rest of the change is kept; the bar's option is not.
        const kept = Object.fromEntries(Object.entries(valikud ?? {}).map(([g, ids]) => [g, ids.filter(o => o !== barOption)]).filter(([, ids]) => ids.length > 0))
        const nextValikud = Object.keys(kept).length ? kept : undefined
        if (JSON.stringify(nextValikud ?? null) !== JSON.stringify(item.valikud ?? null)) commit(updateItem(kase, id, { valikud: nextValikud }))
        setBarAsk(ask)
        return
      }
    }
    commit(updateItem(kase, id, { valikud: valikud && Object.keys(valikud).length ? valikud : undefined }))
  }, [kase, bars, types, commit])

  /** "Add bar": the items on these (or none) ticked; a bar already on their jaw asks "Same bar as …?" first. */
  const addBar = useCallback((itemIds: readonly string[] = []) => setBarAsk(askForAddBar(kase, itemIds, types)), [kase, types])
  /** "Edit bar". */
  const editBar = useCallback((barId: string) => setBarAsk(editBarAsk(kase, barId)), [kase])

  const answerWhich = useCallback((answer: WhichAnswer | null) => {
    const ask = barAsk
    setBarAsk(null)
    if (!ask || ask.kind !== 'which' || !answer) return
    const r = applyWhich(kase, ask, answer, types)
    // The bar's type was chosen in the dialog: a change of its material keeps it.
    if (r.barId) setTypeLocked(s => new Set(s).add(r.barId!))
    commit(r.state)
  }, [barAsk, kase, types, commit])

  const answerSame = useCallback((choice: 'same' | 'new' | null) => {
    const ask = barAsk
    setBarAsk(null)
    if (!ask || ask.kind !== 'same' || !choice) return
    const r = applySame(kase, ask, choice, types)
    if ('ask' in r) setBarAsk(r.ask)
    else commit(r.state)
  }, [barAsk, kase, types, commit])

  const answerExisting = useCallback((yes: boolean) => {
    const ask = barAsk
    setBarAsk(null)
    if (!ask || ask.kind !== 'existing' || !yes) return
    commit(applyExisting(kase, ask, true, types))
  }, [barAsk, kase, types, commit])

  const answerLastItem = useCallback((choice: 'remove' | 'keep') => {
    const ask = barAsk
    setBarAsk(null)
    if (!ask || ask.kind !== 'lastItem' || choice === 'keep') return
    commit(applyWhich(kase, { kind: 'which', barId: ask.barId, typeName: null, ticked: [] }, 'remove', types).state)
  }, [barAsk, kase, types, commit])

  return {
    kase, commit, undo, redo, canUndo: past.length > 0, canRedo: future.length > 0,
    chart, showWisdom, setShowWisdom,
    selection, setSelection, clearSelection, anchor, rangeFrom, activeId, setActiveId, active,
    addToSelection, selectFrom, selectArch, cancelRange, takeSelection: take,
    brush, setBrush, spec, specs, setBrushSpec, caseSpecOf,
    applyTo, applyMany, select, paintTooth, paintSweep,
    missingAsk, answerMissing, sameAs,
    replaceAsk, answerReplace, recordedNote, clearRecordedNote: () => setRecordedNote(null),
    typeLocked, lockType, isOverlay: (r: Restoration) => OVERLAY.has(r),
    defaultRestoration: DEFAULT_RESTORATION,
    barsAllowed: bars, barAsk, setOptions, addBar, editBar, answerWhich, answerSame, answerExisting, answerLastItem,
  }
}

export type CaseEditor = ReturnType<typeof useCaseEditor>
