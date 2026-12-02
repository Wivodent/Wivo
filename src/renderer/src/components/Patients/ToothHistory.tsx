/**
 * A tooth's history entries on its card (sql/184): one entry as the
 * timeline shows it, and the form for "+ Note on 21", a history entry from
 * before Wivo, or a correction.
 *
 * An entry is never changed: "Correct" writes a new entry that names it, and
 * the earlier version stays readable ("Earlier versions"); "Entered in error"
 * writes a correction that strikes it. Who wrote it and when is the
 * database's. Nothing here suggests a treatment: it records what was there.
 */
import { useState } from 'react'
import { format, parseISO, isValid } from 'date-fns'
import { NotebookPen } from 'lucide-react'
import {
  TOOTH_STATES, historyDate, shownVersion, type DatePrecision, type HistorySource, type NewToothEntry, type ToothChain,
  type ToothHistoryRow, type ToothState,
} from '../../lib/toothHistory'
import { todayLocal } from '../../lib/patientConsents'
import { confirmDialog } from '../../lib/confirm'
import { describeError } from './errors'
import { t } from '@/lib/i18n'

export const toothStateLabel = (s: ToothState): string => ({
  crown: t('patients.kindCrown'), veneer: t('patients.kindVeneer'), inlay: t('patients.kindInlay'),
  implant: t('patients.kindImplant'), bridge: t('patients.kindBridge'), denture: t('patients.kindDenture'),
  treated: t('patients.kindTreated'), missing: t('patients.kindMissing'), healthy: t('patients.stateHealthy'),
})[s] ?? s

/** "Crown · metal-ceramic", or the start of the note. */
export function entryHeadline(v: Pick<ToothHistoryRow, 'state' | 'material' | 'body'>): string {
  const what = [v.state ? toothStateLabel(v.state) : null, v.material?.trim() || null].filter(Boolean).join(' · ')
  return what || t('patients.toothEntryNote')
}

const stamp = (s: string): string => {
  const d = parseISO(s)
  return isValid(d) ? format(d, 'dd.MM.yyyy HH:mm') : s
}

/** One history entry on the timeline: its newest version, corrected or struck, and its earlier versions. */
export function ToothHistoryItem({ chain, onCorrect, onStrike }: {
  chain: ToothChain
  /** patients.write: write a correction. */
  onCorrect?: (chain: ToothChain) => void
  /** patients.write: mark it entered in error. */
  onStrike?: (chain: ToothChain) => void
}) {
  const v = shownVersion(chain)
  const earlier = chain.versions.slice(0, -1)
  return (
    <div className={`rounded-xl border p-2.5 text-sm ${chain.struck ? 'border-ink-faint/20 opacity-70' : 'border-amber-500/30 bg-amber-500/5'}`} data-tooth-history-entry>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className={`min-w-0 break-words font-semibold ${chain.struck ? 'line-through' : ''}`}>
          <NotebookPen size={12} className="mr-1 inline text-ink-faint" aria-hidden="true" />
          {entryHeadline(v)}
        </span>
        <span className="flex flex-shrink-0 flex-wrap gap-1">
          {v.source === 'imported' && <span className="rounded-full bg-ink-faint/15 px-2 py-0.5 text-[10px] font-semibold text-ink-soft">{t('patients.importedTag')}</span>}
          {chain.struck
            ? <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-800">{t('patients.toothEntryStruck')}</span>
            : chain.corrected && <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-800">{t('patients.toothEntryCorrected')}</span>}
        </span>
      </div>
      {v.body.trim() && v.state && <p className={`mt-1 whitespace-pre-wrap break-words text-ink-soft ${chain.struck ? 'line-through' : ''}`}>{v.body}</p>}
      {v.body.trim() && !v.state && <p className={`mt-1 whitespace-pre-wrap break-words ${chain.struck ? 'line-through' : ''}`}>{v.body}</p>}
      <p className="mt-1 text-xs text-ink-muted">
        {[historyDate(v), chain.current.created_by_name ? t('patients.toothEntryBy', { name: chain.current.created_by_name, date: stamp(chain.current.created_at) }) : stamp(chain.current.created_at)].join(' · ')}
      </p>
      {earlier.length > 0 && (
        <details className="mt-1 text-xs text-ink-muted">
          <summary className="cursor-pointer">{t('patients.toothEntryEarlier', { n: earlier.length })}</summary>
          <ul className="mt-1 space-y-1">
            {[...earlier].reverse().map(e => (
              <li key={e.id} className="border-l-2 border-ink-faint/30 pl-2">
                <span className="font-semibold">{entryHeadline(e)}</span> · {historyDate(e)}
                {e.body.trim() && (e.state || e.material) ? <span className="block whitespace-pre-wrap">{e.body}</span> : null}
                <span className="block">{e.created_by_name ? t('patients.toothEntryBy', { name: e.created_by_name, date: stamp(e.created_at) }) : stamp(e.created_at)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {(onCorrect || onStrike) && !chain.struck && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {onCorrect && <button type="button" onClick={() => onCorrect(chain)} className="rounded-lg border border-ink-faint/30 px-2 py-0.5 text-xs text-ink-soft hover:bg-bg-sidebar">{t('patients.toothEntryCorrect')}</button>}
          {onStrike && <button type="button" onClick={() => onStrike(chain)} className="rounded-lg border border-ink-faint/30 px-2 py-0.5 text-xs text-ink-soft hover:bg-bg-sidebar">{t('patients.toothEntryStrike')}</button>}
        </div>
      )}
    </div>
  )
}

export type EntryDraft = Omit<NewToothEntry, 'patientId' | 'fdi'>

/** The form's starting values: a new note today, or a correction of what the entry says now. */
export function draftFor(chain: ToothChain | null, today = todayLocal()): EntryDraft {
  if (!chain) return { day: today, precision: 'day', source: 'note', state: null, material: null, body: '' }
  const v = shownVersion(chain)
  return {
    day: v.happened_on.slice(0, 10), precision: v.date_precision, source: v.source, state: v.state, material: v.material,
    body: v.body, amends: chain.id,
  }
}

/** A draft says something: a text, or what the tooth had. */
export const draftReady = (d: EntryDraft): boolean => !!d.state || d.body.trim() !== ''

/** "+ Note on 21", from before Wivo, or a correction. Saved as a new entry; the card closes it. */
export function ToothEntryForm({ tooth, correcting, onSave, onCancel }: {
  tooth: number
  /** The entry being corrected; null: a new one. */
  correcting: ToothChain | null
  onSave: (d: EntryDraft) => Promise<void>
  onCancel: () => void
}) {
  const [d, setD] = useState<EntryDraft>(() => draftFor(correcting))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (p: Partial<EntryDraft>) => setD(x => ({ ...x, ...p }))
  const save = async () => {
    if (!draftReady(d)) { setError(t('patients.toothEntryNeedsText')); return }
    setSaving(true)
    setError(null)
    try { await onSave(d) } catch (e) { setError(describeError(e)) } finally { setSaving(false) }
  }
  return (
    <form className="space-y-2 rounded-xl border border-accent/40 p-2.5" data-tooth-entry-form
      onSubmit={e => { e.preventDefault(); void save() }}>
      <p className="text-xs font-semibold">
        {correcting ? t('patients.toothEntryCorrecting', { n: tooth }) : t('patients.toothEntryNew', { n: tooth })}
      </p>
      <div role="group" aria-label={t('patients.toothEntrySource')} className="flex flex-wrap gap-1.5">
        {(['note', 'imported'] as HistorySource[]).map(s => (
          <button key={s} type="button" aria-pressed={d.source === s}
            onClick={() => set({ source: s, precision: s === 'note' ? 'day' : d.precision })}
            className={`min-h-[28px] rounded-lg border px-2 text-xs font-semibold ${d.source === s ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft'}`}>
            {s === 'note' ? t('patients.toothEntryNote') : t('patients.toothEntryImported')}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5 text-[11px] text-ink-muted">
          <span>{t('patients.toothEntryDate')}</span>
          {d.precision === 'year'
            ? <input type="number" min={1900} max={Number(todayLocal().slice(0, 4))} value={d.day.slice(0, 4)}
                onChange={e => set({ day: `${e.target.value.padStart(4, '0')}-01-01` })} className="input w-full py-1 text-xs" />
            : <input type="date" value={d.day} max={todayLocal()} onChange={e => set({ day: e.target.value })} className="input w-full py-1 text-xs" />}
        </label>
        <label className="space-y-0.5 text-[11px] text-ink-muted">
          <span>{t('patients.toothEntryPrecision')}</span>
          <select value={d.precision} onChange={e => set({ precision: e.target.value as DatePrecision })} className="input w-full py-1 text-xs">
            <option value="day">{t('patients.precisionDay')}</option>
            <option value="month">{t('patients.precisionMonth')}</option>
            <option value="year">{t('patients.precisionYear')}</option>
          </select>
        </label>
        <label className="space-y-0.5 text-[11px] text-ink-muted">
          <span>{t('patients.toothEntryState')}</span>
          <select value={d.state ?? ''} onChange={e => set({ state: (e.target.value || null) as ToothState | null })} className="input w-full py-1 text-xs">
            <option value="">{t('patients.toothEntryStateNone')}</option>
            {TOOTH_STATES.map(s => <option key={s} value={s}>{toothStateLabel(s)}</option>)}
          </select>
        </label>
        <label className="space-y-0.5 text-[11px] text-ink-muted">
          <span>{t('patients.toothEntryMaterial')}</span>
          <input value={d.material ?? ''} maxLength={200} onChange={e => set({ material: e.target.value })} className="input w-full py-1 text-xs" />
        </label>
      </div>
      <label className="block space-y-0.5 text-[11px] text-ink-muted">
        <span>{t('patients.toothEntryText')}</span>
        <textarea value={d.body} maxLength={4000} rows={3} onChange={e => set({ body: e.target.value })} className="input w-full text-xs" />
      </label>
      <p className="text-[11px] text-ink-muted">{t('patients.toothEntryHint')}</p>
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="btn-primary text-xs disabled:opacity-50">{t('patients.save')}</button>
        <button type="button" onClick={onCancel} className="btn-ghost text-xs border border-ink-faint/30">{t('patients.cancel')}</button>
      </div>
    </form>
  )
}

/** "Entered in error": asked first, then a correction that strikes the entry. */
export async function confirmStrike(): Promise<boolean> {
  return confirmDialog({ message: t('patients.toothEntryStrikeConfirm'), confirmLabel: t('patients.toothEntryStrike'), danger: true })
}
