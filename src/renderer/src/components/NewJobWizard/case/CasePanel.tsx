/**
 * The panel beside the chart. One of three, by what is going on:
 *
 *   - an item is open ("editing now"): the item editor, every field of it;
 *   - a brush is on: the brush's options (what the next teeth get) and how to
 *     use it;
 *   - Select with teeth selected that are all in one item: that item's editor,
 *     with the teeth's own options on top (Pontic / Implant on this tooth,
 *     Missing, Remove from item; Kevin, 2026-11-30);
 *   - Select with other teeth selected: what to make of them.
 *
 * On a wide screen the panel is two halves (`part`; Kevin, 2026-12-01, the
 * way CEREC does it): WHAT is made (the teeth's own options, the kind, the
 * work type, what to make of selected teeth, a brush's kinds) left of the
 * chart, HOW it is made (material, method, machine, shade, bridge, implants,
 * design, options, note, More) right of it. Without `part`, one panel, top to
 * bottom, in the same order as always (the phone, a narrow window).
 */
import { useId, useState } from 'react'
import { Trash2, X, Copy, ChevronDown } from 'lucide-react'
import {
  CATEGORY_OF, RESTORATIONS_OF, JOINED, OVERLAY, WHOLE_ARCH,
  updateItem, removeItem, setImplantSpec, markMissing, implantsOf, teethOf, ponticsOf, teethLabel, chartOrder, archOf,
  ownerOf, shrinkItem, togglePontic, toggleImplant, type CaseState,
  restorationLabel, resolveItem, quickJobSteps, workTypeFor, materialOf, workTypesForKind,
  ownsField, sharingItems, setSharedField, setFieldOwn, type SharedField, takesFinish, ownFinish, shareFinish, cleanFinish,
  isFramework, barOf, barIds, membersOf, setBarItems,
  type CaseCatalog, type CaseItem, type Restoration, type Category, type Arch, type Finish,
} from '@shared/case'
import { DIE_SHADES, dieShadeOf } from '@/config/dieShades'
import { GLAZE_OPTIONS, TEXTURE_OPTIONS, finishLabel } from '../steps/StepMaterial'
import { frameworkTypeFor, type WorkType } from '@shared/pricing/workTypes'
import { useSettings } from '@/stores/useSettings'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { OptionGroupsPicker } from '../production/OptionGroupButtons'
import { WIZARD_INPUT, WIZARD_LABEL, FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@shared/i18n'
import type { CaseEditor, BrushSpec } from './useCaseEditor'
import { MENU_RESTORATIONS, toothToggles, canTakeOut } from './ToothMenu'
import { RESTORATION_ICON } from './restorationIcons'
import { brushLabel } from './CaseRail'
import {
  MaterialField, MethodField, MachineField, ShadeField, ImplantField, BridgeFields, DesignModeField,
} from './ItemFields'

export { RESTORATION_ICON }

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

/** Does this kind take a shade (and a stump shade, glaze and texture)? Appliances and models do not. */
const takesShade = takesFinish

/**
 * The job's stump shade, glaze and texture (state.dieShade / glaze /
 * texture) and the wizard's way of changing them: what the item editor's
 * More edits while "Same for all items" is on.
 */
export interface JobFinish {
  value: Finish
  onChange: (patch: Finish) => void
  /**
   * The job-level values there are a place for. Edit job: the stump shade
   * only (`kondivarv`); a job's own glaze and texture were written into its
   * description when it was made, so there they are an item's own. Absent:
   * all three (Add Job).
   */
  only?: (keyof Finish)[]
}

/** Which half of the panel: what is made (left of the chart) or how it is made (right of it). */
export type PanelPart = 'what' | 'how'

export function CasePanel({ editor, catalog, types, colorOf, jobFinish, part }: {
  editor: CaseEditor
  catalog: CaseCatalog
  types: readonly WorkType[]
  colorOf: (id: string) => string
  /** Without it the item editor has no More (stump shade, glaze, texture). */
  jobFinish?: JobFinish
  /** Only this half (a wide screen); without it, the whole panel. */
  part?: PanelPart
}) {
  if (editor.active) return <ItemEditor editor={editor} item={editor.active} catalog={catalog} types={types} color={colorOf(editor.active.id)} jobFinish={jobFinish} part={part} />
  if (editor.brush !== 'select') return <BrushPanel editor={editor} catalog={catalog} types={types} category={editor.brush} part={part} />
  const owner = selectionOwner(editor.kase, editor.selection)
  if (owner) return <ItemEditor editor={editor} item={owner} catalog={catalog} types={types} color={colorOf(owner.id)} jobFinish={jobFinish} part={part} />
  // The start help and what to make of the selected teeth are all What.
  return part === 'how' ? null : <SelectionPanel editor={editor} narrow={part === 'what'} />
}

/** The item every selected tooth is in, if they are all in one; else null (none selected, a tooth without an item, two items). */
export function selectionOwner(kase: CaseState, selection: readonly number[]): CaseItem | null {
  const first = selection.length ? ownerOf(kase, selection[0]) : null
  return first && selection.every(tt => ownerOf(kase, tt)?.id === first.id) ? first : null
}

// ─── Select: what to make of the selected teeth ─────────────────────────────

function SelectionPanel({ editor, narrow }: {
  editor: CaseEditor
  /** In the narrow What column: the choices wrap by their length (two columns would cut "Implantaadikroon"). */
  narrow?: boolean
}) {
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
        <button type="button" onClick={() => editor.clearSelection()} className={`min-h-[36px] px-2 rounded-lg text-ink-muted hover:text-ink ${FOCUS_RING}`}
          aria-label={t('caseEditor.clearSelection')} title={t('caseEditor.clearSelection')}>
          <X size={18} />
        </button>
      </div>
      <p className="text-base text-ink-muted">{t('caseEditor.makeWhat')}</p>
      <div className={narrow ? 'flex flex-wrap gap-2' : 'grid grid-cols-2 gap-2'}>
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
        <button type="button" className={CHIP(false)} onClick={() => { editor.commit(markMissing(editor.kase, sel)); editor.clearSelection() }}>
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

function BrushPanel({ editor, catalog, types, category, part }: {
  editor: CaseEditor; catalog: CaseCatalog; types: readonly WorkType[]; category: Category; part?: PanelPart
}) {
  const { settings } = useSettings()
  const b = editor.specs[category]
  const set = (p: Partial<BrushSpec>) => editor.setBrushSpec(category, p)
  const r = b.restoration
  const material = materialOf(catalog, b.materialId)
  const autoType = workTypeFor(r, { category: material?.category ?? null, method: b.method }, catalog, types)
  const variants = RESTORATIONS_OF[category]
  const pending = category === 'bar' ? editor.selection : []
  const what = part !== 'how'
  const how = part !== 'what'

  return (
    <div className="card p-5 flex flex-col gap-4" data-panel-part={part}>
      <div className="flex items-center gap-2">
        <span className="w-9 h-9 rounded-xl bg-accent text-white flex items-center justify-center"><WivoIcon name={RESTORATION_ICON[r]} size={22} /></span>
        <h3 className="text-lg font-bold text-ink">{t('caseEditor.brushTitle', { brush: brushLabel(category) })}</h3>
      </div>
      {what && <>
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
                onClick={() => editor.applyMany(quickJobSteps(q, [a], [], [], editor.chart.row))}>
                {q === 'all_on_4' ? 'All-on-4' : 'All-on-6'} · {a === 'upper' ? t('wizard.upperJaw') : t('wizard.lowerJaw')}
              </button>
            )))}
          </div>
        </div>
      )}
      </>}

      {how && <>
      {(category === 'implant' || category === 'bar') && (
        <ImplantField catalog={catalog} value={b.implant} onChange={implant => set({ implant })} heading={t('caseEditor.implantForBrush')} />
      )}
      {!WHOLE_ARCH.has(r) && !OVERLAY.has(r) || r === 'denture_full' || r === 'night_guard' || r === 'splint' ? (
        <>
          <MaterialField catalog={catalog} restoration={r} value={b.materialId} label={b.materjal} onChange={(materialId, method, label) => set({ materialId, materjal: materialId ? undefined : label || undefined, ...(method ? { method, methodOther: undefined } : {}) })} />
          <MethodField catalog={catalog} materialId={b.materialId} value={b.method} other={b.methodOther} onChange={(method, other) => set({ method, methodOther: method ? undefined : other })} />
          <MachineField machines={settings.masinad} catalog={catalog} value={b.masina} onChange={masina => set({ masina })} />
        </>
      ) : (
        <MaterialField catalog={catalog} restoration={r} value={b.materialId} label={b.materjal} onChange={(materialId, method, label) => set({ materialId, materjal: materialId ? undefined : label || undefined, ...(method ? { method, methodOther: undefined } : {}) })} />
      )}
      {takesShade(r) && <ShadeField value={b.shade} onChange={shade => set({ shade })} />}
      {JOINED.has(r) && r !== 'bar' && (
        <BridgeFields connector={b.connector} cantilever={b.cantilever} showCantilever={r === 'bridge'}
          onChange={p => set(p)} />
      )}
      {!OVERLAY.has(r) && <DesignModeField catalog={catalog} value={b.designMode} onChange={designMode => set({ designMode })} />}
      </>}
    </div>
  )
}

// ─── The item editor ────────────────────────────────────────────────────────

function ItemEditor({ editor, item, catalog, types, color, jobFinish, part }: {
  editor: CaseEditor; item: CaseItem; catalog: CaseCatalog; types: readonly WorkType[]; color: string; jobFinish?: JobFinish; part?: PanelPart
}) {
  const { settings } = useSettings()
  const noteId = useId(); const typeId = useId()
  const r = item.restoration ?? 'other'
  const locked = editor.typeLocked.has(item.id)
  const implants = implantsOf(item)
  const active = types.filter(w => !w.arhiivis || w.nimi === item.too)
  // The kind chips already say what it is: the work type is a choice only where the kind has
  // several (Kevin, 2026-12-01: "Kroon" twice). Otherwise one line and Change.
  const [changingType, setChangingType] = useState<string | null>(null)
  const typeChoices = workTypesForKind(r, catalog, types)
  const typeSelect = !item.too || changingType === item.id || typeChoices.length > 1 || (!!item.too && !typeChoices.includes(item.too))
  // The selected teeth that are this item's: their own options go on top.
  const here = chartOrder(editor.selection.filter(tt => teethOf(item).includes(tt)))

  /** Change the item; a change of kind, material or method picks the work type again unless it was chosen by hand. */
  const change = (p: Partial<CaseItem>, retype = false) => {
    let next = updateItem(editor.kase, item.id, p)
    if (retype) {
      const updated = next.items.find(i => i.id === item.id)!
      next = updateItem(next, item.id, resolveItem(updated, catalog, types, locked))
    }
    editor.commit(next)
  }

  const kindChoices = isFramework(item) ? [] : RESTORATIONS_OF[CATEGORY_OF[r]]
  // A shared framework (docs/PLAN-FRAMEWORK.md §5.5): a bar's items, or the bar this item is on.
  const bar = isFramework(item)
  const members = bar ? membersOf(editor.kase, item) : []
  const onBar = bar ? null : barOf(editor.kase, item.id)
  const library = (settings.tooValikud ?? []) as { id: string }[]
  const barOptions = editor.barsAllowed ? new Set(library.map(o => o.id).filter(id => frameworkTypeFor(types, id))) : undefined

  /**
   * Shade, material, method and machine are "Same for all items" by default
   * (Kevin, 2026-11-30): an edit reaches every item of the same kind sharing
   * it (each picks its work type again, unless chosen by hand). An item that
   * keeps its own changes alone.
   */
  const changeShared = (field: SharedField, p: Partial<CaseItem>, retype = false) => {
    const r0 = setSharedField(editor.kase, item.id, field, p)
    let next = r0.state
    if (retype) {
      for (const id of r0.ids) {
        const updated = next.items.find(i => i.id === id)
        if (updated) next = updateItem(next, id, resolveItem(updated, catalog, types, editor.typeLocked.has(id)))
      }
    }
    editor.commit(next)
  }
  /** The toggle under a shared field: shown while another item shares it, or this one keeps its own. */
  // A render function, not a component: a new component type each render would lose the checkbox's focus.
  const sameToggle = (field: SharedField) => {
    const own = ownsField(item, field)
    if (!own && sharingItems(editor.kase, item, field).length === 0) return null
    return (
      <label className="flex items-center gap-2 text-sm text-ink-soft">
        <input type="checkbox" className="h-4 w-4" checked={!own}
          onChange={e => editor.commit(setFieldOwn(editor.kase, item.id, field, !e.target.checked))} />
        {t('caseEditor.sameForAllItems')}
      </label>
    )
  }

  const what = part !== 'how'
  const how = part !== 'what'

  return (
    <div className="card p-5 flex flex-col gap-4" aria-label={t('caseEditor.editing')} data-panel-part={part}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ background: color }}>
            <WivoIcon name={RESTORATION_ICON[r]} size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-muted">{t('caseEditor.editing')}</p>
            {/* Wraps whole: the teeth ("12–21") never split. */}
            <h3 className="text-lg font-bold text-ink break-words">{restorationLabel(r)} · <span className="whitespace-nowrap">{teethLabel(teethOf(item)) || '—'}</span></h3>
          </div>
        </div>
        {/* Done editing lets go of its teeth too: a selected tooth of the item would open it again. Once: on the What half. */}
        {what && (
          <button type="button" onClick={() => { editor.setActiveId(null); editor.clearSelection() }} className={`min-h-[36px] px-2 rounded-lg text-ink-muted hover:text-ink ${FOCUS_RING}`}
            aria-label={t('caseEditor.doneEditing')} title={t('caseEditor.doneEditing')}>
            <X size={18} />
          </button>
        )}
      </div>

      {what && <>

      {here.length > 0 && (
        <div role="group" aria-label={t('caseChart.teethHeading', { teeth: teethLabel(here) })} className="flex flex-col gap-2 rounded-xl border border-ink-faint/30 p-3">
          <span className="text-base font-semibold text-ink">{t('caseChart.teethHeading', { teeth: teethLabel(here) })}</span>
          <div className="flex flex-wrap gap-2">
            {here.length === 1 && toothToggles(item, here[0]).map(x => (
              <button key={x.key} type="button" aria-pressed={x.on} className={CHIP(x.on)}
                onClick={() => editor.commit(x.key === 'implant' ? toggleImplant(editor.kase, here[0]) : togglePontic(editor.kase, here[0]))}>
                <WivoIcon name={x.key === 'implant' ? 'implant_crown' : 'pontic'} size={18} />
                {x.key === 'implant' ? t('caseChart.implantHere') : t('icon.pontic')}
              </button>
            ))}
            <button type="button" className={CHIP(false)} onClick={() => { editor.commit(markMissing(editor.kase, here)); editor.clearSelection() }}>
              <WivoIcon name="missing" size={18} /> {t('case.r.missing')}
            </button>
            <button type="button" className={`${CHIP(false)} disabled:opacity-40`} disabled={!canTakeOut(editor.kase, item, here)}
              title={canTakeOut(editor.kase, item, here) ? undefined : t('caseChart.bridgeEndsOnly')}
              onClick={() => { editor.commit(shrinkItem(editor.kase, item.id, here)); editor.clearSelection() }}>
              {t('caseChart.removeFromItem')}
            </button>
          </div>
        </div>
      )}

      {bar && (
        <div className="flex flex-col gap-2 rounded-xl border border-ink-faint/30 p-3" data-bar-panel={item.id}>
          <span className={`text-base ${members.length ? 'text-ink' : 'font-semibold text-amber-700'}`}>
            {members.length
              ? t('framework.under', { items: members.map(o => `${restorationLabel(o.restoration ?? 'other')} ${teethLabel(teethOf(o))}`).join(', ') })
              : t('framework.onNoItem')}
          </span>
          {editor.barsAllowed && (
            <button type="button" className={`${CHIP(false)} self-start`} onClick={() => editor.editBar(item.id)}>
              <WivoIcon name="bar" size={18} /> {t('framework.editBar')}
            </button>
          )}
        </div>
      )}
      {onBar && (
        <div className="flex flex-col gap-2 rounded-xl border border-ink-faint/30 p-3" data-on-bar={onBar.id}>
          <span className="text-base text-ink">{t('framework.onBar', { teeth: teethLabel(teethOf(onBar)) })}</span>
          {editor.barsAllowed && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={CHIP(false)} onClick={() => editor.editBar(onBar.id)}>
                <WivoIcon name="bar" size={18} /> {t('framework.editBar')}
              </button>
              <button type="button" className={CHIP(false)}
                onClick={() => editor.commit(setBarItems(editor.kase, onBar.id, barIds(onBar).filter(x => x !== item.id)))}>
                {t('framework.takeOff')}
              </button>
            </div>
          )}
        </div>
      )}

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
        {typeSelect ? (
          <>
            <label htmlFor={typeId} className={WIZARD_LABEL}>{t('caseEditor.workType')}</label>
            <select id={typeId} className={WIZARD_INPUT} value={item.too}
              onChange={e => { editor.lockType(item.id, true); change({ too: e.target.value }); setChangingType(null) }}>
              {!item.too && <option value="">{t('caseSetup.chooseWorkType')}</option>}
              {active.map(w => <option key={w.nimi} value={w.nimi}>{w.nimi}</option>)}
            </select>
          </>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink-soft" data-work-type-line="">
            <span>{t('caseEditor.typeLine', { type: item.too })}</span>
            <button type="button" className={`text-sm font-semibold text-accent hover:underline ${FOCUS_RING}`}
              aria-label={t('caseEditor.changeTypeOf', { type: item.too })} onClick={() => setChangingType(item.id)}>
              {t('caseEditor.changeType')}
            </button>
          </p>
        )}
        {locked && (
          <button type="button" className="mt-1 text-sm text-accent hover:underline"
            onClick={() => { editor.lockType(item.id, false); editor.commit(updateItem(editor.kase, item.id, resolveItem(item, catalog, types, false))) }}>
            {t('caseEditor.typeAuto')}
          </button>
        )}
      </div>
      </>}

      {how && <>

      <div className="flex flex-col gap-1">
        <MaterialField catalog={catalog} restoration={r} value={item.materialId} label={item.materjal}
          onChange={(materialId, method, label) => changeShared('material', { materialId, ...(method ? { method, methodOther: undefined } : {}), materjal: label || undefined }, true)} />
        {sameToggle('material')}
      </div>
      <div className="flex flex-col gap-1">
        <MethodField catalog={catalog} materialId={item.materialId} value={item.method} other={item.methodOther} onChange={(method, other) => changeShared('method', { method, methodOther: method ? undefined : other }, true)} />
        {sameToggle('method')}
      </div>
      <div className="flex flex-col gap-1">
        <MachineField machines={settings.masinad} catalog={catalog} value={item.masina} onChange={masina => changeShared('machine', { masina: masina ?? undefined })} />
        {sameToggle('machine')}
      </div>
      {takesShade(r) && (
        <div className="flex flex-col gap-1">
          <ShadeField value={item.shade} onChange={shade => changeShared('shade', { shade: Object.keys(shade).length ? shade : undefined })} />
          {sameToggle('shade')}
        </div>
      )}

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

      {!OVERLAY.has(r) && <DesignModeField catalog={catalog} value={item.designMode} onChange={designMode => change({ designMode })} />}

      {item.too && <OptionGroupsPicker typeName={item.too} value={item.valikud} barOptions={barOptions}
        onChange={valikud => editor.setOptions(item.id, Object.keys(valikud).length ? valikud : undefined)} />}

      <div>
        <label htmlFor={noteId} className={WIZARD_LABEL}>{t('caseEditor.note')}</label>
        <textarea id={noteId} rows={2} className={WIZARD_INPUT} value={item.note ?? ''}
          placeholder={r === 'other' ? t('caseEditor.otherNoteHint') : ''}
          onChange={e => change({ note: e.target.value || undefined })} />
      </div>

      {jobFinish && takesFinish(r) && (
        <ItemMore key={item.id} item={item} job={jobFinish.value} jobOnly={jobFinish.only}
          many={editor.kase.items.filter(i => takesFinish(i.restoration ?? 'other')).length > 1}
          onJob={jobFinish.onChange}
          onItem={finish => change({ finish })}
          onShare={same => editor.commit(same ? shareFinish(editor.kase, item.id) : ownFinish(editor.kase, item.id, jobFinish.value))} />
      )}
      </>}

      {what && (
        <button type="button" onClick={() => { editor.commit(removeItem(editor.kase, item.id)); editor.setActiveId(null) }}
          className={`self-start min-h-[40px] px-3 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 flex items-center gap-1.5 ${FOCUS_RING}`}>
          <Trash2 size={16} aria-hidden="true" /> {t('caseChart.removeItem')}
        </button>
      )}
    </div>
  )
}


// ─── More: stump shade, glaze, texture ──────────────────────────────────────

/**
 * The item editor's More (docs/WORK-STEPS-PLAN.md §13, A2), closed until
 * opened: the stump shade (ND1–ND9, a compact swatch row, or Not needed), the
 * glaze and the texture.
 *
 * "Same for all items" is on while the item has no `finish` of its own: the
 * controls then change the job's values. Turning it off gives the item a copy
 * of the job's values to change on its own; on again drops the item's own.
 * With one item there is nothing to share with and no checkbox (an item that
 * still has its own values keeps it, so they can be given back to the job).
 */
export function ItemMore({ item, job, jobOnly, many, onJob, onItem, onShare, initialOpen = false }: {
  item: CaseItem
  /** The job's values. */
  job: Finish
  /** The job-level values there are (JobFinish.only); absent: all three. */
  jobOnly?: (keyof Finish)[]
  /** Does the case have more than one item that takes these? */
  many: boolean
  onJob: (patch: Finish) => void
  onItem: (finish: Finish) => void
  /** true: "Same for all items" on (the item drops its own); false: off (the item copies the job's). */
  onShare: (same: boolean) => void
  initialOpen?: boolean
}) {
  const [open, setOpen] = useState(initialOpen)
  const panelId = useId(); const sameId = useId()
  const same = !item.finish
  const value: Finish = item.finish ?? job
  const set = (p: Finish) => (same ? onJob(p) : onItem(cleanFinish({ ...item.finish, ...p })))
  const summary = [value.dieShade, value.glaze ? finishLabel(value.glaze) : null, value.texture ? finishLabel(value.texture) : null]
    .filter(Boolean).join(' · ')
  // While it follows the job, only what the job has a place for.
  const shows = (k: keyof Finish) => !same || !jobOnly || jobOnly.includes(k)
  const hidden = (['dieShade', 'glaze', 'texture'] as const).some(k => !shows(k))

  return (
    <div className="rounded-xl border border-ink-faint/30">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(o => !o)}
        className={`w-full min-h-[44px] px-3 flex items-center gap-2 rounded-xl text-left ${FOCUS_RING}`}>
        <ChevronDown size={18} aria-hidden="true" className={`flex-shrink-0 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        <span className="text-base font-semibold text-ink">{t('caseEditor.more')}</span>
        {summary && <span className="ml-auto min-w-0 break-words text-right text-sm text-ink-muted tabular-nums">{summary}</span>}
      </button>
      {open && (
        <div id={panelId} className="flex flex-col gap-4 px-3 pb-3">
          {(many || !same || !!jobOnly) && (
            <div>
              <label htmlFor={sameId} className="flex items-center gap-2.5 min-h-[44px] text-base text-ink cursor-pointer">
                <input id={sameId} type="checkbox" className="h-5 w-5 accent-accent" checked={same} onChange={e => onShare(e.target.checked)} />
                {t('caseEditor.sameForAllItems')}
              </label>
              <p className="text-sm text-ink-muted">{t('caseEditor.sameForAllItemsHelp')}</p>
            </div>
          )}
          {shows('dieShade') && <StumpShadeRow value={value.dieShade ?? null} onChange={dieShade => set({ dieShade })} />}
          {shows('glaze') && <FinishChips label={t('wizard.glaze')} options={GLAZE_OPTIONS} value={value.glaze ?? null} onChange={glaze => set({ glaze })} />}
          {shows('texture') && <FinishChips label={t('wizard.texture')} options={TEXTURE_OPTIONS} value={value.texture ?? null} onChange={texture => set({ texture })} />}
          {hidden && <p className="text-sm text-ink-muted">{t('caseEditor.jobFinishInDescription')}</p>}
        </div>
      )}
    </div>
  )
}

/** ND1–ND9 as one compact row of round swatches (light to dark, never re-sorted), and Not needed. */
function StumpShadeRow({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const label = t('wizard.stumpShade')
  const known = dieShadeOf(value)
  return (
    <div>
      <span className={WIZARD_LABEL}>{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap items-start gap-1">
        {DIE_SHADES.map(s => {
          const on = known?.code === s.code
          return (
            <button key={s.code} type="button" role="radio" aria-checked={on} title={s.note} data-die-shade={s.code}
              onClick={() => onChange(on ? null : s.code)}
              className={`w-11 min-h-[44px] flex flex-col items-center gap-0.5 rounded-lg py-1 ${FOCUS_RING} ${on ? 'bg-accent/10' : 'hover:bg-bg-sidebar'}`}>
              <span aria-hidden="true" className={`block w-7 h-7 rounded-full border ${on ? 'border-2 border-accent ring-2 ring-accent/30' : 'border-ink-faint/50'}`}
                style={{ backgroundColor: s.hex }} />
              <span className={`text-xs tabular-nums ${on ? 'font-bold text-ink' : 'text-ink-muted'}`}>{s.code}</span>
            </button>
          )
        })}
        <button type="button" role="radio" aria-checked={value == null} onClick={() => onChange(null)}
          className={`${CHIP(value == null)} self-center`}>
          {t('caseEditor.notNeeded')}
        </button>
      </div>
      {/* A stump shade typed in words on an older draft: still said, never lost by looking. */}
      {value && !known && <p className="mt-1 text-sm text-ink-soft">{value}</p>}
    </div>
  )
}

/** Glaze or texture: one of the list, or none (pressing the chosen one again). */
function FinishChips({ label, options, value, onChange }: {
  label: string; options: readonly string[]; value: string | null; onChange: (v: string | null) => void
}) {
  return (
    <div>
      <span className={WIZARD_LABEL}>{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(o => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className={CHIP(value === o)}
            onClick={() => onChange(value === o ? null : o)}>
            {finishLabel(o)}
          </button>
        ))}
      </div>
    </div>
  )
}
