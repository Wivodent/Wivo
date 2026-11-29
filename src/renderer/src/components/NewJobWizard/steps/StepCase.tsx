/**
 * Step 2 — Teeth & work (docs/ADD-JOB-PLAN.md §2): the case.
 *
 *   rail of brushes │ the chart, its toolbar, quick jobs, Case details │ panel
 *
 * Both ways work on the same screen: select teeth and say what they are, or
 * choose a brush and paint. Every change is one Undo step. The case is saved
 * in the draft with everything else (state.case).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Undo2, Redo2, FlipHorizontal2 } from 'lucide-react'
import {
  ITEM_COLORS, OVERLAY, teethOf, csv, togglePontic, toggleImplant, sameAsTooth, removeItem,
  resetTeeth, markMissing, teethLabel, restorationLabel, specOf, applyRestoration, ownerOf,
} from '@shared/case'
import { useWorkTypes, useCaseCatalog, useToothChart } from '@/stores/useSettings'
import { useOdontogramView, setOdontogramView } from '@/stores/useUiPrefs'
import { useOdontogramMirrorToggle } from '@/components/JobDetail/MultiOdontogramPicker'
import { ToothPicker } from '@/components/teeth/ToothPicker'
import { webglAvailable } from '@/components/teeth/odontogram3dCore'
import type { WorkItem } from '@/types/job'
import { WizardDieShadePicker } from '../material/WizardDieShadePicker'
import { GLAZE_OPTIONS, TEXTURE_OPTIONS, finishLabel } from './StepMaterial'
import type { WizardStepComponent } from '../types'
import { fieldErrors } from '../types'
import { FOCUS_RING, WIZARD_LABEL } from '../wizardTheme'
import { SectionCard } from '../../ui/SectionCard'
import { t } from '@/lib/i18n'
import { useCaseEditor, type Brush } from '../case/useCaseEditor'
import { CaseChart } from '../case/CaseChart'
import { CaseRail, RAIL, brushLabel } from '../case/CaseRail'
import { CasePanel } from '../case/CasePanel'
import { CaseDetails } from '../case/CaseDetails'
import { QuickJobs } from '../case/QuickJobs'
import { ToothMenu, type ToothMenuActions } from '../case/ToothMenu'
import { usePlanSteps } from '../case/usePlanSteps'
import { useWizardPriceBook } from '../case/useWizardPriceBook'

let probed3d: boolean | null = null
const canDraw3d = (): boolean => (probed3d ??= webglAvailable())

const TOOL = `min-h-[40px] px-3 rounded-xl border border-ink-faint/40 bg-bg-card text-[15px] text-ink-soft hover:text-ink flex items-center gap-1.5 disabled:opacity-40 ${FOCUS_RING}`
const TOOL_ON = `min-h-[40px] px-3 rounded-xl border-2 border-accent bg-accent/10 text-[15px] font-semibold text-ink flex items-center gap-1.5 ${FOCUS_RING}`

export const StepCase: WizardStepComponent = ({ state, patch, errors, showErrors }) => {
  const { types } = useWorkTypes()
  const catalog = useCaseCatalog()
  const toothChart = useToothChart()
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart })
  const book = useWizardPriceBook(state)
  const [mirror, toggleMirror] = useOdontogramMirrorToggle()
  const view = useOdontogramView()
  const show3d = view === '3d' && canDraw3d()
  const [menu, setMenu] = useState<{ tooth: number; x: number; y: number } | null>(null)
  const [said, setSaid] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const kase = editor.kase

  /** A colour per item, in order; appliances get theirs too. */
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase.items])
  const colorOf = useCallback((id: string) => colors.get(id) ?? '#64748b', [colors])
  const steps = usePlanSteps(state, kase.items as WorkItem[])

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
      if (e.key === 'Escape' && (editor.selection.length > 0 || editor.activeId || editor.anchor != null)) {
        // Consumed here so the wizard does not close: the first Escape lets go of the selection.
        e.preventDefault()
        editor.setSelection([])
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

  const actions: ToothMenuActions = {
    make: (teeth, r) => { editor.applyTo(teeth, r); setSaid(t('caseEditor.made', { what: restorationLabel(r), teeth: teethLabel(teeth) })) },
    missing: teeth => { editor.commit(markMissing(kase, teeth)); editor.setSelection([]) },
    togglePontic: tooth => editor.commit(togglePontic(kase, tooth)),
    toggleImplant: tooth => editor.commit(toggleImplant(kase, tooth)),
    sameAs: (source, teeth) => {
      const r = sameAsTooth(kase, source, teeth)
      editor.commit(r.state, r.made)
      if (r.made[0]) editor.setActiveId(r.made[0])
      editor.setSelection([])
    },
    edit: id => editor.setActiveId(id),
    removeItem: id => editor.commit(removeItem(kase, id)),
    clear: teeth => { editor.commit(resetTeeth(kase, teeth)); editor.setSelection([]) },
    ...(editor.chart.layout === 28 ? { showWisdom: () => editor.setShowWisdom(true) } : {}),
  }

  /** Case details' "Same as tooth…": this item's teeth get what that tooth's item has. */
  const sameAsForItem = (id: string, source: number) => {
    const item = kase.items.find(i => i.id === id)
    const from = ownerOf(kase, source) ?? kase.items.find(i => teethOf(i).includes(source))
    if (!item || !from) return
    const r = applyRestoration(kase, teethOf(item), specOf(from))
    editor.commit(r.state, r.made)
    if (r.made[0]) editor.setActiveId(r.made[0])
  }

  const caseErrors = showErrors ? fieldErrors(errors, 'case') : []
  const warnings = errors.filter(e => e.severity === 'warning' && e.field === 'materials')

  const selectRow = (row: readonly number[]) => editor.setSelection([...row])
  const brushHelp = (b: Brush) => b === 'select' ? t('caseEditor.selectHint') : t('caseEditor.brushOn', { brush: brushLabel(b) })

  return (
    <div ref={rootRef} className="flex flex-col gap-5">
      {/* The chart gets most of the width: the brushes on its left, the help or the item and Case details on its right. */}
      <div className="grid gap-4 xl:grid-cols-[auto_minmax(0,1fr)_minmax(360px,460px)] items-start">
        {/* The rail: vertical beside the chart on a wide screen, a row above it otherwise. */}
        <div className="hidden xl:block sticky top-0"><CaseRail brush={editor.brush} onBrush={editor.setBrush} /></div>
        <div className="xl:hidden"><CaseRail brush={editor.brush} onBrush={editor.setBrush} vertical={false} /></div>

        <div className="flex flex-col gap-3 min-w-0">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={t('caseEditor.chartTools')}>
            <button type="button" className={TOOL} onClick={() => selectRow(editor.chart.upper)}>{t('caseEditor.upper')}</button>
            <button type="button" className={TOOL} onClick={() => selectRow(editor.chart.lower)}>{t('caseEditor.lower')}</button>
            <button type="button" className={TOOL} onClick={() => selectRow(editor.chart.all)}>{t('caseEditor.all')}</button>
            <button type="button" className={TOOL} disabled={editor.selection.length === 0} onClick={() => editor.setSelection([])}>{t('caseEditor.clear')}</button>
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
                    <span className={`w-3 h-3 ${OVERLAY.has(i.restoration ?? 'other') ? 'rounded-sm' : 'rounded-full'}`} style={{ background: colorOf(i.id) }} aria-hidden="true" />
                    <span className="font-semibold">{restorationLabel(i.restoration ?? 'other')}</span>
                    <span className="text-ink-muted tabular-nums">{teethLabel(teethOf(i))}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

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
              anchor={editor.anchor}
              activeId={editor.activeId}
              mirror={mirror}
              chart={editor.chart}
              onTooth={editor.paintTooth}
              onSweep={editor.paintSweep}
              onMenu={(tooth, x, y) => setMenu({ tooth, x, y })}
            />
          )}

          <p className="min-h-[1.5rem] text-base text-ink-soft" role="status" aria-live="polite">{said || brushHelp(editor.brush)}</p>

          {caseErrors.length > 0 && (
            <ul className="rounded-xl border border-rose-400/70 bg-rose-500/10 p-3 space-y-1" role="alert">
              {caseErrors.map((e, i) => <li key={i} className="text-base font-medium text-rose-600">{e.message}</li>)}
            </ul>
          )}

          <SectionCard title={t('quickJob.title')} subtitle={t('quickJob.sub')}>
            <QuickJobs editor={editor} />
          </SectionCard>

          <SectionCard title={t('caseEditor.wholeCase')} subtitle={t('caseEditor.wholeCaseSub')}>
            <div className="grid gap-4 lg:grid-cols-3">
              <div>
                <span className={WIZARD_LABEL}>{t('wizard.stumpShade')}</span>
                <WizardDieShadePicker value={state.dieShade} onChange={dieShade => patch({ dieShade })} />
              </div>
              <FinishPicker label={t('wizard.glaze')} options={GLAZE_OPTIONS} value={state.glaze} onChange={glaze => patch({ glaze })} />
              <FinishPicker label={t('wizard.texture')} options={TEXTURE_OPTIONS} value={state.texture} onChange={texture => patch({ texture })} />
            </div>
          </SectionCard>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <CasePanel editor={editor} catalog={catalog} types={types} colorOf={colorOf} />
          <SectionCard title={t('caseDetails.title')} subtitle={t('caseDetails.sub')}>
            <CaseDetails
              items={kase.items}
              missing={kase.missing}
              colorOf={colorOf}
              catalog={catalog}
              book={book}
              steps={steps}
              activeId={editor.activeId}
              onEdit={id => editor.setActiveId(id === editor.activeId ? null : id)}
              onSameAs={sameAsForItem}
              onRemove={id => editor.commit(removeItem(kase, id))}
            />
            {warnings.length > 0 && (
              <ul className="space-y-1">
                {warnings.map((w, i) => <li key={i} className="text-sm text-amber-700">{w.message}</li>)}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {menu && (
        <ToothMenu kase={kase} tooth={menu.tooth} teeth={menuTeeth} x={menu.x} y={menu.y} actions={actions}
          onClose={() => {
            const tooth = menu.tooth
            setMenu(null)
            requestAnimationFrame(() => rootRef.current?.querySelector<HTMLButtonElement>(`[data-case-fdi="${tooth}"]`)?.focus())
          }} />
      )}
    </div>
  )
}

function FinishPicker({ label, options, value, onChange }: {
  label: string; options: readonly string[]; value: string | null; onChange: (v: string | null) => void
}) {
  return (
    <div>
      <span className={WIZARD_LABEL}>{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(o => (
          <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(value === o ? null : o)}
            className={value === o ? TOOL_ON : TOOL}>
            {finishLabel(o)}
          </button>
        ))}
      </div>
    </div>
  )
}
