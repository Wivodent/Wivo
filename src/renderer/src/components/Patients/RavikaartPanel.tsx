import { CheckCircle2, FileText, Lock, ShieldAlert } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import { ANTICOAGULANT_VALUES, SMOKER_VALUES, type HealthField, type HealthNotes, type Patient, type PatientInput } from '../../types/patient'
import type { MessageKey } from '@shared/i18n'
import { ShadeChip } from '../ui/ShadeChip'
import { PanelCard } from './PanelCard'
import { t } from '@/lib/i18n'

/** What the card may show of the health notes (lib/patientHealth healthAccess), and the notes the database gave. */
export interface HealthView {
  /** patients.health (before sql/179: patients.read). Without it the database gives no note. */
  see: boolean
  /** patients.health and patients.write. */
  edit: boolean
  /** "Mark checked": edit, and a database with sql/179. */
  check: boolean
  /** A database with sql/179: who last checked is recorded. */
  recordsCheck: boolean
  /** A database with sql/181: anticoagulants and smoker (health notes too). */
  extras?: boolean
  notes: HealthNotes | null
  checkedAt: string | null
  checkedByName: string | null
}

interface RavikaartPanelProps {
  patient: Patient
  editing: boolean
  form: PatientInput
  onField: <K extends keyof PatientInput>(key: K, val: PatientInput[K]) => void
  health: HealthView
  healthForm: HealthNotes
  onHealthField: (key: HealthField, val: string | null) => void
  onMarkChecked?: () => void
  marking?: boolean
}

// View-first: the panel reads from `patient` and `health` and only touches the
// forms while the profile is in edit mode, so a realtime echo can never
// overwrite what is typed. The health notes (GDPR Art. 9) only with
// patients.health (sql/179): without it there is nothing to show, and the
// panel holds only the general notes and says why.
export function RavikaartPanel({ patient, editing, form, onField, health, healthForm, onHealthField, onMarkChecked, marking }: RavikaartPanelProps) {
  const general = (
    <Field label={t('patients.additionalNotes')}>
      {editing ? (
        <textarea
          value={form.markmed ?? ''}
          onChange={e => onField('markmed', e.target.value || null)}
          rows={3}
          placeholder={t('patients.generalNotesNotHealthData')}
          className="input resize-none"
        />
      ) : (
        <ReadText value={patient.markmed} />
      )}
    </Field>
  )

  if (!health.see) {
    return (
      <PanelCard title={t('patients.additionalNotes')} icon={FileText}>
        <p data-health-hidden className="flex items-start gap-2 text-xs text-ink-muted">
          <Lock size={13} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
          {t('patients.healthOnlyWithPermission')}
        </p>
        {general}
      </PanelCard>
    )
  }

  const notes = health.notes
  const typing = editing && health.edit
  const text = (key: HealthField, rows: number, placeholder: string) => typing ? (
    <textarea
      value={healthForm[key] ?? ''}
      onChange={e => onHealthField(key, e.target.value || null)}
      rows={rows}
      placeholder={placeholder}
      className="input resize-none"
    />
  ) : (
    <ReadText value={notes?.[key] ?? null} />
  )
  const checked = health.checkedAt ? parseISO(health.checkedAt) : null
  const checkedDate = checked && isValid(checked) ? format(checked, 'dd.MM.yyyy') : null

  return (
    <PanelCard title={t('patients.tREATMENTRECORD')} icon={FileText} sensitive>
      <div className="flex items-start gap-2 rounded-xl bg-orange-50 border border-orange-200 p-3">
        <ShieldAlert size={15} className="text-orange-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-orange-800">
          {t('patients.treatmentRecordDataIs')} <strong>{t('patients.healthData')}</strong>{' '}
          {t('patients.gDPRArt9SpecialCategoryEnter')}
        </p>
      </div>

      {health.recordsCheck && (
        <div data-health-checked className="flex flex-wrap items-center gap-2 text-xs">
          <CheckCircle2 size={13} className={checkedDate ? 'text-emerald-600' : 'text-ink-faint'} aria-hidden="true" />
          <span className="text-ink-muted">
            {checkedDate
              ? (health.checkedByName
                ? t('patients.healthLastChecked', { name: health.checkedByName, date: checkedDate })
                : t('patients.healthLastCheckedNoName', { date: checkedDate }))
              : t('patients.healthNotChecked')}
          </span>
          {health.check && onMarkChecked && !editing && (
            <button type="button" onClick={onMarkChecked} disabled={marking} title={t('patients.healthMarkCheckedHelp')}
              className="ml-auto btn-ghost text-xs border border-ink-faint/25 px-2 py-0.5 disabled:opacity-50">
              {t('patients.healthMarkChecked')}
            </button>
          )}
        </div>
      )}

      <Field label={t('patients.clinicalNotes')}>
        {text('ravikaart', 6, t('patients.courseOfTreatmentWorkDoneObservations'))}
      </Field>

      <Field label={t('patients.allergies')}>
        {text('allergiad', 3, t('patients.knownAllergies'))}
      </Field>

      {health.extras && (
        <>
          <Field label={t('patients.anticoagulants')}>
            {typing ? (
              <div className="space-y-1.5" data-health-anticoagulants>
                <Choice value={healthForm.anticoagulants} options={ANTICOAGULANT_VALUES} label={answerLabel}
                  onChange={v => onHealthField('anticoagulants', v)} name={t('patients.anticoagulants')} />
                <input value={healthForm.anticoagulants_note ?? ''} onChange={e => onHealthField('anticoagulants_note', e.target.value || null)}
                  placeholder={t('patients.anticoagulantsNote')} aria-label={t('patients.anticoagulantsNote')} className="input" />
              </div>
            ) : (
              <ReadText value={[answerLabel(notes?.anticoagulants ?? null), notes?.anticoagulants_note?.trim()].filter(Boolean).join(' · ') || null} />
            )}
          </Field>

          <Field label={t('patients.smoker')}>
            {typing ? (
              <Choice value={healthForm.smoker} options={SMOKER_VALUES} label={answerLabel}
                onChange={v => onHealthField('smoker', v)} name={t('patients.smoker')} />
            ) : (
              <ReadText value={answerLabel(notes?.smoker ?? null)} />
            )}
          </Field>
        </>
      )}

      <Field label={t('patients.materialPreferences')}>
        {text('eelistused', 3, t('patients.preferredMaterialsWhatToAvoid'))}
      </Field>

      <Field label={t('patients.shadePreferences')}>
        {typing ? (
          // Free text, not a picker: the field holds a preference list ("A2, A3
          // pigem heledam"), not a single selectable VITA code.
          <input
            value={healthForm.varvi_eelistus ?? ''}
            onChange={e => onHealthField('varvi_eelistus', e.target.value || null)}
            placeholder={t('patients.eGA2A35')}
            className="input"
          />
        ) : (
          <ShadeList value={notes?.varvi_eelistus ?? null} />
        )}
      </Field>

      <Field label={t('patients.bite')}>
        {text('lougad', 3, t('patients.angleClassContactsOcclusion'))}
      </Field>

      <Field label={t('patients.jawJointTMJ')}>
        {text('lougaliiges', 3, t('patients.tMJComplaintsBruxismClicking'))}
      </Field>

      {general}
    </PanelCard>
  )
}

// ─── Small presentational helpers ──────────────────────────────────────────
const ANSWER_KEY: Record<string, MessageKey> = { yes: 'patients.answerYes', no: 'patients.answerNo', former: 'patients.smokerFormer' }
/** Yes / No / Former smoker; nothing recorded is "Not asked" (null: no answer at all). */
export const answerLabel = (v: string | null): string | null => (v ? (ANSWER_KEY[v] ? t(ANSWER_KEY[v]) : v) : null)

/** One answer of a few, or none ("Not asked"), as pressed buttons. */
function Choice({ value, options, label, onChange, name }: {
  value: string | null; options: readonly string[]; label: (v: string | null) => string | null
  onChange: (v: string | null) => void; name: string
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={name}>
      {[null, ...options].map(v => (
        <button key={v ?? 'none'} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-semibold ${value === v ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
          {v === null ? t('patients.notAsked') : label(v)}
        </button>
      ))}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  )
}

function ReadText({ value }: { value: string | null }) {
  return <p className="text-sm text-ink-soft whitespace-pre-wrap">{value?.trim() || '—'}</p>
}

// Comma-separated VITA codes render as real swatches so the shade is readable
// at a glance; anything the VITA table does not know still gets a neutral chip.
function ShadeList({ value }: { value: string | null }) {
  const codes = (value ?? '').split(',').map(c => c.trim()).filter(Boolean)
  if (codes.length === 0) return <p className="text-sm text-ink-soft">—</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {codes.map(c => <ShadeChip key={c} shade={c} />)}
    </div>
  )
}
