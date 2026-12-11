/**
 * Settings → Case setup (docs/ADD-JOB-PLAN.md §2; every list the clinic's own,
 * 2.4.3): the tooth chart; the case lists (materials, implant systems with
 * their platforms, connections, Ti bases, scan bodies, methods, design modes,
 * machines), each added to (from Wivo's catalogue, grouped, one click, or
 * "+ New"), edited, hidden and put in order; the mapping "what is made + from
 * what → work type"; the steps per work type.
 *
 * The lists: shared/case/caseLists, saved through useSettings().setCaseCatalog
 * (clinic_settings.pricing.caseCatalog, with the shown materials and machines
 * in clinic_settings.materials / machines for older builds). Materials and
 * machines are ONE list each with Settings → Materials and Settings → Machines,
 * which draw the same cards (MaterialsListCard, MachinesListCard).
 *
 * Hiding, not deleting, is the normal way out: a job that has an entry keeps
 * it either way (the item stores its label), and Edit job shows a hidden entry
 * as chosen; a hidden entry can be shown again.
 */
import { useState } from 'react'
import { Plus, Trash2, Eye, EyeOff, ArrowUp, ArrowDown, BookOpen, Check } from 'lucide-react'
import { SectionCard } from '../ui/SectionCard'
import { DraftTextInput } from '../ui/DraftInput'
import { useSettings, useCaseCatalog, useWorkTypes, useToothChart } from '../../stores/useSettings'
import { useStockProducts } from '../../hooks/useStock'
import { usePermissions } from '../../hooks/usePermissions'
import { WivoIcon } from '../icons/WivoIcon'
import {
  MATERIAL_CATEGORIES, METHODS, RESTORATIONS, workTypeFor, guessCategory, materialLabel, systemLabel,
  materialCategoryLabel, methodLabel, restorationLabel, partLabel, optionLabel, isBuiltIn, moveEntry,
  addToList, addFromCatalogue, catalogueGroups, catalogueState,
  type CaseCatalog, type MaterialEntry, type ImplantSystem, type NamedPart, type MappingRule, type ListOption,
  type MaterialCategory, type Method, type Restoration, type SimpleListKind, type CatalogueKind,
} from '@shared/case'
import { t } from '@/lib/i18n'
import { useWorkflowTemplates } from '@/hooks/useWorkflowTemplates'

const FIELD = 'w-full min-h-[40px] rounded-lg border border-ink-faint/30 bg-bg-card px-3 text-base text-ink focus:border-accent outline-none disabled:opacity-60'
const ROW = 'grid gap-2 items-center py-2 border-t border-ink-faint/15 first:border-t-0'
const ICON_BTN = 'w-9 h-9 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-bg-sidebar disabled:opacity-40'
const ADD_BTN = 'flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-accent text-accent text-base font-semibold hover:bg-accent/10 disabled:opacity-40'

const METHOD_ICON: Record<Method, 'milled' | 'printed' | 'pressed' | 'layered' | 'cast'> = {
  milled: 'milled', printed: 'printed', pressed: 'pressed', layered: 'layered', cast: 'cast',
}

/** The clinic's lists and how to save a change to them. */
function useLists(): [CaseCatalog, (patch: Partial<CaseCatalog>) => void] {
  const lists = useCaseCatalog()
  const { setCaseCatalog } = useSettings()
  return [lists, (patch: Partial<CaseCatalog>) => setCaseCatalog({ ...lists, ...patch })]
}

export function CaseSetupSection({ canEdit }: { canEdit: boolean }) {
  return (
    <div className="space-y-5" data-case-setup>
      {!canEdit && <p className="text-sm text-ink-muted">{t('caseSetup.ownerOnly')}</p>}
      <p className="text-base text-ink-soft max-w-3xl">{t('caseLists.intro')}</p>
      <ToothChartCard canEdit={canEdit} />
      <MaterialsListCard canEdit={canEdit} note={t('caseLists.sameAsMaterials')} />
      <ImplantSystemsCard canEdit={canEdit} />
      <SimpleListCard kind="connections" canEdit={canEdit} title={t('caseLists.connectionsTitle')} subtitle={t('caseLists.connectionsSub')} />
      <PartsCard canEdit={canEdit} />
      <SimpleListCard kind="methods" canEdit={canEdit} title={t('caseLists.methodsTitle')} subtitle={t('caseLists.methodsSub')} />
      <SimpleListCard kind="designModes" canEdit={canEdit} title={t('caseLists.designModesTitle')} subtitle={t('caseLists.designModesSub')} />
      <MachinesListCard canEdit={canEdit} note={t('caseLists.sameAsMachines')} />
      <MappingCard canEdit={canEdit} />
    </div>
  )
}

/** Settings → Case setup → Tooth chart: 28 teeth (no wisdom teeth, the default) or 32, for the whole clinic. */
function ToothChartCard({ canEdit }: { canEdit: boolean }) {
  const mode = useToothChart()
  const { setToothChart } = useSettings()
  const option = (m: 28 | 32, label: string) => (
    <label key={m} className={`flex min-h-[48px] flex-1 cursor-pointer items-center gap-3 rounded-xl border px-4 text-base ${
      mode === m ? 'border-2 border-accent bg-accent/10 font-semibold text-ink' : 'border-ink-faint/40 text-ink-soft'} ${canEdit ? '' : 'cursor-not-allowed opacity-60'}`}>
      <input type="radio" name="tooth-chart" className="h-5 w-5 accent-accent" checked={mode === m} disabled={!canEdit}
        onChange={() => setToothChart(m)} />
      {label}
    </label>
  )
  return (
    <SectionCard title={t('caseSetup.chartTitle')} subtitle={t('caseSetup.chartSub')} info={t('caseSetup.chartInfo')}>
      <div role="radiogroup" aria-label={t('caseSetup.chartTitle')} className="flex flex-col gap-2 sm:flex-row">
        {option(28, t('caseSetup.chart28'))}
        {option(32, t('caseSetup.chart32'))}
      </div>
    </SectionCard>
  )
}

/**
 * Settings → Stages & templates → Steps per work type (docs/WORK-STEPS-PLAN.md
 * §13.3; moved here from Case setup in 2.5.0): the workflow each work type's
 * items follow in a new job's case flow, picked automatically (Add Job can
 * choose another per item, case/ItemTemplates). "The job's workflow" (no
 * choice) is the template the job is made from.
 */
export function WorkflowsCard({ canEdit }: { canEdit: boolean }) {
  const { types } = useWorkTypes()
  const { updateWorkType } = useSettings()
  const { data: templates = [] } = useWorkflowTemplates()
  const live = templates.filter(x => !x.archived)
  if (live.length < 2) return null
  const active = types.filter(w => !w.arhiivis)
  return (
    <SectionCard title={t('caseSetup.workflowsTitle')} subtitle={t('caseSetup.workflowsSub')}>
      <div className="flex flex-col">
        {active.map(w => (
          <label key={w.nimi} className={`${ROW} grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]`}>
            <span className="flex items-center gap-2 text-base text-ink">
              <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: w.hex }} aria-hidden="true" />{w.nimi}
            </span>
            <select className={FIELD} disabled={!canEdit} value={live.some(x => x.id === w.workflowId) ? w.workflowId : ''}
              aria-label={t('caseSetup.workflowFor', { type: w.nimi })}
              onChange={e => updateWorkType(w.nimi, { workflowId: e.target.value || undefined })}>
              <option value="">{t('caseSetup.workflowJob')}</option>
              {live.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        ))}
      </div>
    </SectionCard>
  )
}

// ─── The pieces every list has ───────────────────────────────────────────────

/** Shows the hidden rows on request: they are kept, but out of the way. */
function useHiddenToggle<T extends { archived?: boolean }>(rows: readonly T[]) {
  const [show, setShow] = useState(false)
  const hidden = rows.filter(r => r.archived).length
  const visible = show ? rows : rows.filter(r => !r.archived)
  const toggle = hidden > 0 ? (
    <button type="button" onClick={() => setShow(s => !s)} className="text-sm text-accent hover:underline" data-show-hidden>
      {show ? t('caseLists.hideHidden') : t('caseLists.showHidden', { n: hidden })}
    </button>
  ) : null
  return { visible, toggle, showing: show }
}

/** Up, down, hide / show, and remove (where it may be removed) for one row. */
function RowTools<T extends { id: string; archived?: boolean }>({ rows, row, canEdit, onChange, removable = true, showingHidden }: {
  rows: readonly T[]; row: T; canEdit: boolean; onChange: (rows: T[]) => void; removable?: boolean; showingHidden: boolean
}) {
  const among = showingHidden ? undefined : (e: T) => !e.archived
  const visible = rows.filter(e => !among || among(e))
  const i = visible.findIndex(e => e.id === row.id)
  const toggle = () => onChange(rows.map(e => (e.id === row.id ? (e.archived ? { ...e, archived: undefined } : { ...e, archived: true }) : e)))
  return (
    <div className="flex gap-1 justify-end">
      <button type="button" className={ICON_BTN} disabled={!canEdit || i <= 0} onClick={() => onChange(moveEntry(rows, row.id, -1, among))}
        title={t('caseLists.moveUp')} aria-label={t('caseLists.moveUp')}><ArrowUp size={16} /></button>
      <button type="button" className={ICON_BTN} disabled={!canEdit || i < 0 || i >= visible.length - 1} onClick={() => onChange(moveEntry(rows, row.id, 1, among))}
        title={t('caseLists.moveDown')} aria-label={t('caseLists.moveDown')}><ArrowDown size={16} /></button>
      <button type="button" className={ICON_BTN} disabled={!canEdit} onClick={toggle} data-hide={row.id}
        title={row.archived ? t('caseLists.show') : t('caseLists.hide')} aria-label={row.archived ? t('caseLists.show') : t('caseLists.hide')}>
        {row.archived ? <Eye size={16} /> : <EyeOff size={16} />}
      </button>
      {removable && (
        <button type="button" className={ICON_BTN} disabled={!canEdit} title={t('caseSetup.remove')} aria-label={t('caseSetup.remove')}
          onClick={() => { if (window.confirm(t('caseLists.removeConfirm'))) onChange(rows.filter(x => x.id !== row.id)) }}>
          <Trash2 size={16} />
        </button>
      )}
    </div>
  )
}

/** "+ New": one name, then Enter or Add. */
function NewEntry({ canEdit, onAdd, label }: { canEdit: boolean; onAdd: (name: string) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const add = () => { if (name.trim()) { onAdd(name.trim()); setName(''); setOpen(false) } }
  if (!open) {
    return (
      <button type="button" disabled={!canEdit} onClick={() => setOpen(true)} className={ADD_BTN} data-new-entry>
        <Plus size={16} aria-hidden="true" /> {label ?? t('caseLists.new')}
      </button>
    )
  }
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); add() }} data-new-entry-form>
      <input autoFocus className={`${FIELD} max-w-xs`} value={name} onChange={e => setName(e.target.value)}
        placeholder={t('caseLists.newPlaceholder')} aria-label={t('caseLists.newPlaceholder')}
        onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setName('') } }} />
      <button type="submit" disabled={!name.trim()} className={ADD_BTN}><Check size={16} aria-hidden="true" /> {t('caseLists.add')}</button>
      <button type="button" onClick={() => { setOpen(false); setName('') }} className="text-sm text-ink-muted hover:text-ink">{t('caseLists.cancel')}</button>
    </form>
  )
}

/** "Add from Wivo catalogue": the catalogue of one kind, grouped; one click adds an entry or shows a hidden one again. */
function CataloguePanel({ kind, lists, canEdit, onChange }: {
  kind: CatalogueKind; lists: CaseCatalog; canEdit: boolean; onChange: (lists: CaseCatalog) => void
}) {
  const [open, setOpen] = useState(false)
  const label = (e: unknown) => kind === 'materials' ? materialLabel(e as MaterialEntry)
    : kind === 'implantSystems' ? systemLabel(e as ImplantSystem) : partLabel(e as NamedPart)
  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={!canEdit} onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="self-start flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-ink-faint/40 text-ink-soft text-base hover:text-ink disabled:opacity-40" data-catalogue={kind}>
        <BookOpen size={16} aria-hidden="true" /> {t('caseLists.fromCatalogue')}
      </button>
      {open && (
        <div className="rounded-xl border border-ink-faint/30 bg-bg-sidebar/50 p-3 flex flex-col gap-3" data-catalogue-panel={kind}>
          <p className="text-sm text-ink-muted">{t('caseLists.catalogueHint')}</p>
          {catalogueGroups(kind, materialCategoryLabel).map(g => (
            <div key={g.key} className="flex flex-col gap-1.5" data-catalogue-group={g.key}>
              <h4 className="text-sm font-semibold text-ink-muted">{g.label}</h4>
              <div className="flex flex-wrap gap-1.5">
                {g.entries.map(e => {
                  const state = catalogueState(lists, kind, e)
                  return (
                    <button key={e.id} type="button" disabled={!canEdit || state === 'shown'} data-catalogue-entry={e.id}
                      onClick={() => onChange(addFromCatalogue(lists, kind, e.id))}
                      className={`min-h-[36px] px-2.5 rounded-lg border text-sm flex items-center gap-1 ${state === 'shown'
                        ? 'border-accent/40 bg-accent/10 text-ink-muted' : 'border-ink-faint/40 bg-bg-card text-ink hover:border-accent'}`}>
                      {state === 'shown' ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                      {label(e)}
                      {state === 'shown' && <span className="sr-only"> · {t('caseLists.inList')}</span>}
                      {state === 'hidden' && <span className="text-ink-faint"> · {t('caseLists.showAgain')}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const hiddenNote = (archived?: boolean) =>
  archived ? <span className="text-sm text-ink-muted lg:col-span-full">{t('caseLists.hiddenNote')}</span> : null

// ─── Materials (one list with Settings → Materials) ──────────────────────────

/**
 * The clinic's one materials list: Settings → Case setup and Settings →
 * Materials draw this same card. The prices (by name) and stock read it.
 */
export function MaterialsListCard({ canEdit, note }: { canEdit: boolean; note?: string }) {
  const [lists, save] = useLists()
  const { can } = usePermissions()
  const { data: products = [] } = useStockProducts(can('stock.read'))
  const rows = lists.materials
  const { visible, toggle, showing } = useHiddenToggle(rows)
  const set = (id: string, patch: Partial<MaterialEntry>) => save({ materials: rows.map(m => (m.id === id ? { ...m, ...patch } : m)) })
  const onChange = (materials: MaterialEntry[]) => save({ materials })

  return (
    <SectionCard title={t('caseSetup.materialsTitle')} subtitle={t('caseSetup.materialsSub')} info={t('caseLists.materialsInfo')}>
      {note && <p className="text-sm text-ink-muted -mt-2" data-one-list>{note}</p>}
      <div className="hidden lg:grid grid-cols-[1fr_1.3fr_1fr_1.6fr_1fr_auto] gap-2 text-sm font-semibold text-ink-muted">
        <span>{t('caseSetup.manufacturer')}</span><span>{t('caseSetup.product')}</span><span>{t('caseSetup.kind')}</span>
        <span>{t('caseSetup.methods')}</span><span>{t('caseSetup.stockLink')}</span><span className="w-[152px]" />
      </div>
      <div data-list="materials">
        {visible.length === 0 && <p className="text-base text-ink-muted py-2">{t('caseLists.empty')}</p>}
        {visible.map(m => (
          <div key={m.id} data-entry={m.id} className={`${ROW} grid-cols-1 lg:grid-cols-[1fr_1.3fr_1fr_1.6fr_1fr_auto] ${m.archived ? 'opacity-60' : ''}`}>
            <DraftTextInput className={FIELD} value={m.manufacturer} disabled={!canEdit} aria-label={t('caseSetup.manufacturer')}
              placeholder={t('caseSetup.manufacturer')} onCommit={v => set(m.id, { manufacturer: v.trim() })} />
            <DraftTextInput className={FIELD} value={m.product} disabled={!canEdit} aria-label={t('caseSetup.product')}
              onCommit={v => { if (v.trim()) set(m.id, { product: v.trim() }) }} />
            <select className={FIELD} value={m.category} disabled={!canEdit} aria-label={t('caseSetup.kind')}
              onChange={e => set(m.id, { category: e.target.value as MaterialCategory })}>
              {MATERIAL_CATEGORIES.map(c => <option key={c} value={c}>{materialCategoryLabel(c)}</option>)}
            </select>
            <div className="flex flex-wrap gap-1" role="group" aria-label={t('caseSetup.methods')}>
              {METHODS.map(me => {
                const on = m.methods.includes(me)
                return (
                  <button key={me} type="button" disabled={!canEdit} aria-pressed={on} title={methodLabel(me)}
                    onClick={() => set(m.id, { methods: on ? m.methods.filter(x => x !== me) : [...m.methods, me] })}
                    className={`min-h-[36px] px-2 rounded-lg border flex items-center gap-1 text-sm ${on ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-muted hover:text-ink'}`}>
                    <WivoIcon name={METHOD_ICON[me]} size={16} /> <span className="hidden xl:inline">{methodLabel(me)}</span>
                  </button>
                )
              })}
              {m.methods.length === 0 && <span className="self-center text-sm text-ink-faint">{t('caseSetup.anyMethod')}</span>}
            </div>
            <select className={FIELD} value={m.stockItemId ?? ''} disabled={!canEdit || products.length === 0} aria-label={t('caseSetup.stockLink')}
              onChange={e => set(m.id, { stockItemId: e.target.value || null })}>
              <option value="">{t('caseSetup.noStockLink')}</option>
              {products.map(p => (
                <option key={p.product_key} value={p.product_key}>
                  {[p.manufacturer, p.system, p.product, p.size].filter(Boolean).join(' ')}
                </option>
              ))}
              {m.stockItemId && !products.some(p => p.product_key === m.stockItemId) && <option value={m.stockItemId}>{m.stockItemId}</option>}
            </select>
            <RowTools rows={rows} row={m} canEdit={canEdit} onChange={onChange} showingHidden={showing} />
            {hiddenNote(m.archived)}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <NewEntry canEdit={canEdit} label={t('caseLists.newMaterial')}
          onAdd={name => {
            const out = addToList(lists, 'materials', name)
            if (out) save({ materials: out.lists.materials.map(m => (m.id === out.id && m.category === 'other' ? { ...m, category: guessCategory(name) } : m)) })
          }} />
        {toggle}
      </div>
      <CataloguePanel kind="materials" lists={lists} canEdit={canEdit} onChange={next => save({ materials: next.materials })} />
    </SectionCard>
  )
}

// ─── Implant systems and their platforms ─────────────────────────────────────

function ImplantSystemsCard({ canEdit }: { canEdit: boolean }) {
  const [lists, save] = useLists()
  const rows = lists.implantSystems
  const { visible, toggle, showing } = useHiddenToggle(rows)
  const set = (id: string, patch: Partial<ImplantSystem>) => save({ implantSystems: rows.map(s => (s.id === id ? { ...s, ...patch } : s)) })
  return (
    <SectionCard title={t('caseSetup.implantsTitle')} subtitle={t('caseSetup.implantsSub')}>
      <div className="hidden md:grid grid-cols-[1fr_1fr_1.5fr_auto] gap-2 text-sm font-semibold text-ink-muted">
        <span>{t('caseSetup.manufacturer')}</span><span>{t('caseSetup.line')}</span><span>{t('caseSetup.platforms')}</span><span className="w-[152px]" />
      </div>
      <div data-list="implantSystems">
        {visible.length === 0 && <p className="text-base text-ink-muted py-2">{t('caseLists.empty')}</p>}
        {visible.map(s => (
          <div key={s.id} data-entry={s.id} className={`${ROW} grid-cols-1 md:grid-cols-[1fr_1fr_1.5fr_auto] ${s.archived ? 'opacity-60' : ''}`}>
            <DraftTextInput className={FIELD} value={s.manufacturer} disabled={!canEdit} aria-label={t('caseSetup.manufacturer')}
              placeholder={t('caseSetup.manufacturer')} onCommit={v => set(s.id, { manufacturer: v.trim() })} />
            <DraftTextInput className={FIELD} value={s.line} disabled={!canEdit} aria-label={t('caseSetup.line')}
              onCommit={v => { if (v.trim()) set(s.id, { line: v.trim() }) }} />
            <DraftTextInput className={FIELD} value={s.platforms.join(', ')} disabled={!canEdit} aria-label={t('caseSetup.platforms')}
              placeholder={t('caseSetup.platformsHint')}
              onCommit={v => set(s.id, { platforms: v.split(',').map(x => x.trim()).filter(Boolean) })} />
            <RowTools rows={rows} row={s} canEdit={canEdit} onChange={implantSystems => save({ implantSystems })} showingHidden={showing} />
            {hiddenNote(s.archived)}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <NewEntry canEdit={canEdit} label={t('caseLists.newSystem')}
          onAdd={name => { const out = addToList(lists, 'implantSystems', name); if (out) save({ implantSystems: out.lists.implantSystems }) }} />
        {toggle}
      </div>
      <CataloguePanel kind="implantSystems" lists={lists} canEdit={canEdit} onChange={next => save({ implantSystems: next.implantSystems })} />
    </SectionCard>
  )
}

// ─── Ti bases and scan bodies ────────────────────────────────────────────────

function PartsCard({ canEdit }: { canEdit: boolean }) {
  return (
    <SectionCard title={t('caseSetup.partsTitle')} subtitle={t('caseSetup.partsSub')}>
      <div className="grid gap-6 lg:grid-cols-2">
        <PartList kind="tiBases" title={t('caseSetup.tiBases')} icon="ti_base" canEdit={canEdit} />
        <PartList kind="scanBodies" title={t('caseSetup.scanBodies')} icon="scan_body" canEdit={canEdit} />
      </div>
    </SectionCard>
  )
}

function PartList({ kind, title, icon, canEdit }: { kind: 'tiBases' | 'scanBodies'; title: string; icon: 'ti_base' | 'scan_body'; canEdit: boolean }) {
  const [lists, save] = useLists()
  const rows = lists[kind]
  const { visible, toggle, showing } = useHiddenToggle(rows)
  const onChange = (next: NamedPart[]) => save({ [kind]: next })
  const set = (id: string, patch: Partial<NamedPart>) => onChange(rows.map(p => (p.id === id ? { ...p, ...patch } : p)))
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-base font-bold text-ink"><WivoIcon name={icon} size={18} /> {title}</h3>
      <div data-list={kind}>
        {visible.length === 0 && <p className="text-base text-ink-muted py-2">{t('caseLists.empty')}</p>}
        {visible.map(p => (
          <div key={p.id} data-entry={p.id} className={`${ROW} grid-cols-[1fr_1.3fr] sm:grid-cols-[1fr_1.3fr_auto] ${p.archived ? 'opacity-60' : ''}`}>
            <DraftTextInput className={FIELD} value={p.manufacturer} disabled={!canEdit} aria-label={t('caseSetup.manufacturer')}
              placeholder={t('caseSetup.manufacturer')} onCommit={v => set(p.id, { manufacturer: v.trim() })} />
            <DraftTextInput className={FIELD} value={p.name} disabled={!canEdit} aria-label={t('caseSetup.name')}
              placeholder={t('caseSetup.name')} onCommit={v => { if (v.trim()) set(p.id, { name: v.trim() }) }} />
            <div className="col-span-2 sm:col-span-1"><RowTools rows={rows} row={p} canEdit={canEdit} onChange={onChange} showingHidden={showing} /></div>
            {hiddenNote(p.archived)}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <NewEntry canEdit={canEdit} onAdd={name => { const out = addToList(lists, kind, name); if (out) onChange(out.lists[kind]) }} />
        {toggle}
      </div>
      <CataloguePanel kind={kind} lists={lists} canEdit={canEdit} onChange={next => onChange(next[kind])} />
    </div>
  )
}

// ─── Connections, methods, design modes, machines ────────────────────────────

/**
 * A simple list: Wivo's entries (named by the app, marked Wivo; hidden, never
 * removed) and the clinic's own words (edited, removed). Machines are all the
 * clinic's own.
 */
function SimpleListCard({ kind, canEdit, title, subtitle, note, info }: {
  kind: SimpleListKind; canEdit: boolean; title: string; subtitle: string; note?: string; info?: string
}) {
  const [lists, save] = useLists()
  const rows = lists[kind]
  const { visible, toggle, showing } = useHiddenToggle(rows)
  const onChange = (next: ListOption[]) => save({ [kind]: next })
  return (
    <SectionCard title={title} subtitle={subtitle} info={info}>
      {note && <p className="text-sm text-ink-muted -mt-2" data-one-list>{note}</p>}
      <div data-list={kind}>
        {visible.length === 0 && <p className="text-base text-ink-muted py-2">{t('caseLists.empty')}</p>}
        {visible.map(o => {
          const wivo = isBuiltIn(kind, o)
          return (
            <div key={o.id} data-entry={o.id} className={`${ROW} grid-cols-1 sm:grid-cols-[1fr_auto] ${o.archived ? 'opacity-60' : ''}`}>
              {wivo ? (
                <span className="flex items-center gap-2 min-h-[40px] text-base text-ink">
                  {kind === 'methods' && <WivoIcon name={METHOD_ICON[o.id as Method]} size={18} />}
                  {optionLabel(kind, o)}
                  <span className="rounded-md bg-bg-sidebar px-1.5 py-0.5 text-xs font-semibold text-ink-muted">{t('caseLists.wivo')}</span>
                </span>
              ) : (
                <DraftTextInput className={FIELD} value={o.label ?? ''} disabled={!canEdit} aria-label={t('caseSetup.name')}
                  onCommit={v => { if (v.trim()) onChange(rows.map(x => (x.id === o.id ? { ...x, label: v.trim() } : x))) }} />
              )}
              <RowTools rows={rows} row={o} canEdit={canEdit} onChange={onChange} removable={!wivo} showingHidden={showing} />
              {hiddenNote(o.archived)}
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <NewEntry canEdit={canEdit} onAdd={name => { const out = addToList(lists, kind, name); if (out) onChange(out.lists[kind]) }} />
        {toggle}
      </div>
    </SectionCard>
  )
}

/** The clinic's machines: Settings → Case setup and Settings → Machines draw this same card (one list). */
export function MachinesListCard({ canEdit, note }: { canEdit: boolean; note?: string }) {
  return <SimpleListCard kind="machines" canEdit={canEdit} title={t('caseLists.machinesTitle')} subtitle={t('caseLists.machinesSub')} note={note} />
}

// ─── Mapping ─────────────────────────────────────────────────────────────────

function MappingCard({ canEdit }: { canEdit: boolean }) {
  const [lists, save] = useLists()
  const { types } = useWorkTypes()
  const active = types.filter(w => !w.arhiivis)
  const rows = lists.mapping
  const set = (i: number, patch: Partial<MappingRule>) => save({ mapping: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  const add = () => save({ mapping: [...rows, { restoration: 'crown', category: null, method: null, workType: active[0]?.nimi ?? '' }] })

  return (
    <SectionCard title={t('caseSetup.mappingTitle')} subtitle={t('caseSetup.mappingSub')} info={t('caseSetup.mappingInfo')}>
      {rows.length === 0 ? <p className="text-base text-ink-muted">{t('caseSetup.noRules')}</p> : (
        <>
          <div className="hidden md:grid grid-cols-[1.2fr_1fr_1fr_1.3fr_auto] gap-2 text-sm font-semibold text-ink-muted">
            <span>{t('caseSetup.restoration')}</span><span>{t('caseSetup.materialKind')}</span><span>{t('caseSetup.method')}</span>
            <span>{t('caseSetup.workType')}</span><span className="w-9" />
          </div>
          <div>
            {rows.map((r, i) => (
              <div key={i} className={`${ROW} grid-cols-1 md:grid-cols-[1.2fr_1fr_1fr_1.3fr_auto]`}>
                <select className={FIELD} value={r.restoration} disabled={!canEdit} aria-label={t('caseSetup.restoration')}
                  onChange={e => set(i, { restoration: e.target.value as Restoration })}>
                  {RESTORATIONS.map(x => <option key={x} value={x}>{restorationLabel(x)}</option>)}
                </select>
                <select className={FIELD} value={r.category ?? ''} disabled={!canEdit} aria-label={t('caseSetup.materialKind')}
                  onChange={e => set(i, { category: (e.target.value || null) as MaterialCategory | null })}>
                  <option value="">{t('caseSetup.any')}</option>
                  {MATERIAL_CATEGORIES.map(c => <option key={c} value={c}>{materialCategoryLabel(c)}</option>)}
                </select>
                <select className={FIELD} value={r.method ?? ''} disabled={!canEdit} aria-label={t('caseSetup.method')}
                  onChange={e => set(i, { method: (e.target.value || null) as Method | null })}>
                  <option value="">{t('caseSetup.any')}</option>
                  {METHODS.map(m => <option key={m} value={m}>{methodLabel(m)}</option>)}
                </select>
                <select className={FIELD} value={r.workType} disabled={!canEdit} aria-label={t('caseSetup.workType')}
                  onChange={e => set(i, { workType: e.target.value })}>
                  {!active.some(w => w.nimi === r.workType) && <option value={r.workType}>{r.workType || t('caseSetup.chooseWorkType')}</option>}
                  {active.map(w => <option key={w.nimi} value={w.nimi}>{w.nimi}</option>)}
                </select>
                <button type="button" className={ICON_BTN} disabled={!canEdit} title={t('caseSetup.remove')} aria-label={t('caseSetup.remove')}
                  onClick={() => save({ mapping: rows.filter((_, j) => j !== i) })}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <button type="button" disabled={!canEdit || active.length === 0} onClick={add} className={`self-start ${ADD_BTN}`}>
        <Plus size={16} aria-hidden="true" /> {t('caseSetup.addRule')}
      </button>
      {/* What Wivo picks with no row, per restoration: so a clinic sees where a row is needed. */}
      <details className="text-sm text-ink-muted">
        <summary className="cursor-pointer select-none">{t('caseSetup.withoutRows')}</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {RESTORATIONS.map(x => {
            const name = workTypeFor(x, {}, { mapping: [] }, types)
            return (
              <li key={x}>
                <b className="text-ink">{restorationLabel(x)}</b>{' — '}
                {name ? t('caseSetup.autoPick', { name }) : t('caseSetup.noAutoPick')}
              </li>
            )
          })}
        </ul>
      </details>
    </SectionCard>
  )
}

