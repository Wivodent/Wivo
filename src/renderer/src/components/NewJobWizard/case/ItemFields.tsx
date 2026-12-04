/**
 * The fields a case item (or a brush) is set with: material, how it is made,
 * the machine, the shade, the implant per tooth, a bridge's connector and
 * cantilever, and the design mode. Shared by the brush panel (what the next
 * teeth get) and the item editor (what an item has).
 *
 * Every list is the clinic's own (Settings -> Case setup, 2.4.3), in its order;
 * a hidden entry is not offered, but an item that has it shows it as chosen.
 * Each list ends with "Other...": a value typed there stays on the item as
 * typed, and the people who may change the lists are offered "Add to your
 * list?" under it (caseListOffer).
 */
import { useId, useState } from 'react'
import {
  CONNECTIONS, CONNECTORS, SCREW_ACCESS, DESIGN_MODES,
  materialLabel, systemLabel, connectionLabel, connectorLabel, isBuiltIn, optionLabel, optionValue, partLabel,
  type CaseCatalog, type ImplantSpec, type ListKind, type ListOption, type Method, type Restoration, type Shade, type Connector,
} from '@shared/case'
import { VITA_GROUPS, VITA_SHADES, shadeGroupLabel } from '@/config/vita'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { WIZARD_INPUT, WIZARD_LABEL, FOCUS_RING } from '../wizardTheme'
import { AddToListOffer } from './caseListOffer'
import { t } from '@/lib/i18n'

const SELECT = WIZARD_INPUT
const CHIP = (on: boolean) => `min-h-[40px] px-3 rounded-xl border text-[15px] flex items-center gap-1.5 ${FOCUS_RING} ${
  on ? 'border-2 border-accent bg-accent/10 font-semibold text-ink' : 'border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink'}`

const OTHER = '__other'

/** "Add to your list?" for a typed value: which list, and what to do once it is added. */
export interface ListOfferSpec {
  kind: ListKind
  lists: CaseCatalog
  systemId?: string | null
  onAdded?: (id: string, lists: CaseCatalog) => void
}

/** A simple list's entries the editor offers: the shown ones, and `chosen` when it is a hidden one. */
function offeredOptions(list: readonly ListOption[], kind: 'connections' | 'methods' | 'designModes' | 'machines', chosen: string | null | undefined): ListOption[] {
  return list.filter(o => !o.archived || (!!chosen && optionValue(kind, o) === chosen))
}

/**
 * A list with "Other..." last (2.4.2): a value the list does not have is typed
 * and kept on the item as it was typed, so the job page, its print and Edit job
 * show it. A stored value the list no longer has shows the same way.
 */
export function OtherSelect({ id, value, options, empty, onChange, offer }: {
  id: string
  value: string | null | undefined
  options: readonly { value: string; label: string }[]
  /** The first option: nothing chosen. */
  empty: string
  onChange: (v: string | null) => void
  /** "Add to your list?" under a typed value (2.4.3). */
  offer?: ListOfferSpec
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
      {other && offer && (
        <AddToListOffer kind={offer.kind} lists={offer.lists} systemId={offer.systemId} value={value}
          onAdded={(newId, lists) => { setTyping(false); offer.onAdded?.(newId, lists) }} />
      )}
    </>
  )
}

/**
 * The material: the clinic's one materials list (Settings -> Case setup and
 * Settings -> Materials, 2.4.3), in its order, then "Other...": a material on
 * no list is typed and kept on the item as its label.
 */
export function MaterialField({ catalog, restoration: _restoration, value, label, onChange }: {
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
  const offered = catalog.materials.filter(m => !m.archived || m.id === value)
  const inCatalog = !!value && offered.some(m => m.id === value)
  const other = typing || (!inCatalog && !!label?.trim())
  const typed = inCatalog ? '' : label ?? ''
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
        {offered.map(m => <option key={m.id} value={m.id}>{materialLabel(m)}</option>)}
        <option value={OTHER}>{t('caseEditor.other')}</option>
      </select>
      {other && (
        <input className={`${SELECT} mt-2`} autoFocus={typing && !label} value={typed}
          aria-label={t('caseEditor.otherMaterial')} placeholder={t('caseEditor.otherMaterial')}
          onChange={e => onChange(null, null, e.target.value)} />
      )}
      {other && (
        <AddToListOffer kind="materials" lists={catalog} value={typed}
          onAdded={(newId, lists) => {
            setTyping(false)
            const m = lists.materials.find(x => x.id === newId)
            onChange(newId, m && m.methods.length === 1 ? m.methods[0] : null, m ? materialLabel(m) : typed.trim())
          }} />
      )}
    </div>
  )
}

/**
 * How it is made: the clinic's methods (Wivo's, in the clinic's order, and its
 * own words), narrowed to what the material can be made by; "Other..." types one.
 */
export function MethodField({ catalog, materialId, value, other, onChange }: {
  catalog: CaseCatalog
  materialId: string | null | undefined
  value: Method | null | undefined
  /** A method typed under "Other..." (2.4.2), or one of the clinic's own. */
  other?: string
  /** The method, or null with the typed one. */
  onChange: (m: Method | null, other?: string) => void
}) {
  const material = catalog.materials.find(m => m.id === materialId)
  const chosen = value ?? other ?? null
  const list = offeredOptions(catalog.methods, 'methods', chosen)
  const narrowed = !!material && material.methods.length > 0
  let builtIn = list.filter(o => isBuiltIn('methods', o)).map(o => o.id as Method)
  if (narrowed) {
    const fit = builtIn.filter(m => material!.methods.includes(m))
    builtIn = fit.length > 0 ? fit : [...material!.methods]
  }
  if (value && !builtIn.includes(value)) builtIn.push(value)
  const own = narrowed ? list.filter(o => !isBuiltIn('methods', o) && o.label === other) : list.filter(o => !isBuiltIn('methods', o))
  const [typing, setTyping] = useState(false)
  const onOwn = !value && !!other && own.some(o => o.label === other)
  const isOther = typing || (!value && !!other?.trim() && !onOwn)
  return (
    <div>
      <span className={WIZARD_LABEL}>{t('caseEditor.method')}</span>
      <div role="radiogroup" aria-label={t('caseEditor.method')} className="flex flex-wrap gap-2">
        {builtIn.map(m => (
          <button key={m} type="button" role="radio" aria-checked={value === m} className={CHIP(value === m)}
            onClick={() => { setTyping(false); onChange(value === m ? null : m) }}>
            <WivoIcon name={m} size={18} /> {optionLabel('methods', { id: m })}
          </button>
        ))}
        {own.map(o => {
          const on = !value && !typing && other === o.label
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on} className={CHIP(on)}
              onClick={() => { setTyping(false); onChange(null, on ? undefined : o.label) }}>
              {o.label}
            </button>
          )
        })}
        <button type="button" role="radio" aria-checked={isOther} className={CHIP(isOther)}
          onClick={() => { if (isOther) { setTyping(false); onChange(null) } else { setTyping(true); onChange(null, onOwn ? undefined : other) } }}>
          {t('caseEditor.other')}
        </button>
      </div>
      {isOther && (
        <input className={`${SELECT} mt-2`} autoFocus={typing && !other} value={other ?? ''}
          aria-label={t('caseEditor.otherMethod')} placeholder={t('caseEditor.otherMethod')}
          onChange={e => onChange(null, e.target.value)} />
      )}
      {isOther && <AddToListOffer kind="methods" lists={catalog} value={other} onAdded={() => setTyping(false)} />}
    </div>
  )
}

/**
 * The machine (mill / printer): the clinic's machines (Settings -> Machines and
 * Case setup, one list), or one typed; it does the Milling / Printing step.
 * `machines` are the shown ones; a hidden one an item has shows as chosen.
 */
export function MachineField({ machines, catalog, value, onChange }: {
  machines: readonly string[]
  /** The clinic's lists: the hidden machines, and where "Add to your list?" adds. */
  catalog?: CaseCatalog
  value: string | null | undefined
  onChange: (m: string | null) => void
}) {
  const id = useId()
  const hiddenChosen = !!value && !machines.includes(value) && !!catalog?.machines.some(o => o.archived && optionValue('machines', o) === value)
  const names = hiddenChosen ? [...machines, value!] : machines
  return (
    <div>
      <label htmlFor={id} className={WIZARD_LABEL}>{t('caseEditor.machine')}</label>
      <OtherSelect id={id} value={value} empty={t('wizard.notSet')} options={names.map(m => ({ value: m, label: m }))} onChange={onChange}
        offer={catalog ? { kind: 'machines', lists: catalog } : undefined} />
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
      {/* One row per family, bleached 0M first and apart from B: a lab order never mixes them up. */}
      <div className="flex flex-col gap-1.5" role="group" aria-label={t('caseEditor.shade')}>
        {VITA_GROUPS.map(g => (
          <div key={g} className="flex flex-wrap gap-1.5" role="group" aria-label={shadeGroupLabel(g)} data-shade-family={g}>
            {VITA_SHADES.filter(v => v.group === g).map(v => (
              <button key={v.code} type="button" aria-pressed={s.base === v.code} onClick={() => set('base', s.base === v.code ? '' : v.code)}
                className={`min-h-[36px] min-w-[44px] px-2 rounded-lg border text-sm font-semibold text-slate-800 ${FOCUS_RING} ${s.base === v.code ? 'ring-2 ring-accent border-accent' : 'border-slate-300'}`}
                style={{ background: v.hex }}>
                {v.code}
              </button>
            ))}
          </div>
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

/** One implant's system, platform, connection, Ti base and scan body; each list ends with "Other..." (2.4.2), the clinic's own (2.4.3). */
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
    .filter(p => !p.archived || partLabel(p) === now)
    .map(p => { const name = partLabel(p); return { value: name, label: name } })
  // The clinic's connections in its order: Wivo's by key, its own by their words (stored as connectionOther).
  const connValue = v.connection ?? v.connectionOther
  const connections = offeredOptions(catalog.connections, 'connections', connValue).map(o => {
    const val = optionValue('connections', o)
    const screw = isBuiltIn('connections', o) && SCREW_ACCESS.has(o.id as NonNullable<ImplantSpec['connection']>)
    return { value: val, label: `${optionLabel('connections', o)}${screw ? ` · ${t('caseEditor.screwAccess')}` : ''}` }
  })
  // A stored key the list no longer has (an older list) still reads as words, not as its key.
  if (v.connection && !connections.some(c => c.value === v.connection)) {
    connections.push({ value: v.connection, label: connectionLabel(v.connection) })
  }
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
            }}
            offer={{
              kind: 'implantSystems', lists: catalog,
              onAdded: (id, lists) => {
                const s = lists.implantSystems.find(x => x.id === id)
                if (s) onChange({ ...v, systemId: s.id, manufacturer: s.manufacturer, line: s.line })
              },
            }} />
        </div>
        <div>
          <label htmlFor={plat} className={WIZARD_LABEL}>{t('caseEditor.platform')}</label>
          {system && system.platforms.length > 0 ? (
            <OtherSelect id={plat} value={v.platform} empty={t('wizard.notSet')} options={system.platforms.map(p => ({ value: p, label: p }))}
              onChange={p => onChange({ ...v, platform: p ?? undefined })}
              offer={{ kind: 'platforms', lists: catalog, systemId: system.id }} />
          ) : (
            <>
              <input id={plat} className={SELECT} value={v.platform ?? ''} placeholder={t('caseEditor.platformHint')}
                onChange={e => onChange({ ...v, platform: e.target.value || undefined })} />
              {system && <AddToListOffer kind="platforms" lists={catalog} systemId={system.id} value={v.platform} />}
            </>
          )}
        </div>
        {/* Spans every real column: a fixed span of two on a one-column grid would add a second column (and cut both). */}
        <div className="col-span-full">
          <label htmlFor={conn} className={WIZARD_LABEL}>{t('caseEditor.connection')}</label>
          <OtherSelect id={conn} value={connValue} empty={t('wizard.notSet')} options={connections}
            onChange={c => {
              const known = (CONNECTIONS as readonly string[]).includes(c ?? '')
              const { connectionOther: _o, ...rest } = v
              onChange(known ? { ...rest, connection: c as ImplantSpec['connection'] }
                : { ...rest, connection: null, ...(c ? { connectionOther: c } : {}) })
            }}
            offer={{ kind: 'connections', lists: catalog }} />
        </div>
        {v.connection === 'ti_base' && (
          <div>
            <label htmlFor={ti} className={WIZARD_LABEL}>{t('caseEditor.tiBase')}</label>
            <OtherSelect id={ti} value={v.tiBase} empty={t('wizard.notSet')} options={parts(catalog.tiBases, v.tiBase)}
              onChange={x => onChange({ ...v, tiBase: x ?? undefined })}
              offer={{ kind: 'tiBases', lists: catalog }} />
          </div>
        )}
        <div className={v.connection === 'ti_base' ? '' : 'col-span-full'}>
          <label htmlFor={sb} className={WIZARD_LABEL}>{t('caseEditor.scanBody')}</label>
          <OtherSelect id={sb} value={v.scanBody} empty={t('wizard.notSet')} options={parts(catalog.scanBodies, v.scanBody)}
            onChange={x => onChange({ ...v, scanBody: x ?? undefined })}
            offer={{ kind: 'scanBodies', lists: catalog }} />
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

const DESIGN_MODE_KEY = { individual: 'caseEditor.designIndividual', copy: 'caseEditor.designCopy', copy_mirror: 'caseEditor.designCopyMirror' } as const

/**
 * The design mode a designer works in: the clinic's list (Biogeneric individual
 * / copy / copy & mirror and its own words, 2.4.3), or free text. Optional.
 * Without the clinic's lists (`catalog`): Wivo's three.
 */
export function DesignModeField({ value, onChange, catalog }: {
  value: string | null | undefined
  onChange: (v: string | null) => void
  catalog?: CaseCatalog
}) {
  const id = useId()
  const list = catalog ? offeredOptions(catalog.designModes, 'designModes', value) : DESIGN_MODES.map(m => ({ id: m }) as ListOption)
  const chips = list.map(o => ({ value: optionValue('designModes', o), label: optionLabel('designModes', o) }))
  const onChip = chips.some(c => c.value === value)
  return (
    <div>
      <span className={WIZARD_LABEL}>{t('caseEditor.designMode')}</span>
      <div role="radiogroup" aria-label={t('caseEditor.designMode')} className="flex flex-wrap gap-2 mb-2">
        {chips.map(c => (
          <button key={c.value} type="button" role="radio" aria-checked={value === c.value} className={CHIP(value === c.value)}
            onClick={() => onChange(value === c.value ? null : c.value)}>
            {c.label}
          </button>
        ))}
      </div>
      <input id={id} className={SELECT} value={onChip ? '' : value ?? ''} placeholder={t('caseEditor.designModeOther')}
        aria-label={t('caseEditor.designModeOther')} onChange={e => onChange(e.target.value || null)} />
      {catalog && !onChip && <AddToListOffer kind="designModes" lists={catalog} value={value} />}
    </div>
  )
}

/** A design mode as words (the stored preset key, or the free text). */
export function designModeLabel(v: string | null | undefined): string {
  if (!v) return ''
  const preset = DESIGN_MODES.find(m => m === v)
  return preset ? t(DESIGN_MODE_KEY[preset]) : v
}
