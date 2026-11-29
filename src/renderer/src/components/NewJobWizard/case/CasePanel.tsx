/**
 * The panel beside the chart. One of three, by what is going on:
 *
 *   - an item is open ("editing now"): the item editor, every field of it;
 *   - a brush is on: the brush's options (what the next teeth get) and how to
 *     use it;
 *   - Select with teeth selected: what to make of them.
 */
import { useId } from 'react'
import { Trash2, X, Copy } from 'lucide-react'
import {
  CATEGORY_OF, RESTORATIONS_OF, JOINED, OVERLAY, WHOLE_ARCH,
  updateItem, removeItem, setImplantSpec, markMissing, implantsOf, teethOf, ponticsOf, teethLabel, chartOrder, archOf,
  restorationLabel, resolveItem, quickJobSteps, workTypeFor, materialOf,
  type CaseCatalog, type CaseItem, type Restoration, type Category, type Arch,
} from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import { useSettings } from '@/stores/useSettings'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { OptionGroupsPicker } from '../production/OptionGroupButtons'
import { WIZARD_INPUT, WIZARD_LABEL, FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@shared/i18n'
import type { CaseEditor, BrushSpec } from './useCaseEditor'
import { MENU_RESTORATIONS } from './ToothMenu'
import { brushLabel } from './CaseRail'
import {
  MaterialField, MethodField, MachineField, ShadeField, ImplantField, BridgeFields, DesignModeField,
} from './ItemFields'

export const RESTORATION_ICON: Record<Restoration, IconKey> = {
  crown: 'crown', partial_crown: 'partial_crown', inlay: 'inlay', onlay: 'onlay', veneer: 'veneer', temporary: 'temporary',
  bridge: 'bridge', implant_crown: 'implant_crown', implant_bridge: 'bridge', bar: 'bar', night_guard: 'guard', splint: 'guard',
  surgical_guide: 'surgical_guide', tray: 'tray', denture_full: 'denture_full', denture_partial: 'denture_partial',
  wax_up: 'wax_up', smile_design: 'veneer', other: 'crown',
}

const CHIP = (on: boolean) => `min-h-[40px] px-3 rounded-xl border text-[15px] flex items-center gap-1.5 ${FOCUS_RING} ${
  on ? 'border-2 border-accent bg-accent/10 font-semibold text-ink' : 'border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink'}`

/**
 * Changing an item's kind within its brush: an implant crown has an implant
 * under every tooth; an implant bridge keeps its ends on implants and the
 * middle as pontics.
 */
function kindPatch(item: CaseItem, v: Restoration): Partial<CaseItem> {
  const teeth = chartOrder(teethOf(item))
  if (v === 'implant_crown') return { restoration: v, implantaadid: teeth.join(','), pontics: undefined, bridge: undefined }
  if (v === 'implant_bridge') {
    const ends = [...new Set([teeth[0], teeth[teeth.length - 1]])]
    return { restoration: v, bridge: true, implantaadid: ends.join(','), pontics: teeth.filter(x => !ends.includes(x)).join(',') }
  }
  return { restoration: v }
}

/** Does this kind take a shade? Appliances and models do not. */
const takesShade = (r: Restoration) => !OVERLAY.has(r) && r !== 'bar'

export function CasePanel({ editor, catalog, types, colorOf }: {
  editor: CaseEditor
  catalog: CaseCatalog
  types: readonly WorkType[]
  colorOf: (id: string) => string
}) {
  if (editor.active) return <ItemEditor editor={editor} item={editor.active} catalog={catalog} types={types} color={colorOf(editor.active.id)} />
  if (editor.brush !== 'select') return <BrushPanel editor={editor} catalog={catalog} types={types} category={editor.brush} />
  return <SelectionPanel editor={editor} />
}

// ─── Select: what to make of the selected teeth ─────────────────────────────

function SelectionPanel({ editor }: { editor: CaseEditor }) {
  const sel = editor.selection
  if (sel.length === 0) {
    return (
      <div className="card p-5 flex flex-col gap-3">
        <h3 className="text-lg font-bold text-ink">{t('caseEditor.startTitle')}</h3>
        <p className="text-base text-ink-muted">{t('caseEditor.startHelp')}</p>
        <ul className="text-base text-ink-soft list-disc pl-5 space-y-1">
          <li>{t('caseEditor.tipClick')}</li>
          <li>{t('caseEditor.tipShift')}</li>
          <li>{t('caseEditor.tipMenu')}</li>
          <li>{t('caseEditor.tipBrush')}</li>
        </ul>
      </div>
    )
  }
  const archesOf = [...new Set(sel.map(archOf))]
  return (
    <div className="card p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-ink">{t('caseChart.teethHeading', { teeth: teethLabel(sel) })}</h3>
        <button type="button" onClick={() => editor.setSelection([])} className={`min-h-[36px] px-2 rounded-lg text-ink-muted hover:text-ink ${FOCUS_RING}`}
          aria-label={t('caseEditor.clearSelection')} title={t('caseEditor.clearSelection')}>
          <X size={18} />
        </button>
      </div>
      <p className="text-base text-ink-muted">{t('caseEditor.makeWhat')}</p>
      <div className="grid grid-cols-2 gap-2">
        {MENU_RESTORATIONS.map(m => (
          <button key={m.r} type="button" className={CHIP(false)} onClick={() => editor.applyTo(sel, m.r)}>
            <WivoIcon name={m.icon} size={20} /> {restorationLabel(m.r)}
          </button>
        ))}
        {(['surgical_guide', 'wax_up', 'smile_design', 'denture_partial'] as Restoration[]).map(r => (
          <button key={r} type="button" className={CHIP(false)} onClick={() => editor.applyTo(sel, r)}>
            <WivoIcon name={RESTORATION_ICON[r]} size={20} /> {restorationLabel(r)}
          </button>
        ))}
        {(['night_guard', 'splint', 'tray', 'denture_full'] as Restoration[]).map(r => (
          <button key={r} type="button" className={CHIP(false)} onClick={() => editor.applyTo(sel, r)}
            title={archesOf.length > 1 ? t('wizard.bothJaws') : archesOf[0] === 'upper' ? t('wizard.upperJaw') : t('wizard.lowerJaw')}>
            <WivoIcon name={RESTORATION_ICON[r]} size={20} /> {restorationLabel(r)}
          </button>
        ))}
        <button type="button" className={CHIP(false)} onClick={() => editor.commit(markMissing(editor.kase, sel))}>
          <WivoIcon name="missing" size={20} /> {t('case.r.missing')}
        </button>
      </div>
      <p className="text-sm text-ink-muted">{t('caseEditor.makeUsesBrush')}</p>
    </div>
  )
}

// ─── A brush's options ──────────────────────────────────────────────────────

const BRUSH_HELP: Record<Category, MessageKey> = {
  single: 'caseEditor.helpSingle', bridge: 'caseEditor.helpBridge', implant: 'caseEditor.helpImplant',
  bar: 'caseEditor.helpBar', guard: 'caseEditor.helpGuard', denture: 'caseEditor.helpDenture',
}

function BrushPanel({ editor, catalog, types, category }: { editor: CaseEditor; catalog: CaseCatalog; types: readonly WorkType[]; category: Category }) {
  const { settings } = useSettings()
  const b = editor.specs[category]
  const set = (p: Partial<BrushSpec>) => editor.setBrushSpec(category, p)
  const r = b.restoration
  const material = materialOf(catalog, b.materialId)
  const autoType = workTypeFor(r, { category: material?.category ?? null, method: b.method }, catalog, types)
  const variants = RESTORATIONS_OF[category]
  const pending = category === 'bar' ? editor.selection : []

  return (
    <div className="card p-5 flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <span className="w-9 h-9 rounded-xl bg-accent text-white flex items-center justify-center"><WivoIcon name={RESTORATION_ICON[r]} size={22} /></span>
        <h3 className="text-lg font-bold text-ink">{t('caseEditor.brushTitle', { brush: brushLabel(category) })}</h3>
      </div>
      <p className="text-base text-ink-muted">{t(BRUSH_HELP[category])}</p>

      {variants.length > 1 && (
        <div role="radiogroup" aria-label={t('caseEditor.kind')} className="flex flex-wrap gap-2">
          {variants.map(v => (
            <button key={v} type="button" role="radio" aria-checked={r === v} className={CHIP(r === v)} onClick={() => set({ restoration: v })}>
              <WivoIcon name={RESTORATION_ICON[v]} size={18} /> {restorationLabel(v)}
            </button>
          ))}
        </div>
      )}

      <p className="text-sm text-ink-muted">
        {autoType ? t('caseEditor.becomesType', { type: autoType }) : t('caseEditor.noTypeYet')}
      </p>

      {category === 'bar' && (
        <div className="flex flex-col gap-2 rounded-xl border border-ink-faint/30 p-3">
          <span className="text-base font-semibold text-ink">
            {pending.length ? t('caseEditor.implantPositions', { teeth: teethLabel(pending) }) : t('caseEditor.noImplantPositions')}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending.length < 2} className={`${CHIP(true)} disabled:opacity-40`}
              onClick={() => editor.applyTo(pending, 'bar')}>
              <WivoIcon name="bar" size={18} /> {t('caseEditor.makeBar')}
            </button>
            {(['upper', 'lower'] as Arch[]).map(a => (['all_on_4', 'all_on_6'] as const).map(q => (
              <button key={`${a}${q}`} type="button" className={CHIP(false)}
                onClick={() => editor.applyMany(quickJobSteps(q, [a]))}>
                {q === 'all_on_4' ? 'All-on-4' : 'All-on-6'} · {a === 'upper' ? t('wizard.upperJaw') : t('wizard.lowerJaw')}
              </button>
            )))}
          </div>
        </div>
      )}

      {(category === 'implant' || category === 'bar') && (
        <ImplantField catalog={catalog} value={b.implant} onChange={implant => set({ implant })} heading={t('caseEditor.implantForBrush')} />
      )}
      {!WHOLE_ARCH.has(r) && !OVERLAY.has(r) || r === 'denture_full' || r === 'night_guard' || r === 'splint' ? (
        <>
          <MaterialField catalog={catalog} restoration={r} value={b.materialId} onChange={(materialId, method) => set({ materialId, ...(method ? { method } : {}) })} />
          <MethodField catalog={catalog} materialId={b.materialId} value={b.method} onChange={method => set({ method })} />
          <MachineField machines={settings.masinad} value={b.masina} onChange={masina => set({ masina })} />
        </>
      ) : (
        <MaterialField catalog={catalog} restoration={r} value={b.materialId} onChange={(materialId, method) => set({ materialId, ...(method ? { method } : {}) })} />
      )}
      {takesShade(r) && <ShadeField value={b.shade} onChange={shade => set({ shade })} />}
      {JOINED.has(r) && r !== 'bar' && (
        <BridgeFields connector={b.connector} cantilever={b.cantilever} showCantilever={r === 'bridge'}
          onChange={p => set(p)} />
      )}
      {!OVERLAY.has(r) && <DesignModeField value={b.designMode} onChange={designMode => set({ designMode })} />}
    </div>
  )
}

// ─── The item editor ────────────────────────────────────────────────────────

function ItemEditor({ editor, item, catalog, types, color }: {
  editor: CaseEditor; item: CaseItem; catalog: CaseCatalog; types: readonly WorkType[]; color: string
}) {
  const { settings } = useSettings()
  const noteId = useId(); const typeId = useId()
  const r = item.restoration ?? 'other'
  const locked = editor.typeLocked.has(item.id)
  const implants = implantsOf(item)
  const active = types.filter(w => !w.arhiivis || w.nimi === item.too)

  /** Change the item; a change of kind, material or method picks the work type again unless it was chosen by hand. */
  const change = (p: Partial<CaseItem>, retype = false) => {
    let next = updateItem(editor.kase, item.id, p)
    if (retype) {
      const updated = next.items.find(i => i.id === item.id)!
      next = updateItem(next, item.id, resolveItem(updated, catalog, types, locked))
    }
    editor.commit(next)
  }

  const kindChoices = RESTORATIONS_OF[CATEGORY_OF[r]]

  return (
    <div className="card p-5 flex flex-col gap-4" aria-label={t('caseEditor.editing')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ background: color }}>
            <WivoIcon name={RESTORATION_ICON[r]} size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-muted">{t('caseEditor.editing')}</p>
            <h3 className="text-lg font-bold text-ink truncate">{restorationLabel(r)} · {teethLabel(teethOf(item)) || '—'}</h3>
          </div>
        </div>
        <button type="button" onClick={() => editor.setActiveId(null)} className={`min-h-[36px] px-2 rounded-lg text-ink-muted hover:text-ink ${FOCUS_RING}`}
          aria-label={t('caseEditor.doneEditing')} title={t('caseEditor.doneEditing')}>
          <X size={18} />
        </button>
      </div>

      {kindChoices.length > 1 && (
        <div role="radiogroup" aria-label={t('caseEditor.kind')} className="flex flex-wrap gap-2">
          {kindChoices.map(v => (
            <button key={v} type="button" role="radio" aria-checked={r === v} className={CHIP(r === v)}
              onClick={() => change(kindPatch(item, v), true)}>
              <WivoIcon name={RESTORATION_ICON[v]} size={18} /> {restorationLabel(v)}
            </button>
          ))}
        </div>
      )}

      <div>
        <label htmlFor={typeId} className={WIZARD_LABEL}>{t('caseEditor.workType')}</label>
        <select id={typeId} className={WIZARD_INPUT} value={item.too}
          onChange={e => { editor.lockType(item.id, true); change({ too: e.target.value }) }}>
          {!item.too && <option value="">{t('caseSetup.chooseWorkType')}</option>}
          {active.map(w => <option key={w.nimi} value={w.nimi}>{w.nimi}</option>)}
        </select>
        {locked && (
          <button type="button" className="mt-1 text-sm text-accent hover:underline"
            onClick={() => { editor.lockType(item.id, false); editor.commit(updateItem(editor.kase, item.id, resolveItem(item, catalog, types, false))) }}>
            {t('caseEditor.typeAuto')}
          </button>
        )}
      </div>

      <MaterialField catalog={catalog} restoration={r} value={item.materialId} label={item.materjal}
        onChange={(materialId, method) => change({ materialId, ...(method ? { method } : {}), ...(materialId ? {} : { materjal: undefined }) }, true)} />
      <MethodField catalog={catalog} materialId={item.materialId} value={item.method} onChange={method => change({ method }, true)} />
      <MachineField machines={settings.masinad} value={item.masina} onChange={masina => change({ masina: masina ?? undefined })} />
      {takesShade(r) && <ShadeField value={item.shade} onChange={shade => change({ shade: Object.keys(shade).length ? shade : undefined })} />}

      {JOINED.has(r) && r !== 'bar' && (
        <>
          <p className="text-base text-ink-soft">
            {t('caseEditor.ponticsLine', { teeth: teethLabel(ponticsOf(item)) || '—' })}
          </p>
          <BridgeFields connector={item.connector} cantilever={item.cantilever} showCantilever={r === 'bridge'} onChange={p => change(p)} />
        </>
      )}

      {implants.length > 0 && (
        <div className="flex flex-col gap-3">
          {implants.length > 1 && (
            <button type="button" className={`${CHIP(false)} self-start`}
              onClick={() => editor.commit(setImplantSpec(editor.kase, item.id, 'all', item.implantSpecs?.[String(implants[0])] ?? {}))}>
              <Copy size={16} aria-hidden="true" /> {t('caseEditor.sameForAllImplants', { tooth: implants[0] })}
            </button>
          )}
          {chartOrder(implants).map(tooth => (
            <ImplantField key={tooth} catalog={catalog} heading={t('caseEditor.implantOnTooth', { tooth })}
              value={item.implantSpecs?.[String(tooth)]}
              onChange={s => editor.commit(setImplantSpec(editor.kase, item.id, tooth, s))} />
          ))}
        </div>
      )}

      {!OVERLAY.has(r) && <DesignModeField value={item.designMode} onChange={designMode => change({ designMode })} />}

      {item.too && <OptionGroupsPicker typeName={item.too} value={item.valikud} onChange={valikud => change({ valikud: Object.keys(valikud).length ? valikud : undefined })} />}

      <div>
        <label htmlFor={noteId} className={WIZARD_LABEL}>{t('caseEditor.note')}</label>
        <textarea id={noteId} rows={2} className={WIZARD_INPUT} value={item.note ?? ''}
          placeholder={r === 'other' ? t('caseEditor.otherNoteHint') : ''}
          onChange={e => change({ note: e.target.value || undefined })} />
      </div>

      <button type="button" onClick={() => { editor.commit(removeItem(editor.kase, item.id)); editor.setActiveId(null) }}
        className={`self-start min-h-[40px] px-3 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 flex items-center gap-1.5 ${FOCUS_RING}`}>
        <Trash2 size={16} aria-hidden="true" /> {t('caseChart.removeItem')}
      </button>
    </div>
  )
}

