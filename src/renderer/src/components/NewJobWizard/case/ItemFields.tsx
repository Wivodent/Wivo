/**
 * The fields a case item (or a brush) is set with: material from the clinic's
 * catalog, how it is made, the machine, the shade, the implant per tooth, a
 * bridge's connector and cantilever, and the design mode. Shared by the brush
 * panel (what the next teeth get) and the item editor (what an item has).
 */
import { useId, useState } from 'react'
import {
  MATERIAL_CATEGORIES, METHODS, CONNECTIONS, CONNECTORS, SCREW_ACCESS,
  materialLabel, systemLabel, materialCategoryLabel, methodLabel, connectionLabel, connectorLabel,
  type CaseCatalog, type ImplantSpec, type Method, type Restoration, type Shade, type Connector,
} from '@shared/case'
import { VITA_SHADES } from '@/config/vita'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { WIZARD_INPUT, WIZARD_LABEL, FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'

const SELECT = WIZARD_INPUT
const CHIP = (on: boolean) => `min-h-[40px] px-3 rounded-xl border text-[15px] flex items-center gap-1.5 ${FOCUS_RING} ${
  on ? 'border-2 border-accent bg-accent/10 font-semibold text-ink' : 'border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink'}`

/** Which material kinds fit a restoration (the rest are still offered, after). */
const FITS: Partial<Record<Restoration, readonly string[]>> = {
  night_guard: ['resin', 'pmma', 'other'], splint: ['resin', 'pmma', 'other'], tray: ['resin', 'other'],
  surgical_guide: ['resin', 'other'], wax_up: ['wax', 'resin', 'other'], smile_design: ['resin', 'other'],
  denture_full: ['resin', 'pmma', 'other'], denture_partial: ['resin', 'metal', 'pmma', 'other'],
  temporary: ['pmma', 'composite', 'resin'], bar: ['metal', 'zirconia', 'pmma'],
}

const OTHER = '__other'

/**
 * A list with "Other..." last (2.4.2): a value the list does not have is typed
 * and kept on the item as it was typed, so the job page, its print and Edit job
 * show it. A stored value the list no longer has shows the same way.
 */
export function OtherSelect({ id, value, options, empty, onChange }: {
  id: string
  value: string | null | undefined
  options: readonly { value: string; label: string }[]
  /** The first option: nothing chosen. */
  empty: string
  onChange: (v: string | null) => void
}) {
  const known = !!value && options.some(o => o.value === value)
  const [typing, setTyping] = useState(false)
  const other = typing || (!!value && !known)
  return (
    <>
      <select id={id} className={SELECT} value={other ? OTHER : value ?? ''}
        onChange={e => {
          const v = e.target.value
          if (v === OTHER) { setTyping(true); if (known) onChange(null); return }
          setTyping(false)
          onChange(v || null)
        }}>
        <option value="">{empty}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        <option value={OTHER}>{t('caseEditor.other')}</option>
      </select>
      {other && (
        <input className={`${SELECT} mt-2`} autoFocus={typing && !value} value={value ?? ''}
          aria-label={t('caseEditor.otherValue')} placeholder={t('caseEditor.otherValue')}
          onChange={e => onChange(e.target.value.trim() ? e.target.value : null)} />
      )}
    </>
  )
}

/**
 * The material: the clinic's own list first (Settings -> Materials), then
 * Wivo's catalogue grouped by kind, then "Other..." (2.4.2): a material on
 * neither list is typed and kept on the item as its label.
 */
export function MaterialField({ catalog, restoration, value, label, onChange }: {
  catalog: CaseCatalog
  restoration: Restoration
  value: string | null | undefined
  /** The stored label: an item's material that is on no list (typed, or an old job). */
  label?: string
  /** The material's id (null: none, or typed), its one method, and the label to keep. */
  onChange: (id: string | null, method: Method | null, label?: string) => void
}) {
  const id = useId()
  const [typing, setTyping] = useState(false)
  const fits = FITS[restoration]
  const offered = catalog.materials.filter(m => !m.archived || m.id === value)
  const clinic = offered.filter(m => m.source === 'clinic')
  const groups = MATERIAL_CATEGORIES
    .map(c => ({ c, rows: offered.filter(m => m.source !== 'clinic' && m.category === c) }))
    .filter(g => g.rows.length > 0)
    .sort((a, b) => (fits ? Number(!fits.includes(a.c)) - Number(!fits.includes(b.c)) : 0))
  const inCatalog = !!value && offered.some(m => m.id === value)
  const other = typing || (!inCatalog && !!label?.trim())
  // A catalogue section the clinic saved (Settings -> Case setup) has no source: it is the clinic's own.
  const catalogueWord = (c: Parameters<typeof materialCategoryLabel>[0]) =>
    clinic.length > 0 ? t('caseEditor.fromCatalogue', { kind: materialCategoryLabel(c) }) : materialCategoryLabel(c)
  return (
    <div>
      <label htmlFor={id} className={WIZARD_LABEL}>{t('caseEditor.material')}</label>
      <select id={id} className={SELECT} value={other ? OTHER : inCatalog ? value! : ''}
        onChange={e => {
          const v = e.target.value
          if (v === OTHER) { setTyping(true); if (inCatalog) onChange(null, null, ''); return }
          setTyping(false)
          const m = catalog.materials.find(x => x.id === v) ?? null
          onChange(m?.id ?? null, m && m.methods.length === 1 ? m.methods[0] : null, m ? materialLabel(m) : '')
        }}>
        <option value="">{t('caseEditor.chooseMaterial')}</option>
        {clinic.length > 0 && (
          <optgroup label={t('caseEditor.clinicMaterials')}>
            {clinic.map(m => <option key={m.id} value={m.id}>{materialLabel(m)}</option>)}
          </optgroup>
        )}
        {groups.map(g => (
          <optgroup key={g.c} label={catalogueWord(g.c)}>
            {g.rows.map(m => <option key={m.id} value={m.id}>{materialLabel(m)}</option>)}
          </optgroup>
        ))}
        <option value={OTHER}>{t('caseEditor.other')}</option>
      </select>
      {other && (
        <input className={`${SELECT} mt-2`} autoFocus={typing && !label} value={inCatalog ? '' : label ?? ''}
          aria-label={t('caseEditor.otherMaterial')} placeholder={t('caseEditor.otherMaterial')}
          onChange={e => onChange(null, null, e.target.value)} />
      )}
    </div>
  )
}

export function MethodField({ catalog, materialId, value, other, onChange }: {
  catalog: CaseCatalog
  materialId: string | null | undefined
  value: Method | null | undefined
  /** A method typed under "Other..." (2.4.2). */
  other?: string
  /** The method, or null with the typed one. */
  onChange: (m: Method | null, other?: string) => void
}) {
  const material = catalog.materials.find(m => m.id === materialId)
  const offered = material && material.methods.length > 0 ? material.methods : METHODS
  const [typing, setTyping] = useState(false)
  const isOther = typing || (!value && !!other?.trim())
  return (
    <div>
      <span className={WIZARD_LABEL}>{t('caseEditor.method')}</span>
      <div role="radiogroup" aria-label={t('caseEditor.method')} className="flex flex-wrap gap-2">
        {offered.map(m => (
          <button key={m} type="button" role="radio" aria-checked={value === m} className={CHIP(value === m)}
            onClick={() => { setTyping(false); onChange(value === m ? null : m) }}>
            <WivoIcon name={m} size={18} /> {methodLabel(m)}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={isOther} className={CHIP(isOther)}
          onClick={() => { if (isOther) { setTyping(false); onChange(null) } else { setTyping(true); onChange(null, other) } }}>
          {t('caseEditor.other')}
        </button>
      </div>
      {isOther && (
        <input className={`${SELECT} mt-2`} autoFocus={typing && !other} value={other ?? ''}
          aria-label={t('caseEditor.otherMethod')} placeholder={t('caseEditor.otherMethod')}
          onChange={e => onChange(null, e.target.value)} />
      )}
    </div>
  )
}

/** The machine (mill / printer) from Settings → Machines, or one typed; it does the Milling / Printing step. */
export function MachineField({ machines, value, onChange }: {
  machines: readonly string[]
  value: string | null | undefined
  onChange: (m: string | null) => void
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={WIZARD_LABEL}>{t('caseEditor.machine')}</label>
      <OtherSelect id={id} value={value} empty={t('wizard.notSet')} options={machines.map(m => ({ value: m, label: m }))} onChange={onChange} />
    </div>
  )
}

/** Base shade, and on request the incisal and cervical ones. */
export function ShadeField({ value, onChange }: { value: Shade | undefined; onChange: (s: Shade) => void }) {
  const base = useId(); const inc = useId(); const cer = useId()
  const s = value ?? {}
  const more = !!(s.incisal || s.cervical)
  const set = (k: keyof Shade, v: string) => {
    const next = { ...s, [k]: v.trim() || undefined }
    onChange(Object.fromEntries(Object.entries(next).filter(([, x]) => x)) as Shade)
  }
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={base} className={WIZARD_LABEL + ' mb-0'}>{t('caseEditor.shade')}</label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('caseEditor.shade')}>
        {VITA_SHADES.slice(0, 16).map(v => (
          <button key={v.code} type="button" aria-pressed={s.base === v.code} onClick={() => set('base', s.base === v.code ? '' : v.code)}
            className={`min-h-[36px] min-w-[44px] px-2 rounded-lg border text-sm font-semibold text-slate-800 ${FOCUS_RING} ${s.base === v.code ? 'ring-2 ring-accent border-accent' : 'border-slate-300'}`}
            style={{ background: v.hex }}>
            {v.code}
          </button>
        ))}
      </div>
      {/* As many in a row as fit whole (Add Job's narrow How column: two, then one): no cut placeholder. */}
      <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]">
        <input id={base} className={SELECT} value={s.base ?? ''} onChange={e => set('base', e.target.value)}
          placeholder={t('caseEditor.shadeBase')} aria-label={t('caseEditor.shadeBase')} />
        {(more || s.base) && (
          <>
            <input id={inc} className={SELECT} value={s.incisal ?? ''} onChange={e => set('incisal', e.target.value)}
              placeholder={t('caseEditor.shadeIncisal')} aria-label={t('caseEditor.shadeIncisal')} />
            <input id={cer} className={SELECT} value={s.cervical ?? ''} onChange={e => set('cervical', e.target.value)}
              placeholder={t('caseEditor.shadeCervical')} aria-label={t('caseEditor.shadeCervical')} />
          </>
        )}
      </div>
    </div>
  )
}

/** One implant's system, platform, connection, Ti base and scan body; each list ends with "Other..." (2.4.2). */
export function ImplantField({ catalog, value, onChange, heading }: {
  catalog: CaseCatalog
  value: ImplantSpec | undefined
  onChange: (s: ImplantSpec) => void
  heading?: string
}) {
  const sys = useId(); const plat = useId(); const conn = useId(); const ti = useId(); const sb = useId()
  const v = value ?? {}
  const systems = catalog.implantSystems.filter(s => !s.archived || s.id === v.systemId)
  const system = catalog.implantSystems.find(s => s.id === v.systemId)
  const typedSystem = system ? null : [v.manufacturer, v.line].filter(s => s?.trim()).join(' ') || null
  const parts = (list: CaseCatalog['tiBases'], now: string | undefined) => list
    .filter(p => !p.archived || [p.manufacturer, p.name].filter(Boolean).join(' ') === now)
    .map(p => { const name = [p.manufacturer, p.name].filter(Boolean).join(' '); return { value: name, label: name } })
  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-ink-faint/30 p-3">
      {heading && <legend className="px-1 text-base font-bold text-ink flex items-center gap-1.5"><WivoIcon name="implant_crown" size={18} /> {heading}</legend>}
      {/* Side by side only where both fit whole; in Add Job's narrow How column each takes the full width. */}
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        <div>
          <label htmlFor={sys} className={WIZARD_LABEL}>{t('caseEditor.implantSystem')}</label>
          <OtherSelect id={sys} value={system?.id ?? typedSystem} empty={t('caseEditor.chooseSystem')}
            options={systems.map(s => ({ value: s.id, label: systemLabel(s) }))}
            onChange={val => {
              const s = catalog.implantSystems.find(x => x.id === val)
              onChange(s
                ? { ...v, systemId: s.id, manufacturer: s.manufacturer, line: s.line, platform: s.platforms.includes(v.platform ?? '') ? v.platform : undefined }
                // Typed: the whole name in `manufacturer`, which implantCode and the job page read.
                : { ...v, systemId: null, manufacturer: val ?? undefined, line: undefined })
            }} />
        </div>
        <div>
          <label htmlFor={plat} className={WIZARD_LABEL}>{t('caseEditor.platform')}</label>
          {system && system.platforms.length > 0 ? (
            <OtherSelect id={plat} value={v.platform} empty={t('wizard.notSet')} options={system.platforms.map(p => ({ value: p, label: p }))}
              onChange={p => onChange({ ...v, platform: p ?? undefined })} />
          ) : (
            <input id={plat} className={SELECT} value={v.platform ?? ''} placeholder={t('caseEditor.platformHint')}
              onChange={e => onChange({ ...v, platform: e.target.value || undefined })} />
          )}
        </div>
        {/* Spans every real column: a fixed span of two on a one-column grid would add a second column (and cut both). */}
        <div className="col-span-full">
          <label htmlFor={conn} className={WIZARD_LABEL}>{t('caseEditor.connection')}</label>
          <OtherSelect id={conn} value={v.connection ?? v.connectionOther} empty={t('wizard.notSet')}
            options={CONNECTIONS.map(c => ({ value: c, label: `${connectionLabel(c)}${SCREW_ACCESS.has(c) ? ` · ${t('caseEditor.screwAccess')}` : ''}` }))}
            onChange={c => {
              const known = (CONNECTIONS as readonly string[]).includes(c ?? '')
              const { connectionOther: _o, ...rest } = v
              onChange(known ? { ...rest, connection: c as ImplantSpec['connection'] }
                : { ...rest, connection: null, ...(c ? { connectionOther: c } : {}) })
            }} />
        </div>
        {v.connection === 'ti_base' && (
          <div>
            <label htmlFor={ti} className={WIZARD_LABEL}>{t('caseEditor.tiBase')}</label>
            <OtherSelect id={ti} value={v.tiBase} empty={t('wizard.notSet')} options={parts(catalog.tiBases, v.tiBase)}
              onChange={x => onChange({ ...v, tiBase: x ?? undefined })} />
          </div>
        )}
        <div className={v.connection === 'ti_base' ? '' : 'col-span-full'}>
          <label htmlFor={sb} className={WIZARD_LABEL}>{t('caseEditor.scanBody')}</label>
          <OtherSelect id={sb} value={v.scanBody} empty={t('wizard.notSet')} options={parts(catalog.scanBodies, v.scanBody)}
            onChange={x => onChange({ ...v, scanBody: x ?? undefined })} />
        </div>
      </div>
    </fieldset>
  )
}

export function BridgeFields({ connector, cantilever, showCantilever, onChange }: {
  connector: Connector | undefined
  cantilever: boolean | undefined
  showCantilever: boolean
  onChange: (p: { connector?: Connector; cantilever?: boolean }) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <span className={WIZARD_LABEL}>{t('caseEditor.connector')}</span>
        <div role="radiogroup" aria-label={t('caseEditor.connector')} className="flex flex-wrap gap-2">
          {CONNECTORS.map(c => (
            <button key={c} type="button" role="radio" aria-checked={connector === c} className={CHIP(connector === c)}
              onClick={() => onChange({ connector: connector === c ? undefined : c })}>
              {connectorLabel(c)}
            </button>
          ))}
        </div>
      </div>
      {showCantilever && (
        <label className="flex items-center gap-3 text-base text-ink min-h-[40px]">
          <input type="checkbox" className="w-5 h-5 accent-accent" checked={!!cantilever} onChange={e => onChange({ cantilever: e.target.checked })} />
          {t('caseEditor.cantilever')}
        </label>
      )}
    </div>
  )
}

const DESIGN_MODES = ['individual', 'copy', 'copy_mirror'] as const
const DESIGN_MODE_KEY = { individual: 'caseEditor.designIndividual', copy: 'caseEditor.designCopy', copy_mirror: 'caseEditor.designCopyMirror' } as const

/** The design mode a designer works in (Biogeneric individual / copy / copy & mirror, or free text). Optional. */
export function DesignModeField({ value, onChange }: { value: string | null | undefined; onChange: (v: string | null) => void }) {
  const id = useId()
  const preset = DESIGN_MODES.find(m => m === value)
  return (
    <div>
      <span className={WIZARD_LABEL}>{t('caseEditor.designMode')}</span>
      <div role="radiogroup" aria-label={t('caseEditor.designMode')} className="flex flex-wrap gap-2 mb-2">
        {DESIGN_MODES.map(m => (
          <button key={m} type="button" role="radio" aria-checked={value === m} className={CHIP(value === m)}
            onClick={() => onChange(value === m ? null : m)}>
            {t(DESIGN_MODE_KEY[m])}
          </button>
        ))}
      </div>
      <input id={id} className={SELECT} value={preset ? '' : value ?? ''} placeholder={t('caseEditor.designModeOther')}
        aria-label={t('caseEditor.designModeOther')} onChange={e => onChange(e.target.value || null)} />
    </div>
  )
}

/** A design mode as words (the stored preset key, or the free text). */
export function designModeLabel(v: string | null | undefined): string {
  if (!v) return ''
  const preset = DESIGN_MODES.find(m => m === v)
  return preset ? t(DESIGN_MODE_KEY[preset]) : v
}
