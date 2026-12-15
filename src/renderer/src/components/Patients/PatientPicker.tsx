import { useState, useRef, useMemo } from 'react'
import { User, UserPlus, Check, Loader2, Link2Off } from 'lucide-react'
import { usePatients, useCreatePatient } from '../../hooks/usePatients'
import { EMPTY_PATIENT } from '../../types/patient'
import { describeError } from './errors'
import { t } from '@/lib/i18n'
import { Floating } from '../ui/Layer'

interface PatientPickerProps {
  name: string                                   // current form.patsient
  patientId: string | null                       // current form.patient_id
  onChange: (name: string, patientId: string | null) => void
  required?: boolean
}

/**
 * Combobox for the Patsient field.
 * Typing filters existing patient records; picking one links the job via
 * patient_id and copies the name into `patsient`. A free-typed name still saves
 * fine (patient_id stays null) so nothing breaks if the record does not exist —
 * "Loo patsient" creates it on the spot.
 */
export function PatientPicker({ name, patientId, onChange, required }: PatientPickerProps) {
  const { data: patients = [], isError } = usePatients()
  const createPatient = useCreatePatient()
  const [open, setOpen] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  // The field the list hangs from: the list is drawn at the body's level, as wide as
  // the field, and closes on a click elsewhere or Escape (ui/Layer).
  const field = useRef<HTMLInputElement>(null)

  const query = name.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!query) return patients.slice(0, 8)
    return patients.filter(p => p.nimi.toLowerCase().includes(query)).slice(0, 8)
  }, [patients, query])

  // A typed name links a record only when exactly one patient has it: with two of the
  // same name, the person picks one from the list (privacy, 2026-12-01).
  const exact = onlyOne(patients.filter(p => p.nimi.trim().toLowerCase() === query))
  const linked = patientId ? patients.find(p => p.id === patientId) : undefined

  function handleType(value: string) {
    // Typing a different name breaks the link unless it matches a record exactly
    const hit = onlyOne(patients.filter(p => p.nimi.trim().toLowerCase() === value.trim().toLowerCase()))
    onChange(value, hit?.id ?? null)
    setOpen(true)
  }

  async function handleCreate() {
    const nimi = name.trim()
    if (!nimi) return
    setCreateError(null)
    try {
      const created = await createPatient.mutateAsync({ ...EMPTY_PATIENT, nimi })
      onChange(created.nimi, created.id)
      setOpen(false)
    } catch (err) {
      // Surface it — a rejected insert must not look like a dead button
      setCreateError(describeError(err))
    }
  }

  return (
    <div className="relative">
      <label className="label flex items-center justify-between">
        <span>{t('patients.patient2')} {required && '*'}</span>
        {linked ? (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-accent">
            <Check size={10} /> {t('patients.linked')}
          </span>
        ) : name.trim() && !isError ? (
          <span className="flex items-center gap-1 text-[10px] font-medium text-ink-faint">
            <Link2Off size={10} /> {t('patients.notLinked')}
          </span>
        ) : null}
      </label>

      <input
        ref={field}
        type="text"
        value={name}
        onChange={e => handleType(e.target.value)}
        onFocus={() => setOpen(true)}
        placeholder={t('patients.nameOrID')}
        required={required}
        autoComplete="off"
        className="input"
      />

      <Floating anchor={field} open={open && !isError && (matches.length > 0 || !!(query && !exact))} onClose={() => setOpen(false)}
        offset={4} matchWidth data="patient-list"
        className="bg-bg-card border border-ink-faint/25 rounded-xl shadow-panel overflow-hidden max-h-64 overflow-y-auto">
          {matches.map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => { onChange(p.nimi, p.id); setOpen(false) }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-bg-sidebar transition-colors ${
                p.id === patientId ? 'bg-accent/10' : ''
              }`}
            >
              <User size={13} className="text-ink-faint flex-shrink-0" />
              <span className="text-sm text-ink truncate flex-1">{p.nimi}</span>
              {(p.arst || p.kliinik) && (
                <span className="text-[10px] text-ink-faint truncate max-w-[45%]">
                  {[p.arst, p.kliinik].filter(Boolean).join(' · ')}
                </span>
              )}
            </button>
          ))}

          {query && !exact && (
            <button
              type="button"
              onClick={handleCreate}
              disabled={createPatient.isPending}
              className="w-full flex items-center gap-2 px-3 py-2 text-left border-t border-ink-faint/15 hover:bg-accent/10 transition-colors disabled:opacity-50"
            >
              {createPatient.isPending
                ? <Loader2 size={13} className="text-accent animate-spin" />
                : <UserPlus size={13} className="text-accent" />}
              <span className="text-sm text-accent font-medium truncate">
                {t('patients.createPatient', { name: name.trim() })}
              </span>
            </button>
          )}
      </Floating>
    </div>
  )
}

/** The one match, or none when there are several (two patients of the same name are never guessed between). */
export function onlyOne<T>(xs: readonly T[]): T | undefined {
  return xs.length === 1 ? xs[0] : undefined
}
