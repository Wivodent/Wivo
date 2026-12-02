import { useState } from 'react'
import { ChevronDown, ChevronRight, Loader2, ShieldCheck } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import type { MessageKey } from '@shared/i18n'
import { CONSENT_LABEL, type Patient } from '../../types/patient'
import {
  CONSENT_KINDS, CONSENT_METHODS, currentConsents, todayLocal,
  type ConsentKind, type ConsentMethod, type ConsentState, type PatientConsent,
} from '../../lib/patientConsents'
import { PanelCard } from './PanelCard'
import { describeError } from './errors'
import { t } from '@/lib/i18n'

/**
 * Consent and contact (the board PatientInfo; sql/180): data processing, SMS
 * reminders and recording consultations, each with its current state (the
 * latest entry of its history), and marketing beside them (patients, sql/053:
 * changed with Edit in the header, as before).
 *
 * Recording a consent adds an entry; nothing is ever changed or deleted, so
 * the history below proves each one (who recorded it, when, and how the
 * patient gave it). Recording needs patients.write; the database checks it.
 */

export const CONSENT_KIND_KEY: Record<ConsentKind, MessageKey> = {
  data_processing: 'patients.consentDataProcessing', sms_reminders: 'patients.consentSms', recording: 'patients.consentRecording',
}
export const CONSENT_METHOD_KEY: Record<ConsentMethod, MessageKey> = {
  paper: 'patients.consentMethodPaper', verbal: 'patients.consentMethodVerbal', electronic: 'patients.consentMethodElectronic',
}

const day = (d: string | null | undefined, f = 'dd.MM.yyyy'): string => {
  const x = d ? parseISO(d) : null
  return x && isValid(x) ? format(x, f) : '—'
}

/** "Given 20.11.2026" / "Withdrawn 01.12.2026" / "Not recorded". */
export function consentStateText(r: PatientConsent | null): string {
  if (!r) return t('patients.notRecorded')
  return t(r.state === 'given' ? 'patients.consentGivenOn' : 'patients.consentWithdrawnOn', { date: day(r.signed_on) })
}

export function ConsentPanel({ patient, supported, history, canRecord, onRecord, saving, initialShowHistory, initialRecord }: {
  patient: Patient
  /** The database has sql/180. */
  supported: boolean
  /** Every entry, newest first (lib/patientConsents). */
  history: readonly PatientConsent[]
  /** patients.write: the Record buttons. */
  canRecord: boolean
  onRecord?: (input: { kind: ConsentKind; state: ConsentState; signedOn: string; method: ConsentMethod | null }) => Promise<void>
  saving?: boolean
  /** The history open from the start (the chart preview). */
  initialShowHistory?: boolean
  /** A kind's Record form open from the start (the chart preview). */
  initialRecord?: ConsentKind
}) {
  const now = currentConsents(history)
  const [open, setOpen] = useState<ConsentKind | null>(initialRecord ?? null)
  const [showHistory, setShowHistory] = useState(!!initialShowHistory)
  const marketing = patient.turundusnousolek ?? 'kysimata'

  return (
    <PanelCard title={t('patients.consentTitle')} icon={ShieldCheck}>
      <ul className="space-y-2" data-consents>
        {supported && CONSENT_KINDS.map(kind => {
          const r = now[kind]
          return (
            <li key={kind} className="space-y-1.5" data-consent={kind}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">{t(CONSENT_KIND_KEY[kind])}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  !r ? 'bg-bg-sidebar text-ink-muted' : r.state === 'given' ? 'bg-emerald-500/15 text-emerald-800' : 'bg-red-500/10 text-red-700'}`}>
                  {consentStateText(r)}
                </span>
                {r?.method && <span className="text-[11px] text-ink-muted">{t(CONSENT_METHOD_KEY[r.method])}</span>}
                {canRecord && onRecord && open !== kind && (
                  <button type="button" onClick={() => setOpen(kind)} className="ml-auto text-[11px] font-medium text-accent hover:underline"
                    aria-label={t('patients.consentRecordFor', { kind: t(CONSENT_KIND_KEY[kind]) })}>
                    {t('patients.consentRecord')}
                  </button>
                )}
              </div>
              {open === kind && onRecord && (
                <RecordForm kind={kind} saving={!!saving} onCancel={() => setOpen(null)}
                  onSave={async input => { await onRecord({ kind, ...input }); setOpen(null) }} />
              )}
            </li>
          )
        })}
        <li className="flex flex-wrap items-center gap-2" data-consent="marketing">
          <span className="text-sm font-medium text-ink">{t('patients.consentMarketing')}</span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            marketing === 'jah' ? 'bg-emerald-500/15 text-emerald-800' : marketing === 'ei' ? 'bg-red-500/10 text-red-700' : 'bg-bg-sidebar text-ink-muted'}`}>
            {CONSENT_LABEL[marketing]}{patient.nousoleku_aeg ? ` ${day(patient.nousoleku_aeg)}` : ''}
          </span>
          {canRecord && <span className="ml-auto text-[11px] text-ink-muted">{t('patients.consentMarketingHint')}</span>}
        </li>
      </ul>

      {!supported && <p className="text-[11px] text-ink-muted" data-consents-later>{t('patients.consentNotAvailable')}</p>}

      {supported && history.length > 0 && (
        <div className="space-y-1.5">
          <button type="button" onClick={() => setShowHistory(v => !v)} aria-expanded={showHistory}
            className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink">
            {showHistory ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
            {t('patients.consentHistory', { n: history.length })}
          </button>
          {showHistory && (
            <>
              <ol className="space-y-1" data-consent-history>
                {history.map(r => (
                  <li key={r.id} className="text-[11px] text-ink-soft">
                    <span className="font-semibold tabular-nums">{day(r.signed_on)}</span>
                    {' · '}{t(CONSENT_KIND_KEY[r.kind])}
                    {' · '}{t(r.state === 'given' ? 'patients.consentGiven' : 'patients.consentWithdrawn')}
                    {r.method ? ` · ${t(CONSENT_METHOD_KEY[r.method])}` : ''}
                    <span className="text-ink-muted">
                      {' · '}{r.recorded_by_name
                        ? t('patients.consentRecordedBy', { name: r.recorded_by_name, date: day(r.recorded_at, 'dd.MM.yyyy HH:mm') })
                        : t('patients.consentRecordedAt', { date: day(r.recorded_at, 'dd.MM.yyyy HH:mm') })}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-[11px] text-ink-muted">{t('patients.consentKept')}</p>
            </>
          )}
        </div>
      )}
    </PanelCard>
  )
}

/** Given or withdrawn, the day (today unless the paper says otherwise) and how. */
function RecordForm({ kind, saving, onSave, onCancel }: {
  kind: ConsentKind
  saving: boolean
  onSave: (input: { state: ConsentState; signedOn: string; method: ConsentMethod | null }) => Promise<void>
  onCancel: () => void
}) {
  const [state, setState] = useState<ConsentState>('given')
  const [signedOn, setSignedOn] = useState(todayLocal())
  const [method, setMethod] = useState<ConsentMethod | ''>('')
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="space-y-2 rounded-xl border border-ink-faint/25 p-2.5" data-consent-form={kind}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('patients.consentRecordFor', { kind: t(CONSENT_KIND_KEY[kind]) })}>
        {(['given', 'withdrawn'] as const).map(s => (
          <button key={s} type="button" aria-pressed={state === s} onClick={() => setState(s)}
            className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-semibold ${state === s ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
            {t(s === 'given' ? 'patients.consentGiven' : 'patients.consentWithdrawn')}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-ink-muted">
          {t('patients.consentDate')}
          <input type="date" value={signedOn} max={todayLocal()} onChange={e => setSignedOn(e.target.value)} className="input mt-0.5" />
        </label>
        <label className="text-[11px] text-ink-muted">
          {t('patients.consentMethod')}
          <select value={method} onChange={e => setMethod(e.target.value as ConsentMethod | '')} className="input mt-0.5">
            <option value="">{t('patients.consentMethodNone')}</option>
            {CONSENT_METHODS.map(m => <option key={m} value={m}>{t(CONSENT_METHOD_KEY[m])}</option>)}
          </select>
        </label>
      </div>
      {error && <p role="alert" className="text-[11px] text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className="btn-ghost text-xs">{t('patients.cancel')}</button>
        <button type="button" disabled={saving || !signedOn} className="btn-primary text-xs disabled:opacity-40"
          onClick={async () => {
            setError(null)
            try { await onSave({ state, signedOn, method: method || null }) } catch (e) { setError(describeError(e)) }
          }}>
          {saving && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
          {t('patients.save')}
        </button>
      </div>
    </div>
  )
}
