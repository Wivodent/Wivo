/**
 * Step 6b of the patient card (docs/PLAN-PATIENT-CARD.md "What needs a
 * migration" 2-4): Personal (sex, language, preferred doctor, sql/181), the
 * consents with their history (sql/180, marketing beside them), anticoagulants
 * and smoker with the health notes (patients.health), and the visits on a
 * tooth (sql/182) on Mouth & history and in the visit form.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from '@/lib/i18n'
import type { Patient, PatientInput, HealthNotes } from '../../types/patient'
import { EMPTY_HEALTH } from '../../types/patient'
import type { Profile } from '../../lib/supabase'
import type { Visit } from '../../types/visit'
import type { PatientConsent } from '../../lib/patientConsents'

vi.mock('../../lib/supabase', () => ({ supabase: {}, getActiveClinicId: () => 'c1' }))
vi.mock('@/stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }), useToothChart: () => 28 }))
vi.mock('../../stores/useSettings', () => ({ useWorkTypes: () => ({ types: [] }), useToothChart: () => 28 }))
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }))
vi.mock('../../hooks/usePatientTeeth', () => ({
  usePatientTeeth: () => ({ data: [] }), useSetToothStatus: () => ({ mutate: vi.fn() }), useClearToothStatus: () => ({ mutate: vi.fn() }),
}))
vi.mock('@tanstack/react-query', async orig => ({
  ...(await orig() as object),
  useQueries: ({ queries }: { queries: unknown[] }) => queries.map(() => ({ data: [], isLoading: false })),
}))

const { PersonalPanel, doctorChoices } = await import('./PersonalPanel')
const { ConsentPanel } = await import('./ConsentPanel')
const { RavikaartPanel } = await import('./RavikaartPanel')
const { ToothCard, visitsOnTooth } = await import('./PatientMouthTab')
const { currentConsents } = await import('../../lib/patientConsents')
const { VisitTeethPicker, toggleTooth, addTeeth } = await import('../CalendarView/VisitTeethPicker')

const profiles = [
  { id: 'd1', full_name: 'Dr. Meeme Luks', role: 'worker', org_role: 'doctor' },
  { id: 'o1', full_name: 'Owner Olga', role: 'owner', org_role: 'owner' },
  { id: 't1', full_name: 'Tech Tõnu', role: 'worker', org_role: 'technician' },
  { id: 'x1', full_name: 'A Patient Login', role: 'patient', org_role: null },
] as Profile[]
const base = { id: 'p1', nimi: 'Anna Aavik', synniaeg: '1984-04-12', telefon: '+371 2000 0000', email: 'anna@example.com', turundusnousolek: 'jah', nousoleku_aeg: '2026-10-14T10:00:00Z' } as Patient
const withFields = { ...base, sex: 'female', language: 'lv', preferred_doctor_id: 'd1' } as Patient
const form = (p: Patient) => ({ ...p } as unknown as PatientInput)
const personal = (p: Patient, editing = false) =>
  renderToStaticMarkup(<PersonalPanel patient={p} editing={editing} form={form(p)} onField={() => {}} profiles={profiles} />)

describe('Personal (sql/181)', () => {
  it('date of birth and age, sex, phone, e-mail, language, the preferred doctor by name', () => {
    const html = personal(withFields)
    for (const s of ['12.04.1984', t('patients.sexFemale'), '+371 2000 0000', 'anna@example.com', t('patients.langLv'), 'Dr. Meeme Luks']) expect(html, s).toContain(s)
    expect(html).not.toContain('<select')
  })

  it('editing: sex, language and the preferred doctor as choices (doctors first, never a patient login)', () => {
    const html = personal(withFields, true)
    expect(html.match(/<select/g)).toHaveLength(3)
    expect(html).toContain(t('patients.personalEditInHeader'))
    expect(html).not.toContain('A Patient Login')
    expect(doctorChoices(profiles).map(p => p.id)).toEqual(['d1', 'o1', 't1'])
  })

  it('a preferred doctor no longer in the clinic, and an unknown language code, are still shown', () => {
    const html = personal({ ...withFields, preferred_doctor_id: 'gone', language: 'pl' } as Patient)
    expect(html).toContain(t('patients.formerMember'))
    expect(html).toContain('>pl<')
  })

  it('a database without sql/181: none of the three, nothing to type, and it says so', () => {
    const html = personal(base, true)
    for (const s of [t('patients.sex'), t('patients.language'), t('patients.preferredDoctor'), '<select']) expect(html, s).not.toContain(s)
    expect(html).toContain('data-personal-later')
  })

  it('the card saves them with the other fields, and only where the database has them (undefined is never sent)', () => {
    const src = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
    const fields = src.slice(src.indexOf('const FORM_FIELDS'), src.indexOf('] as const'))
    for (const f of ['sex', 'language', 'preferred_doctor_id']) expect(fields).toContain(`'${f}'`)
    expect(src).toContain('sex: p.sex,')
    expect(src).not.toMatch(/sex: p\.sex \?\?/)
    const hook = readFileSync(join(__dirname, '..', '..', 'hooks', 'usePatients.ts'), 'utf8')
    expect(hook).toContain("select(`${PATIENT_COLUMNS}, ${PATIENT_PROFILE_COLUMNS}`)")
    expect(hook).toMatch(/42703.*PGRST204[\s\S]*select\(PATIENT_COLUMNS\)/)
  })
})

const ev = (id: string, kind: PatientConsent['kind'], state: PatientConsent['state'], signed_on: string, recorded_at: string, more: Partial<PatientConsent> = {}): PatientConsent =>
  ({ id, patient_id: 'p1', kind, state, signed_on, method: 'paper', recorded_at, recorded_by: 'u1', recorded_by_name: 'Front Desk', ...more })

describe('consents (sql/180)', () => {
  const history = [
    ev('a', 'data_processing', 'given', '2026-10-01', '2026-10-01T09:00:00Z'),
    ev('b', 'sms_reminders', 'given', '2026-10-01', '2026-10-01T09:00:00Z'),
    ev('c', 'sms_reminders', 'withdrawn', '2026-11-15', '2026-11-15T09:00:00Z', { method: 'verbal' }),
  ]

  it('the current state is each kind\'s latest entry: by the day given, then by when it was recorded', () => {
    const now = currentConsents(history)
    expect(now.data_processing?.id).toBe('a')
    expect(now.sms_reminders?.id).toBe('c')
    expect(now.recording).toBeNull()
    // A paper dated earlier, written down later, does not undo a later withdrawal.
    const late = [...history, ev('d', 'sms_reminders', 'given', '2026-11-01', '2026-12-01T09:00:00Z')]
    expect(currentConsents(late).sms_reminders?.id).toBe('c')
    // The same day: the one recorded last.
    const sameDay = [...history, ev('e', 'sms_reminders', 'given', '2026-11-15', '2026-11-15T10:00:00Z')]
    expect(currentConsents(sameDay).sms_reminders?.id).toBe('e')
  })

  it('the panel: the three with their state, marketing beside them, Record with patients.write, the history count', () => {
    const html = renderToStaticMarkup(<ConsentPanel patient={base} supported history={history} canRecord onRecord={async () => {}} />)
    expect(html).toContain(t('patients.consentDataProcessing'))
    expect(html).toContain(t('patients.consentGivenOn', { date: '01.10.2026' }))
    expect(html).toContain(t('patients.consentWithdrawnOn', { date: '15.11.2026' }))
    expect(html).toContain(t('patients.consentRecording'))
    expect(html).toContain(t('patients.notRecorded'))
    expect(html).toContain(t('patients.consentMarketing'))
    expect(html).toContain(t('patient.allowed'))
    expect(html).toContain(t('patients.consentRecord'))
    expect(html).toContain(t('patients.consentHistory', { n: 3 }))
  })

  it('without patients.write no Record; a database without sql/180: marketing only, and it says so', () => {
    expect(renderToStaticMarkup(<ConsentPanel patient={base} supported history={history} canRecord={false} />)).not.toContain(t('patients.consentRecord'))
    const html = renderToStaticMarkup(<ConsentPanel patient={base} supported={false} history={[]} canRecord onRecord={async () => {}} />)
    expect(html).toContain(t('patients.consentMarketing'))
    expect(html).toContain(t('patients.consentNotAvailable'))
    expect(html).not.toContain('data-consent="data_processing"')
  })

  it('recording is an insert: never an update or a delete of the history', () => {
    const lib = readFileSync(join(__dirname, '..', '..', 'lib', 'patientConsents.ts'), 'utf8')
    expect(lib).toContain(".from('patient_consents').insert(")
    expect(lib).not.toMatch(/patient_consents'\)\.(update|delete|upsert)/)
  })
})

describe('anticoagulants and smoker (sql/181) with the health notes', () => {
  const notes: HealthNotes = { ...EMPTY_HEALTH, allergiad: 'Latex', anticoagulants: 'yes', anticoagulants_note: 'Warfarin 5 mg', smoker: 'former' }
  const view = (over: Record<string, unknown> = {}) => ({
    see: true, edit: true, check: true, recordsCheck: true, extras: true, notes, checkedAt: null, checkedByName: null, ...over,
  })
  const panel = (health: ReturnType<typeof view>, editing = false) => renderToStaticMarkup(
    <RavikaartPanel patient={base} editing={editing} form={form(base)} onField={() => {}} health={health} healthForm={notes} onHealthField={() => {}} />)

  it('shown with patients.health, read and typed', () => {
    const html = panel(view())
    expect(html).toContain(t('patients.anticoagulants'))
    expect(html).toContain(`${t('patients.answerYes')} · Warfarin 5 mg`)
    expect(html).toContain(t('patients.smokerFormer'))
    const typing = panel(view(), true)
    expect(typing).toContain('data-health-anticoagulants')
    expect(typing).toContain('value="Warfarin 5 mg"')
  })

  it('not on a database without sql/181, and never without patients.health', () => {
    expect(panel(view({ extras: false }))).not.toContain(t('patients.anticoagulants'))
    const hidden = panel(view({ see: false, notes: null }))
    for (const s of ['Warfarin', t('patients.anticoagulants'), t('patients.smoker')]) expect(hidden, s).not.toContain(s)
  })
})

describe('visits on a tooth (sql/182)', () => {
  const v = (id: string, algus: string, teeth: number[] | undefined, more: Partial<Visit> = {}): Visit =>
    ({ id, patient_id: 'p1', patsient: 'Anna Aavik', arst: 'Dr. Luks', tyyp: 'Check-up', algus, kestus_min: 30, markus: null, staatus: 'toimunud', teeth, created_at: '', updated_at: '', ...more })
  const visits = [
    v('v1', '2026-10-01T09:00:00Z', [21, 22]),
    v('v2', '2026-11-20T09:00:00Z', [21], { tyyp: 'Crown fit' }),
    v('v3', '2026-11-21T09:00:00Z', [36]),
    v('v4', '2026-11-22T09:00:00Z', undefined),
    v('v5', '2026-11-23T09:00:00Z', [21], { patient_id: 'p-other' }),
    v('v6', '2026-11-24T09:00:00Z', [21], { patient_id: null }),
    v('v7', '2026-11-25T09:00:00Z', [21], { patient_id: null, patsient: 'Someone Else' }),
  ]

  it('the patient\'s visits naming the tooth, newest first; never another patient\'s', () => {
    expect(visitsOnTooth(visits, { id: 'p1', nimi: 'Anna Aavik' }, 21).map(x => x.id)).toEqual(['v6', 'v2', 'v1'])
    expect(visitsOnTooth(visits, { id: 'p1', nimi: 'Anna Aavik' }, 11)).toEqual([])
  })

  it('the tooth\'s card lists them on its timeline (step 6c), and offers "+ Visit on 21"', () => {
    const html = renderToStaticMarkup(<ToothCard tooth={21} entries={[]} kind={null} mark={null} patientId="p1" orderRefs={new Map()}
      onJobClick={() => {}} onError={() => {}} visits={visitsOnTooth(visits, { id: 'p1', nimi: 'Anna Aavik' }, 21)}
      onVisitClick={() => {}} onNewVisit={() => {}} />)
    expect(html).toContain('data-tooth-timeline')
    expect(html).toContain('data-tooth-visits')
    expect(html.match(/data-tooth-visit=/g)).toHaveLength(3)
    expect(html).toContain('Crown fit')
    expect(html).toContain(t('patients.visitOnTooth', { n: 21 }))
    const none = renderToStaticMarkup(<ToothCard tooth={21} entries={[]} kind={null} mark={null} patientId="p1" orderRefs={new Map()}
      onJobClick={() => {}} onError={() => {}} />)
    expect(none).not.toContain('data-tooth-visits')
    expect(none).not.toContain('data-visit-on-tooth')
  })

  it('the card passes the visits only with visits.read, "+ Visit" only with visits.write on a database with sql/182', () => {
    const src = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
    expect(src).toContain('visits={canVisits ? allVisits : undefined}')
    expect(src).toContain('onNewVisit={canBook && teethOn ?')
  })

  it('the picker: a click adds a tooth, again removes it; a sweep adds; the map closed until asked for, open with teeth', () => {
    expect(toggleTooth([21], 11)).toEqual([11, 21])
    expect(toggleTooth([11, 21], 21)).toEqual([11])
    expect(addTeeth([21], [23, 22, 21])).toEqual([21, 22, 23])
    const closed = renderToStaticMarkup(<VisitTeethPicker teeth={[]} onChange={() => {}} />)
    expect(closed).toContain(t('calendarView.teethShow'))
    expect(closed).not.toContain('data-chart')
    const open = renderToStaticMarkup(<VisitTeethPicker teeth={[21, 22]} onChange={() => {}} />)
    expect(open).toContain('data-chart="mouth-map"')
    expect(open).toContain(t('calendarView.teethPicked', { teeth: '21, 22' }))
  })

  it('the visit form: the picker only where the database keeps teeth, and teeth never sent where it does not', () => {
    const src = readFileSync(join(__dirname, '..', 'CalendarView', 'VisitForm.tsx'), 'utf8')
    expect(src).toMatch(/\{teethOn && \(\s*<VisitTeethPicker/)
    expect(src).toContain('if (!teethOn) delete payload.teeth')
    const hook = readFileSync(join(__dirname, '..', '..', 'hooks', 'useVisits.ts'), 'utf8')
    expect(hook).toContain(".from('visits').select('teeth').limit(0)")
  })
})
