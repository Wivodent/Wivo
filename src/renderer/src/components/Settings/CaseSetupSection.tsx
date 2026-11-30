/**
 * Settings → Case setup (docs/ADD-JOB-PLAN.md §2): the clinic's materials,
 * implant systems, Ti bases and scan bodies, and the mapping "what is made +
 * from what → work type". Stored in clinic_settings.pricing.caseCatalog; until
 * a section is saved, Wivo's list is shown (shared/case/catalog DEFAULT_CATALOG).
 *
 * Archiving, not deleting, is the normal way out: a job that names a material
 * keeps its label either way (the item keeps `materjal`), but an archived
 * entry can come back.
 */
import { useState } from 'react'
import { Plus, Trash2, Archive, ArchiveRestore, RotateCcw } from 'lucide-react'
import { SectionCard } from '../ui/SectionCard'
import { DraftTextInput } from '../ui/DraftInput'
import { useSettings, useCaseCatalog, useWorkTypes, useToothChart } from '../../stores/useSettings'
import { useStockProducts } from '../../hooks/useStock'
import { usePermissions } from '../../hooks/usePermissions'
import { WivoIcon } from '../icons/WivoIcon'
import {
  DEFAULT_CATALOG, MATERIAL_CATEGORIES, METHODS, RESTORATIONS, newCatalogId, workTypeFor,
  materialCategoryLabel, methodLabel, restorationLabel,
  type CaseCatalog, type MaterialEntry, type ImplantSystem, type NamedPart, type MappingRule,
  type MaterialCategory, type Method, type Restoration,
} from '@shared/case'
import { t } from '@/lib/i18n'
import { useWorkflowTemplates } from '@/hooks/useWorkflowTemplates'

const FIELD = 'w-full min-h-[40px] rounded-lg border border-ink-faint/30 bg-bg-card px-3 text-base text-ink focus:border-accent outline-none disabled:opacity-60'
const ROW = 'grid gap-2 items-center py-2 border-t border-ink-faint/15 first:border-t-0'
const ICON_BTN = 'w-9 h-9 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-bg-sidebar disabled:opacity-40'

const METHOD_ICON: Record<Method, 'milled' | 'printed' | 'pressed' | 'layered' | 'cast'> = {
  milled: 'milled', printed: 'printed', pressed: 'pressed', layered: 'layered', cast: 'cast',
}

export function CaseSetupSection({ canEdit }: { canEdit: boolean }) {
  const catalog = useCaseCatalog()
  const { setCaseCatalog } = useSettings()
  const save = (patch: Partial<CaseCatalog>) => setCaseCatalog({ ...catalog, ...patch })

  return (
    <div className="space-y-5">
      {!canEdit && <p className="text-sm text-ink-muted">{t('caseSetup.ownerOnly')}</p>}
      <ToothChartCard canEdit={canEdit} />
      <MaterialsCard catalog={catalog} save={save} canEdit={canEdit} />
      <ImplantSystemsCard catalog={catalog} save={save} canEdit={canEdit} />
      <PartsCard catalog={catalog} save={save} canEdit={canEdit} />
      <MappingCard catalog={catalog} save={save} canEdit={canEdit} />
      <WorkflowsCard canEdit={canEdit} />
    </div>
  )
}

type CardProps = { catalog: CaseCatalog; save: (patch: Partial<CaseCatalog>) => void; canEdit: boolean }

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
 * Settings → Case setup → Steps per work type (docs/WORK-STEPS-PLAN.md §13.3):
 * the workflow each work type's items follow in a new job's case flow.
 * "The job's workflow" (no choice) is the template the job is made from.
 */
function WorkflowsCard({ canEdit }: { canEdit: boolean }) {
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

/** "Back to Wivo's list" for one section, after a confirm. */
function ResetButton({ onReset, disabled }: { onReset: () => void; disabled: boolean }) {
  return (
    <button type="button" disabled={disabled}
      onClick={() => { if (window.confirm(t('caseSetup.resetConfirm'))) onReset() }}
      className="self-start flex items-center gap-1.5 text-sm text-ink-muted hover:text-red-600 disabled:opacity-40">
      <RotateCcw size={13} aria-hidden="true" /> {t('caseSetup.resetDefaults')}
    </button>
  )
}

/** Shows the archived rows on request: they are kept, but out of the way. */
function useArchivedToggle<T extends { archived?: boolean }>(rows: T[]) {
  const [show, setShow] = useState(false)
  const archived = rows.filter(r => r.archived).length
  const visible = show ? rows : rows.filter(r => !r.archived)
  const toggle = archived > 0 ? (
    <button type="button" onClick={() => setShow(s => !s)} className="text-sm text-accent hover:underline">
      {show ? t('caseSetup.hideArchived') : t('caseSetup.showArchived', { n: archived })}
    </button>
  ) : null
  return { visible, toggle }
}

function ArchiveButton({ archived, onToggle, disabled }: { archived?: boolean; onToggle: () => void; disabled: boolean }) {
  return (
    <button type="button" className={ICON_BTN} disabled={disabled} onClick={onToggle}
      title={archived ? t('caseSetup.restore') : t('caseSetup.archive')} aria-label={archived ? t('caseSetup.restore') : t('caseSetup.archive')}>
      {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
    </button>
  )
}

// ─── Materials ───────────────────────────────────────────────────────────────

function MaterialsCard({ catalog, save, canEdit }: CardProps) {
  const { can } = usePermissions()
  const { data: products = [] } = useStockProducts(can('stock.read'))
  const rows = catalog.materials
  const { visible, toggle } = useArchivedToggle(rows)
  const set = (id: string, patch: Partial<MaterialEntry>) => save({ materials: rows.map(m => (m.id === id ? { ...m, ...patch } : m)) })
  const add = () => {
    const id = newCatalogId('material', rows.map(m => m.id))
    save({ materials: [...rows, { id, manufacturer: '', product: t('caseSetup.product'), category: 'other', methods: [] }] })
  }

  return (
    <SectionCard title={t('caseSetup.materialsTitle')} subtitle={t('caseSetup.materialsSub')} info={t('caseSetup.materialsInfo')}>
      <div className="hidden lg:grid grid-cols-[1fr_1.3fr_1fr_1.6fr_1fr_auto] gap-2 text-sm font-semibold text-ink-muted">
        <span>{t('caseSetup.manufacturer')}</span><span>{t('caseSetup.product')}</span><span>{t('caseSetup.kind')}</span>
        <span>{t('caseSetup.methods')}</span><span>{t('caseSetup.stockLink')}</span><span className="w-[76px]" />
      </div>
      <div>
        {visible.map(m => (
          <div key={m.id} className={`${ROW} grid-cols-1 lg:grid-cols-[1fr_1.3fr_1fr_1.6fr_1fr_auto] ${m.archived ? 'opacity-60' : ''}`}>
            <DraftTextInput className={FIELD} value={m.manufacturer} disabled={!canEdit} aria-label={t('caseSetup.manufacturer')}
              onCommit={v => set(m.id, { manufacturer: v.trim() })} />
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
            <div className="flex gap-1 justify-end">
              <ArchiveButton archived={m.archived} disabled={!canEdit} onToggle={() => set(m.id, { archived: !m.archived || undefined })} />
              <button type="button" className={ICON_BTN} disabled={!canEdit} title={t('caseSetup.remove')} aria-label={t('caseSetup.remove')}
                onClick={() => save({ materials: rows.filter(x => x.id !== m.id) })}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={!canEdit} onClick={add}
          className="flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-accent text-accent text-base font-semibold hover:bg-accent/10 disabled:opacity-40">
          <Plus size={16} aria-hidden="true" /> {t('caseSetup.addMaterial')}
        </button>
        {toggle}
        <ResetButton disabled={!canEdit} onReset={() => save({ materials: DEFAULT_CATALOG.materials })} />
      </div>
    </SectionCard>
  )
}

// ─── Implant systems ─────────────────────────────────────────────────────────

function ImplantSystemsCard({ catalog, save, canEdit }: CardProps) {
  const rows = catalog.implantSystems
  const { visible, toggle } = useArchivedToggle(rows)
  const set = (id: string, patch: Partial<ImplantSystem>) => save({ implantSystems: rows.map(s => (s.id === id ? { ...s, ...patch } : s)) })
  const add = () => {
    const id = newCatalogId('system', rows.map(s => s.id))
    save({ implantSystems: [...rows, { id, manufacturer: '', line: t('caseSetup.line'), platforms: [] }] })
  }
  return (
    <SectionCard title={t('caseSetup.implantsTitle')} subtitle={t('caseSetup.implantsSub')}>
      <div className="hidden md:grid grid-cols-[1fr_1fr_1.5fr_auto] gap-2 text-sm font-semibold text-ink-muted">
        <span>{t('caseSetup.manufacturer')}</span><span>{t('caseSetup.line')}</span><span>{t('caseSetup.platforms')}</span><span className="w-[76px]" />
      </div>
      <div>
        {visible.map(s => (
          <div key={s.id} className={`${ROW} grid-cols-1 md:grid-cols-[1fr_1fr_1.5fr_auto] ${s.archived ? 'opacity-60' : ''}`}>
            <DraftTextInput className={FIELD} value={s.manufacturer} disabled={!canEdit} aria-label={t('caseSetup.manufacturer')}
              onCommit={v => set(s.id, { manufacturer: v.trim() })} />
            <DraftTextInput className={FIELD} value={s.line} disabled={!canEdit} aria-label={t('caseSetup.line')}
              onCommit={v => { if (v.trim()) set(s.id, { line: v.trim() }) }} />
            <DraftTextInput className={FIELD} value={s.platforms.join(', ')} disabled={!canEdit} aria-label={t('caseSetup.platforms')}
              placeholder={t('caseSetup.platformsHint')}
              onCommit={v => set(s.id, { platforms: v.split(',').map(x => x.trim()).filter(Boolean) })} />
            <div className="flex gap-1 justify-end">
              <ArchiveButton archived={s.archived} disabled={!canEdit} onToggle={() => set(s.id, { archived: !s.archived || undefined })} />
              <button type="button" className={ICON_BTN} disabled={!canEdit} title={t('caseSetup.remove')} aria-label={t('caseSetup.remove')}
                onClick={() => save({ implantSystems: rows.filter(x => x.id !== s.id) })}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={!canEdit} onClick={add}
          className="flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-accent text-accent text-base font-semibold hover:bg-accent/10 disabled:opacity-40">
          <Plus size={16} aria-hidden="true" /> {t('caseSetup.addSystem')}
        </button>
        {toggle}
        <ResetButton disabled={!canEdit} onReset={() => save({ implantSystems: DEFAULT_CATALOG.implantSystems })} />
      </div>
    </SectionCard>
  )
}

// ─── Ti bases and scan bodies ────────────────────────────────────────────────

function PartsCard({ catalog, save, canEdit }: CardProps) {
  return (
    <SectionCard title={t('caseSetup.partsTitle')} subtitle={t('caseSetup.partsSub')}>
      <div className="grid gap-6 lg:grid-cols-2">
        <PartList title={t('caseSetup.tiBases')} icon="ti_base" rows={catalog.tiBases} canEdit={canEdit}
          onChange={tiBases => save({ tiBases })} defaults={DEFAULT_CATALOG.tiBases} />
        <PartList title={t('caseSetup.scanBodies')} icon="scan_body" rows={catalog.scanBodies} canEdit={canEdit}
          onChange={scanBodies => save({ scanBodies })} defaults={DEFAULT_CATALOG.scanBodies} />
      </div>
    </SectionCard>
  )
}

function PartList({ title, icon, rows, canEdit, onChange, defaults }: {
  title: string; icon: 'ti_base' | 'scan_body'; rows: NamedPart[]; canEdit: boolean
  onChange: (rows: NamedPart[]) => void; defaults: NamedPart[]
}) {
  const { visible, toggle } = useArchivedToggle(rows)
  const set = (id: string, patch: Partial<NamedPart>) => onChange(rows.map(p => (p.id === id ? { ...p, ...patch } : p)))
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-base font-bold text-ink"><WivoIcon name={icon} size={18} /> {title}</h3>
      <div>
        {visible.map(p => (
          <div key={p.id} className={`${ROW} grid-cols-[1fr_1.3fr_auto] ${p.archived ? 'opacity-60' : ''}`}>
            <DraftTextInput className={FIELD} value={p.manufacturer} disabled={!canEdit} aria-label={t('caseSetup.manufacturer')}
              placeholder={t('caseSetup.manufacturer')} onCommit={v => set(p.id, { manufacturer: v.trim() })} />
            <DraftTextInput className={FIELD} value={p.name} disabled={!canEdit} aria-label={t('caseSetup.name')}
              placeholder={t('caseSetup.name')} onCommit={v => { if (v.trim()) set(p.id, { name: v.trim() }) }} />
            <div className="flex gap-1 justify-end">
              <ArchiveButton archived={p.archived} disabled={!canEdit} onToggle={() => set(p.id, { archived: !p.archived || undefined })} />
              <button type="button" className={ICON_BTN} disabled={!canEdit} title={t('caseSetup.remove')} aria-label={t('caseSetup.remove')}
                onClick={() => onChange(rows.filter(x => x.id !== p.id))}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={!canEdit}
          onClick={() => onChange([...rows, { id: newCatalogId(icon, rows.map(r => r.id)), manufacturer: '', name: t('caseSetup.name') }])}
          className="flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-accent text-accent text-base font-semibold hover:bg-accent/10 disabled:opacity-40">
          <Plus size={16} aria-hidden="true" /> {t('caseSetup.addPart')}
        </button>
        {toggle}
        <ResetButton disabled={!canEdit} onReset={() => onChange(defaults)} />
      </div>
    </div>
  )
}

// ─── Mapping ─────────────────────────────────────────────────────────────────

function MappingCard({ catalog, save, canEdit }: CardProps) {
  const { types } = useWorkTypes()
  const active = types.filter(w => !w.arhiivis)
  const rows = catalog.mapping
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
      <button type="button" disabled={!canEdit || active.length === 0} onClick={add}
        className="self-start flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-accent text-accent text-base font-semibold hover:bg-accent/10 disabled:opacity-40">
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
