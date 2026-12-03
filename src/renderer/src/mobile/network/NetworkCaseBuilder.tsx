/**
 * The Network order form's case (must-have 11, Wivo order v3, sql/158): the
 * same chart, brushes, tooth menu, quick jobs and case operations as the
 * clinic's new-job form, on the client's side. The work types are the
 * clinic's catalogue (lib/orderView catalogueAsTypes), so a crown painted on
 * the chart becomes the clinic's crown type; each item can be given another
 * type, its options, a shade, a material, the screw / abutment and a note.
 *
 * Nothing about the patient: the order's own reference stays the only one.
 */
import { useCallback, useMemo, useState } from 'react'
import { Undo2, Redo2, Trash2 } from 'lucide-react'
import {
  ITEM_COLORS, RESTORATIONS_OF, normaliseCatalog, materialLabel, teethOf, implantsOf, teethLabel, restorationLabel,
  togglePontic, toggleImplant, removeItem, resetTeeth, markMissing, updateItem, shrinkItem,
  type CaseItem, type CaseState,
} from '@shared/case'
import { createEmptyNewJobState, type NewJobState } from '@shared/wizard'
import type { CatalogueItem } from '@shared/network/order'
import { catalogueAsTypes } from '../../lib/orderView'
import { useCaseEditor } from '../../components/NewJobWizard/case/useCaseEditor'
import { CaseChart } from '../../components/NewJobWizard/case/CaseChart'
import { CaseRail } from '../../components/NewJobWizard/case/CaseRail'
import { QuickJobsButton } from '../../components/NewJobWizard/case/QuickJobs'
import { SelectionBar } from '../../components/NewJobWizard/case/SelectionBar'
import { ToothMenu, MENU_RESTORATIONS, type ToothMenuActions } from '../../components/NewJobWizard/case/ToothMenu'
import { MissingToothDialog } from '../../components/NewJobWizard/case/MissingToothDialog'
import { WivoIcon } from '../../components/icons/WivoIcon'
import { RESTORATION_ICON } from '../../components/NewJobWizard/case/restorationIcons'
import { t } from '@/lib/i18n'

const CHIP = (on: boolean) => `min-h-10 rounded-xl px-3 text-sm flex items-center gap-1.5 ${on ? 'border-2 border-accent bg-accent/10 font-semibold' : 'border border-ink-faint/40'}`

export function NetworkCaseBuilder({ catalog, kase, onChange }: {
  catalog: readonly CatalogueItem[]
  kase: CaseState
  onChange: (kase: CaseState) => void
}) {
  const types = useMemo(() => catalogueAsTypes(catalog), [catalog])
  // The generic material list (the client does not see the clinic's own catalogue): its label travels as the item's material.
  const materials = useMemo(() => normaliseCatalog(undefined), [])
  const [state, setState] = useState<NewJobState>(() => ({ ...createEmptyNewJobState(), case: kase }))
  const patch = useCallback((p: Partial<NewJobState>) => {
    setState(s => ({ ...s, ...p }))
    if (p.case) onChange(p.case)
  }, [onChange])
  // The receiving clinic's tooth chart (its catalogue says it, sql/158); a clinic before that: 28.
  const toothChart = catalog.find(c => c.tooth_chart === 32) ? 32 : 28
  // No shared bar in a Network order until order version 4 (docs/PLAN-FRAMEWORK.md §11): options stay options.
  const editor = useCaseEditor({ state, patch, catalog: materials, types, toothChart, bars: false })
  const [menu, setMenu] = useState<{ tooth: number; x: number; y: number } | null>(null)
  const colors = useMemo(() => new Map(editor.kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [editor.kase.items])
  const k = editor.kase

  const actions: ToothMenuActions = {
    make: (teeth, r) => editor.applyTo(teeth, r),
    missing: teeth => { editor.commit(markMissing(k, teeth)); editor.clearSelection() },
    togglePontic: tooth => editor.commit(togglePontic(k, tooth)),
    toggleImplant: tooth => editor.commit(toggleImplant(k, tooth)),
    sameAs: editor.sameAs,
    edit: id => editor.setActiveId(id),
    removeItem: id => editor.commit(removeItem(k, id)),
    clear: teeth => { editor.commit(resetTeeth(k, teeth)); editor.clearSelection() },
    removeFromItem: (id, teeth) => { editor.commit(shrinkItem(k, id, teeth)); editor.clearSelection() },
    ...(editor.chart.layout === 28 ? { showWisdom: () => editor.setShowWisdom(true) } : {}),
    select: { add: editor.addToSelection, from: editor.selectFrom, arch: editor.selectArch },
  }
  const change = (id: string, p: Partial<CaseItem>) => editor.commit(updateItem(k, id, p))

  return (
    <div className="space-y-3">
      <div className="card space-y-3 rounded-2xl p-3">
        <p className="text-sm text-ink-muted">{t('networkCase.help')}</p>
        <CaseRail brush={editor.brush} onBrush={editor.setBrush} vertical={false} footer={<QuickJobsButton editor={editor} vertical={false} sheet />} />
        {editor.brush !== 'select' && RESTORATIONS_OF[editor.brush].length > 1 && (
          <div role="radiogroup" aria-label={t('caseEditor.kind')} className="flex flex-wrap gap-1.5">
            {RESTORATIONS_OF[editor.brush].map(v => (
              <button key={v} type="button" role="radio" aria-checked={editor.spec?.restoration === v} className={CHIP(editor.spec?.restoration === v)}
                onClick={() => editor.brush !== 'select' && editor.setBrushSpec(editor.brush, { restoration: v })}>
                <WivoIcon name={RESTORATION_ICON[v]} size={16} /> {restorationLabel(v)}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" className="min-h-10 rounded-xl border border-ink-faint/40 px-3 disabled:opacity-40" disabled={!editor.canUndo}
            onClick={editor.undo} aria-label={t('caseEditor.undo')}><Undo2 size={16} aria-hidden="true" /></button>
          <button type="button" className="min-h-10 rounded-xl border border-ink-faint/40 px-3 disabled:opacity-40" disabled={!editor.canRedo}
            onClick={editor.redo} aria-label={t('caseEditor.redo')}><Redo2 size={16} aria-hidden="true" /></button>
        </div>
        <SelectionBar selection={editor.selection} rangeFrom={editor.rangeFrom} onClear={editor.clearSelection} onCancelRange={editor.cancelRange} />
        <CaseChart kase={k} colors={colors} selection={editor.selection} anchor={editor.rangeFrom ?? editor.anchor} activeId={editor.activeId}
          mirror={false} minWidth={600} chart={editor.chart} onTooth={editor.paintTooth} onSweep={editor.paintSweep}
          onMenu={(tooth, x, y) => setMenu({ tooth, x, y })} holdToSelect />
        <p className="text-center text-sm text-ink-muted">{t('networkCase.holdHint')}</p>
        {editor.brush === 'select' && editor.selection.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-sm font-bold">{t('caseChart.teethHeading', { teeth: teethLabel(editor.selection) })}</p>
            <div className="flex flex-wrap gap-1.5">
              {MENU_RESTORATIONS.map(m => (
                <button key={m.r} type="button" className={CHIP(false)} onClick={() => editor.applyTo(editor.selection, m.r)}>
                  <WivoIcon name={m.icon} size={16} /> {restorationLabel(m.r)}
                </button>
              ))}
            </div>
          </div>
        )}
        {editor.brush === 'bar' && editor.selection.length > 1 && (
          <button type="button" className="btn-primary min-h-10 rounded-xl px-3 text-sm" onClick={() => editor.applyTo(editor.selection, 'bar')}>
            {t('caseEditor.makeBar')}</button>
        )}
      </div>

      {k.items.length === 0 ? (
        <p className="card rounded-2xl p-4 text-base text-ink-muted">{t('networkCase.noItems')}</p>
      ) : k.items.map(item => {
        const cat = catalog.find(c => c.name === item.too)
        const implants = implantsOf(item)
        return (
          <div key={item.id} className={`card space-y-2 rounded-2xl p-3 ${item.id === editor.activeId ? 'border-2' : ''}`}
            style={item.id === editor.activeId ? { borderColor: colors.get(item.id) } : undefined}>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: colors.get(item.id) }} aria-hidden="true">
                <WivoIcon name={RESTORATION_ICON[item.restoration ?? 'other']} size={18} />
              </span>
              <p className="min-w-0 flex-1 text-base font-bold">
                {restorationLabel(item.restoration ?? 'other')} <span className="font-semibold text-ink-muted">· {teethLabel(teethOf(item))}</span>
              </p>
              <button type="button" aria-label={t('caseDetails.remove')} onClick={() => editor.commit(removeItem(k, item.id))}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-bg-sidebar"><Trash2 size={16} aria-hidden="true" /></button>
            </div>
            <label className="block"><span className="label">{t('wizardRules.workType')}</span>
              <select className="input h-12 text-base" value={item.too} aria-invalid={!item.too}
                onChange={e => { editor.lockType(item.id, true); change(item.id, { too: e.target.value, valikud: undefined }) }}>
                <option value="">{t('networkCase.chooseType')}</option>
                {catalog.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select></label>
            {cat?.groups.map(g => (
              <div key={g.key} className="space-y-1">
                <p className="text-sm font-bold">{g.name}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.options.map(op => {
                    const now = item.valikud?.[g.key] ?? []
                    const on = now.includes(op.id)
                    return (
                      <button key={op.id} type="button" aria-pressed={on} className={CHIP(on)}
                        onClick={() => {
                          const next = on ? now.filter(x => x !== op.id) : g.multi ? [...now, op.id] : [op.id]
                          change(item.id, { valikud: { ...(item.valikud ?? {}), [g.key]: next } })
                        }}>{op.name}</button>
                    )
                  })}
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="label">{t('network.shade')}</span>
                <input className="input h-12 text-base" maxLength={20} placeholder="A2" value={item.shade?.base ?? ''}
                  onChange={e => change(item.id, { shade: e.target.value ? { base: e.target.value } : undefined })} /></label>
              <label className="block"><span className="label">{t('caseEditor.material')}</span>
                <select className="input h-12 text-base" value={item.materjal ?? ''}
                  onChange={e => change(item.id, { materjal: e.target.value || undefined, materialId: null })}>
                  <option value="">—</option>
                  {materials.materials.map(m => <option key={m.id} value={materialLabel(m)}>{materialLabel(m)}</option>)}
                  {item.materjal && !materials.materials.some(m => materialLabel(m) === item.materjal) && <option value={item.materjal}>{item.materjal}</option>}
                </select></label>
            </div>
            {implants.length > 0 && (
              <label className="block"><span className="label">{t('network.abutment')}</span>
                <input className="input h-12 text-base" maxLength={60} value={item.kruvi ?? ''}
                  onChange={e => change(item.id, { kruvi: e.target.value || undefined })} /></label>
            )}
            <label className="block"><span className="label">{t('caseEditor.note')}</span>
              <input className="input h-12 text-base" maxLength={500} value={item.note ?? ''}
                onChange={e => change(item.id, { note: e.target.value || undefined })} /></label>
          </div>
        )
      })}

      <MissingToothDialog ask={editor.missingAsk} onAnswer={editor.answerMissing} />
      {menu && (
        <ToothMenu kase={k} tooth={menu.tooth} x={menu.x} y={menu.y} actions={actions}
          teeth={editor.selection.includes(menu.tooth) ? editor.selection : [menu.tooth]} selected={editor.selection.includes(menu.tooth)} onClose={() => setMenu(null)} />
      )}
    </div>
  )
}
