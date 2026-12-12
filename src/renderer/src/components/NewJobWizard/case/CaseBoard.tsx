/**
 * The case editor's board (docs/ADD-JOB-PLAN.md §2): what Add Job's step 2
 * draws and Edit job draws the same way (Kevin, 2026-12-02: "editing looks
 * and works exactly like adding").
 *
 *   brushes │ what is made, Case details │ the chart and its toolbar │ how it is made
 *
 * on a wide screen; one column on a narrower one (CaseColumns).
 *
 * Both ways work on the same screen: select teeth and say what they are, or
 * choose a brush and paint. Every change is one Undo step (useCaseEditor).
 * Who owns the case (the wizard's draft, or the job being edited) is the
 * caller's business: the board only reads and changes it through `editor`.
 *
 * The patient's history (`history`, caseHistory; Kevin 2026-12-03): with a
 * linked patient, their earlier work is drawn faded under the case ("Show
 * history", on by default), each tooth's menu lists its history, and the
 * editor asks "Replace the existing crown?" (ReplaceDialog). Only what was
 * recorded; the board never says what should be made.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Undo2, Redo2, FlipHorizontal2, History } from 'lucide-react'
import {
  ITEM_COLORS, OVERLAY, teethOf, csv, togglePontic, toggleImplant, removeItem,
  resetTeeth, markMissing, teethLabel, restorationLabel, copyItemSettings, shrinkItem, isFramework, ownerOf, canBeOnBar,
  type CaseCatalog,
} from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import type { PriceBook } from '@shared/pricing/priceBook'
import { useOdontogramView, setOdontogramView } from '@/stores/useUiPrefs'
import { useOdontogramMirrorToggle } from '@/components/JobDetail/MultiOdontogramPicker'
import { ToothPicker } from '@/components/teeth/ToothPicker'
import { webglAvailable } from '@/components/teeth/odontogram3dCore'
import { SHOW_3D_TEETH } from '@/config/features'
import type { WorkItem } from '@/types/job'
import { FOCUS_RING } from '../wizardTheme'
import { SectionCard } from '../../ui/SectionCard'
import { t } from '@/lib/i18n'
import type { CaseEditor, Brush } from './useCaseEditor'
import { CaseChart } from './CaseChart'
import { CaseRail, RAIL, brushLabel } from './CaseRail'
import { CasePanel, type JobFinish } from './CasePanel'
import { CaseColumns } from './CaseColumns'
import { useWideScreen } from '@/hooks/useWideScreen'
import { CaseDetails } from './CaseDetails'
import { QuickJobsButton } from './QuickJobs'
import { ToothMenu, type ToothMenuActions } from './ToothMenu'
import { MissingToothDialog } from './MissingToothDialog'
import { ReplaceDialog } from './ReplaceDialog'
import { FrameworkDialog } from './FrameworkDialog'
import { WivoIcon } from '@/components/icons/WivoIcon'
import type { CaseHistory } from './caseHistory'
import { menuLines } from './historyLines'
import type { RecordedNote } from './useCaseEditor'
import { MOUTH_COLOR, MOUTH_KINDS, type MouthKind } from '../../Patients/mouthToday'
import type { MessageKey } from '@shared/i18n'
import { SelectionBar } from './SelectionBar'
import type { PlanStep } from './usePlanSteps'
import { useItemOptions } from '../production/OptionGroupButtons'

let probed3d: boolean | null = null
// Off by the flag (config/features): no 2D/3D switch here and no 3D chart.
const canDraw3d = (): boolean => SHOW_3D_TEETH && (probed3d ??= webglAvailable())

const TOOL = `min-h-[40px] px-3 rounded-xl border border-ink-faint/40 bg-bg-card text-[15px] text-ink-soft hover:text-ink flex items-center gap-1.5 disabled:opacity-40 ${FOCUS_RING}`
const TOOL_ON = `min-h-[40px] px-3 rounded-xl border-2 border-accent bg-accent/10 text-[15px] font-semibold text-ink flex items-center gap-1.5 ${FOCUS_RING}`

/** The history legend's words (as on the patient card). */
const KIND_KEY: Record<MouthKind, MessageKey> = {
  crown: 'patients.kindCrown', veneer: 'patients.kindVeneer', inlay: 'patients.kindInlay', implant: 'patients.kindImplant',
  bridge: 'patients.kindBridge', denture: 'patients.kindDenture', treated: 'patients.kindTreated', planned: 'patients.kindPlanned',
  missing: 'patients.kindMissing',
}

/** "An implant is recorded on 26: made as an implant crown. Implant details on 26 filled in as recorded in TF-26-0002: check them in the item." */
export function recordedNoteText(n: RecordedNote): string {
  return [
    n.onImplant.length > 0 ? t('caseHistory.madeOnImplant', { teeth: teethLabel(n.onImplant) }) : null,
    n.filled.length > 0 ? t('caseHistory.implantFilled', { teeth: teethLabel(n.filled), jobs: n.jobs.join(', ') || t('caseHistory.anEarlierJob') }) : null,
  ].filter(Boolean).join(' ')
}

export function CaseBoard({ editor, catalog, types, book, steps, stepsOf, jobFinish, errors = [], warnings = [], history = null, onOpenJob, initialShowHistory = true }: {
  editor: CaseEditor
  catalog: CaseCatalog
  types: readonly WorkType[]
  /** The client's price book: each item's price in Case details. Without it, no prices (Edit job without Payments). */
  book?: PriceBook
  /** The steps a new job will go through (Case details). */
  steps?: PlanStep[]
  /** Each item's own steps (the case flow); wins over `steps`. */
  stepsOf?: (itemId: string) => PlanStep[]
  /** The job's stump shade, glaze and texture: what the item editor's More changes while "Same for all items" is on. */
  jobFinish: JobFinish
  /** What stops the case from being saved, shown under the chart. */
  errors?: string[]
  /** What is worth a second look (Case details). */
  warnings?: string[]
  /** The linked patient's history (useCaseHistory): faded under the case, in the tooth menu. Null: none (no linked patient, no patients.read). */
  history?: CaseHistory | null
  /** Opens one of the patient's jobs from a tooth's history (Add Job keeps the draft first). Absent: the history is listed, not opened. */
  onOpenJob?: (jobId: string) => void
  /** "Show history" when the board opens (on; the preview and tests set it off). */
  initialShowHistory?: boolean
}) {
  const [mirror, toggleMirror] = useOdontogramMirrorToggle()
  const view = useOdontogramView()
  const wide = useWideScreen()
  const show3d = view === '3d' && canDraw3d()
  const [menu, setMenu] = useState<{ tooth: number; x: number; y: number } | null>(null)
  const [said, setSaid] = useState('')
  /** "Show history": the patient's earlier work under the case, on by default. */
  const [showHistory, setShowHistory] = useState(initialShowHistory)
  const hasHistory = !!history && !history.empty
  const historyLayer = hasHistory && showHistory ? history!.layer : null
  const rootRef = useRef<HTMLDivElement>(null)
  const kase = editor.kase

  /** A colour per item, in order; appliances get theirs too. */
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase.items])
  const colorOf = useCallback((id: string) => colors.get(id) ?? '#64748b', [colors])

  // ── Step-wide keys: Undo / Redo, brushes 1–7, Escape ──────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!rootRef.current) return
      const el = e.target as HTMLElement | null
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      if (menu) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) editor.redo(); else editor.undo(); return }
      if (mod && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); editor.redo(); return }
      if (typing || mod || e.altKey) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= RAIL.length) { editor.setBrush(RAIL[n - 1].brush); setSaid(brushLabel(RAIL[n - 1].brush)); return }
      if (e.key === 'Escape' && (editor.selection.length > 0 || editor.activeId || editor.anchor != null || editor.rangeFrom != null)) {
        // Consumed here so the wizard (or the job page) does not close: the first Escape lets go of the selection.
        e.preventDefault()
        editor.clearSelection()
        editor.setActiveId(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [editor, menu])

  // What the last action did, for the screen reader and as a hint.
  useEffect(() => {
    if (editor.anchor != null && editor.brush === 'bridge') setSaid(t('caseEditor.bridgeNext', { tooth: editor.anchor }))
  }, [editor.anchor, editor.brush])

  const menuTeeth = menu ? (editor.selection.includes(menu.tooth) ? editor.selection : [menu.tooth]) : []
  const itemOptions = useItemOptions()

  const actions: ToothMenuActions = {
    make: (teeth, r) => { editor.applyTo(teeth, r); setSaid(t('caseEditor.made', { what: restorationLabel(r), teeth: teethLabel(teeth) })) },
    missing: teeth => { editor.commit(markMissing(kase, teeth)); editor.clearSelection() },
    togglePontic: tooth => editor.commit(togglePontic(kase, tooth)),
    toggleImplant: tooth => editor.commit(toggleImplant(kase, tooth)),
    sameAs: editor.sameAs,
    edit: id => editor.setActiveId(id),
    removeItem: id => editor.commit(removeItem(kase, id)),
    clear: teeth => { editor.commit(resetTeeth(kase, teeth)); editor.clearSelection() },
    removeFromItem: (id, teeth) => { editor.commit(shrinkItem(kase, id, teeth)); editor.clearSelection() },
    options: { of: itemOptions, set: editor.setOptions },
    ...(editor.chart.layout === 28 ? { showWisdom: () => editor.setShowWisdom(true) } : {}),
    select: { add: editor.addToSelection, from: editor.selectFrom, arch: editor.selectArch },
  }

  /** Case details' "Copy from…": this item takes that item's settings and keeps its teeth; one Undo step. */
  const copyFrom = (id: string, sourceId: string) => {
    const next = copyItemSettings(kase, id, sourceId)
    if (next === kase) return
    // The work type came from the source: chosen by hand there, chosen by hand here.
    editor.lockType(id, editor.typeLocked.has(sourceId))
    editor.commit(next)
  }

  const selectRow = (row: readonly number[]) => editor.setSelection([...row])
  /** "Add bar" (docs/PLAN-FRAMEWORK.md §5.1): offered while an item could be on one; the items on the selected teeth ticked. */
  const canAddBar = editor.barsAllowed && kase.items.some(i => !canBeOnBar(kase, i))
  const addBar = () => editor.addBar([...new Set(editor.selection.map(tt => ownerOf(kase, tt)?.id).filter((x): x is string => !!x))])
  const brushHelp = (b: Brush) => b === 'select' ? t('caseEditor.selectHint') : t('caseEditor.brushOn', { brush: brushLabel(b) })

  const details = (
    <SectionCard title={t('caseDetails.title')} subtitle={t('caseDetails.sub')}>
      <CaseDetails
        items={kase.items}
        missing={kase.missing}
        colorOf={colorOf}
        catalog={catalog}
        book={book}
        steps={steps}
        stepsOf={stepsOf}
        activeId={editor.activeId}
        onEdit={id => editor.setActiveId(id === editor.activeId ? null : id)}
        onCopyFrom={copyFrom}
        onRemove={id => editor.commit(removeItem(kase, id))}
        onEditBar={editor.barsAllowed ? editor.editBar : undefined}
      />
      {warnings.length > 0 && (
        <ul className="space-y-1">
          {warnings.map((w, i) => <li key={i} className="text-sm text-amber-700">{w}</li>)}
        </ul>
      )}
    </SectionCard>
  )

  return (
    <div ref={rootRef}>
      {/* Wide: brushes │ what is made, Case details │ the chart │ how it is made. Narrower: one column (CaseColumns). */}
      <CaseColumns
        wide={wide}
        rail={vertical => (
          <CaseRail brush={editor.brush} onBrush={editor.setBrush} vertical={vertical} footer={<QuickJobsButton editor={editor} vertical={vertical} />} />
        )}
        what={<CasePanel editor={editor} catalog={catalog} types={types} colorOf={colorOf} jobFinish={jobFinish} part="what" />}
        how={<CasePanel editor={editor} catalog={catalog} types={types} colorOf={colorOf} jobFinish={jobFinish} part="how" />}
        panel={<CasePanel editor={editor} catalog={catalog} types={types} colorOf={colorOf} jobFinish={jobFinish} />}
        details={details}
        chart={<>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={t('caseEditor.chartTools')}>
            <button type="button" className={TOOL} onClick={() => selectRow(editor.chart.upper)}>{t('caseEditor.upper')}</button>
            <button type="button" className={TOOL} onClick={() => selectRow(editor.chart.lower)}>{t('caseEditor.lower')}</button>
            <button type="button" className={TOOL} onClick={() => selectRow(editor.chart.all)}>{t('caseEditor.all')}</button>
            <span className="w-px h-7 bg-ink-faint/30 mx-1" aria-hidden="true" />
            <button type="button" className={TOOL} disabled={!editor.canUndo} onClick={editor.undo} title={t('caseEditor.undoKey')} aria-label={t('caseEditor.undo')}>
              <Undo2 size={18} aria-hidden="true" /> <span className="hidden sm:inline">{t('caseEditor.undo')}</span>
            </button>
            <button type="button" className={TOOL} disabled={!editor.canRedo} onClick={editor.redo} title={t('caseEditor.redoKey')} aria-label={t('caseEditor.redo')}>
              <Redo2 size={18} aria-hidden="true" /> <span className="hidden sm:inline">{t('caseEditor.redo')}</span>
            </button>
            <span className="ml-auto flex items-center gap-2">
              <button type="button" className={mirror ? TOOL_ON : TOOL} aria-pressed={mirror} onClick={toggleMirror}>
                <FlipHorizontal2 size={18} aria-hidden="true" /> {t('jobDetail.dentistView')}
              </button>
              {canDraw3d() && (
                <span role="group" aria-label={t('caseEditor.view')} className="flex gap-1">
                  <button type="button" className={!show3d ? TOOL_ON : TOOL} aria-pressed={!show3d} onClick={() => setOdontogramView('flat')}>2D</button>
                  <button type="button" className={show3d ? TOOL_ON : TOOL} aria-pressed={show3d} onClick={() => setOdontogramView('3d')}>3D</button>
                </span>
              )}
            </span>
          </div>

          {/* Legend: a colour per item; the one being edited is outlined. */}
          {kase.items.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={t('caseEditor.legend')}>
              {kase.items.map(i => (
                <li key={i.id}>
                  <button type="button" onClick={() => editor.setActiveId(i.id === editor.activeId ? null : i.id)} aria-pressed={i.id === editor.activeId}
                    className={`flex items-center gap-2 rounded-full bg-bg-card px-3 min-h-[34px] text-sm text-ink border ${i.id === editor.activeId ? 'border-2 border-dashed' : 'border-ink-faint/30'} ${FOCUS_RING}`}
                    style={i.id === editor.activeId ? { borderColor: colorOf(i.id) } : undefined}>
                    <span className={isFramework(i) ? 'w-4 h-1.5 rounded-full' : `w-3 h-3 ${OVERLAY.has(i.restoration ?? 'other') ? 'rounded-sm' : 'rounded-full'}`} style={{ background: colorOf(i.id) }} aria-hidden="true" />
                    <span className="font-semibold">{restorationLabel(i.restoration ?? 'other')}</span>
                    <span className="text-ink-muted tabular-nums">{teethLabel(teethOf(i))}</span>
                  </button>
                </li>
              ))}
              {canAddBar && (
                <li>
                  <button type="button" onClick={addBar} data-add-bar="legend"
                    className={`flex items-center gap-1.5 rounded-full border border-dashed border-ink-faint/50 bg-bg-card px-3 min-h-[34px] text-sm text-ink-soft hover:text-ink hover:border-accent ${FOCUS_RING}`}>
                    <WivoIcon name="bar" size={16} /> {t('framework.addBar')}
                  </button>
                </li>
              )}
            </ul>
          )}

          {/* The patient's history (caseHistory): faded under the case; "Show history" hides it. */}
          {hasHistory && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-ink-faint/25 bg-bg-card px-3 py-2" data-case-history="">
              <button type="button" aria-pressed={showHistory} onClick={() => setShowHistory(v => !v)}
                className={`min-h-[36px] px-3 rounded-lg border text-sm font-semibold flex items-center gap-1.5 ${showHistory ? 'border-accent bg-accent/10 text-ink' : 'border-ink-faint/40 text-ink-soft'} ${FOCUS_RING}`}>
                <History size={16} aria-hidden="true" /> {t('caseHistory.show')}
              </button>
              {showHistory && (
                <>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label={t('caseHistory.legend')}>
                    {MOUTH_KINDS.filter(k => history!.shown.has(k)).map(k => (
                      <li key={k} className="flex items-center gap-1.5 text-xs text-ink-soft">
                        <span aria-hidden="true" className={`h-3 w-3 rounded-full ${k === 'missing' ? 'border border-dashed border-ink-faint' : ''}`}
                          style={k === 'missing' ? undefined : { background: MOUTH_COLOR[k], opacity: 0.45 }} />
                        {t(KIND_KEY[k])}
                      </li>
                    ))}
                  </ul>
                  <span className="text-xs text-ink-muted">{t('caseHistory.hint')}</span>
                </>
              )}
            </div>
          )}
          {editor.recordedNote && (
            <p role="status" className="rounded-xl border border-accent/40 bg-bg-card px-3 py-2 text-sm text-ink" data-recorded-note="">
              {recordedNoteText(editor.recordedNote)}
            </p>
          )}

          {/* What is selected, right above the map, with Clear (2.4.1). */}
          <SelectionBar selection={editor.selection} rangeFrom={editor.rangeFrom} onClear={editor.clearSelection} onCancelRange={editor.cancelRange}
            onAddBar={canAddBar && editor.selection.some(tt => ownerOf(kase, tt)) ? addBar : undefined} />

          {show3d ? (
            <ToothPicker
              items={[
                ...kase.items.filter(i => !OVERLAY.has(i.restoration ?? 'other')).map(i => ({ ...i, too: i.id }) as WorkItem),
                ...(editor.selection.length ? [{ id: '__sel', too: '__sel', hambad: csv(editor.selection) } as WorkItem] : []),
              ]}
              activeItemId={editor.activeId ?? '__sel'}
              colorMap={{ ...Object.fromEntries(colors), __sel: '#e11d48' }}
              onToggleTooth={tooth => editor.paintTooth(tooth)}
              onPaintTeeth={teeth => editor.paintSweep(teeth, teeth[0])}
            />
          ) : (
            <CaseChart
              kase={kase}
              colors={colors}
              selection={editor.selection}
              anchor={editor.rangeFrom ?? editor.anchor}
              activeId={editor.activeId}
              mirror={mirror}
              chart={editor.chart}
              onTooth={editor.paintTooth}
              onSweep={editor.paintSweep}
              onMenu={(tooth, x, y) => setMenu({ tooth, x, y })}
              history={historyLayer}
              onBar={editor.barsAllowed ? editor.editBar : undefined}
            />
          )}

          {/* aria-live without role="status": in Contrast a status is a surface (dark text), and this line is on the navy page. */}
          <p className="min-h-[1.5rem] text-base text-page-muted" aria-live="polite" aria-atomic="true">{said || brushHelp(editor.brush)}</p>

          {errors.length > 0 && (
            <ul className="rounded-xl border border-rose-400/70 bg-rose-500/10 p-3 space-y-1" role="alert">
              {errors.map((e, i) => <li key={i} className="text-base font-medium text-rose-600">{e}</li>)}
            </ul>
          )}
        </>}
      />

      <MissingToothDialog ask={editor.missingAsk} onAnswer={editor.answerMissing} />
      <ReplaceDialog ask={editor.replaceAsk} onAnswer={editor.answerReplace} />
      <FrameworkDialog ask={editor.barAsk} kase={kase} types={types} colorOf={colorOf} book={book}
        onWhich={editor.answerWhich} onSame={editor.answerSame} onExisting={editor.answerExisting} onLastItem={editor.answerLastItem} />

      {menu && (
        <ToothMenu kase={kase} tooth={menu.tooth} teeth={menuTeeth} selected={editor.selection.includes(menu.tooth)} x={menu.x} y={menu.y} actions={actions}
          history={history ? { lines: menuLines(history.lines.get(menu.tooth) ?? []), onOpenJob } : undefined}
          onClose={() => {
            const tooth = menu.tooth
            setMenu(null)
            requestAnimationFrame(() => rootRef.current?.querySelector<HTMLButtonElement>(`[data-case-fdi="${tooth}"]`)?.focus())
          }} />
      )}
    </div>
  )
}
