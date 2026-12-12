import { UserRound } from 'lucide-react'
import { differenceInYears, format, isValid, parseISO } from 'date-fns'
import type { MessageKey } from '@shared/i18n'
import { PATIENT_LANGUAGES, PATIENT_SEXES, type Patient, type PatientInput, type PatientSex } from '../../types/patient'
import type { Profile } from '../../lib/supabase'
import { PanelCard } from './PanelCard'
import { t } from '@/lib/i18n'

/**
 * Personal (the board PatientInfo; sql/181): date of birth and age, sex,
 * phone, e-mail, language and the preferred doctor. Name, birth date, phone
 * and e-mail are edited in the header, as before; sex, language and the
 * preferred doctor here, in the same Edit (the profile's one form).
 * On a database without sql/181 (`patient.sex` undefined) the three are not
 * shown: there is nowhere to keep them.
 */

const SEX_KEY: Record<PatientSex, MessageKey> = { female: 'patients.sexFemale', male: 'patients.sexMale', other: 'patients.sexOther' }
const LANG_KEY: Record<(typeof PATIENT_LANGUAGES)[number], MessageKey> = {
  et: 'patients.langEt', lv: 'patients.langLv', lt: 'patients.langLt', ru: 'patients.langRu',
  en: 'patients.langEn', fi: 'patients.langFi', de: 'patients.langDe', uk: 'patients.langUk',
}

export const sexLabel = (s: PatientSex | null | undefined): string | null => (s ? t(SEX_KEY[s]) : null)
/** A language's name; a code the list does not know is shown as itself. */
export const languageLabel = (code: string | null | undefined): string | null =>
  code ? (code in LANG_KEY ? t(LANG_KEY[code as keyof typeof LANG_KEY]) : code) : null

/** Doctors first, then the rest of the clinic, by name; never a patient login. */
export function doctorChoices(profiles: readonly Profile[]): Profile[] {
  const rank = (p: Profile) => (p.org_role === 'doctor' ? 0 : p.role === 'owner' || p.org_role === 'admin' ? 1 : 2)
  return profiles.filter(p => p.role === 'owner' || p.role === 'worker')
    .sort((a, b) => rank(a) - rank(b) || (a.full_name ?? '').localeCompare(b.full_name ?? ''))
}

export function PersonalPanel({ patient, editing, form, onField, profiles }: {
  patient: Patient
  editing: boolean
  form: PatientInput
  onField: <K extends keyof PatientInput>(key: K, val: PatientInput[K]) => void
  /** The clinic's people (useClinicProfiles): the preferred doctor is one of them. */
  profiles: readonly Profile[]
}) {
  // sql/181: undefined only where the database has no such column.
  const hasFields = patient.sex !== undefined
  const dob = patient.synniaeg ? parseISO(patient.synniaeg) : null
  const birth = dob && isValid(dob)
    ? `${format(dob, 'dd.MM.yyyy')} (${t('patients.age', { age: differenceInYears(new Date(), dob) })})`
    : null
  const doctorName = (id: string | null | undefined): string | null =>
    id ? profiles.find(p => p.id === id)?.full_name ?? t('patients.formerMember') : null
  const choices = doctorChoices(profiles)
  const typing = editing && hasFields

  return (
    <PanelCard title={t('patients.personal')} icon={UserRound}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm" data-personal>
        <Row label={t('patients.dateOfBirth')} value={birth} />
        {hasFields && (
          <Row label={t('patients.sex')} value={sexLabel(patient.sex)}>
            {typing && (
              <select value={form.sex ?? ''} aria-label={t('patients.sex')} className="input"
                onChange={e => onField('sex', (e.target.value || null) as PatientSex | null)}>
                <option value="">{t('patients.notRecorded')}</option>
                {PATIENT_SEXES.map(s => <option key={s} value={s}>{sexLabel(s)}</option>)}
              </select>
            )}
          </Row>
        )}
        <Row label={t('patients.phone')} value={patient.telefon} />
        <Row label={t('patients.email')} value={patient.email} />
        {hasFields && (
          <>
            <Row label={t('patients.language')} value={languageLabel(patient.language)}>
              {typing && (
                <select value={form.language ?? ''} aria-label={t('patients.language')} className="input"
                  onChange={e => onField('language', e.target.value || null)}>
                  <option value="">{t('patients.notRecorded')}</option>
                  {PATIENT_LANGUAGES.map(l => <option key={l} value={l}>{languageLabel(l)}</option>)}
                  {form.language && !(PATIENT_LANGUAGES as readonly string[]).includes(form.language) && (
                    <option value={form.language}>{form.language}</option>
                  )}
                </select>
              )}
            </Row>
            <Row label={t('patients.preferredDoctor')} value={doctorName(patient.preferred_doctor_id)}>
              {typing && (
                <select value={form.preferred_doctor_id ?? ''} aria-label={t('patients.preferredDoctor')} className="input"
                  title={t('patients.preferredDoctorHelp')}
                  onChange={e => onField('preferred_doctor_id', e.target.value || null)}>
                  <option value="">{t('patients.notRecorded')}</option>
                  {choices.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  {form.preferred_doctor_id && !choices.some(p => p.id === form.preferred_doctor_id) && (
                    <option value={form.preferred_doctor_id}>{t('patients.formerMember')}</option>
                  )}
                </select>
              )}
            </Row>
          </>
        )}
      </dl>
      {editing && <p className="text-[11px] text-ink-muted">{t('patients.personalEditInHeader')}</p>}
      {!hasFields && <p className="text-[11px] text-ink-muted" data-personal-later>{t('app.notAvailableYet')}</p>}
    </PanelCard>
  )
}

/** One line: the label, and the value or its field while editing. */
function Row({ label, value, children }: { label: string; value: string | null | undefined; children?: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink-soft">{children || (value?.trim() ? value : '—')}</dd>
    </>
  )
}
