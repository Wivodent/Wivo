/**
 * The mouth record's natural shade (sql/201): the VITA shade of the
 * patient's own teeth, as the doctor recorded it. The treatment plan's smile
 * illustration draws the natural teeth in it (A3 when none is recorded). A
 * code from a list, never free text; patients.write changes it. Absent on a
 * database before 201 (the field is not shown).
 */
import { useId } from 'react'
import { VITA_GROUPS, VITA_SHADES, shadeGroupLabel } from '@/config/vita'
import type { Patient } from '../../types/patient'
import { useUpdatePatient } from '../../hooks/usePatients'
import { usePermissions } from '../../hooks/usePermissions'
import { useLicense } from '../../hooks/useLicense'
import { t } from '@/lib/i18n'

export function NaturalShadeField(p: { patient: Patient; onError: (err: unknown) => void }) {
  // Only the plan's smile illustration uses it: without the treatment_plans module there is no picker (the value stays stored).
  const { moduleOn } = useLicense()
  return p.patient.natural_shade === undefined || !moduleOn('treatment_plans') ? null : <Field {...p} />
}

function Field({ patient, onError }: { patient: Patient; onError: (err: unknown) => void }) {
  const id = useId()
  const perms = usePermissions()
  const update = useUpdatePatient()
  const canWrite = perms.can('patients.write')
  return (
    <div className="flex flex-wrap items-center gap-2" data-natural-shade>
      <label htmlFor={id} className="text-xs font-semibold text-ink-soft">{t('smile.naturalShade')}</label>
      <select id={id} className="input w-auto py-1 text-sm" value={patient.natural_shade ?? ''} disabled={!canWrite || update.isPending}
        title={t('smile.naturalShadeHelp')}
        onChange={e => update.mutate({ id: patient.id, natural_shade: e.target.value || null }, { onError })}>
        <option value="">{t('smile.naturalShadeNone')}</option>
        {VITA_GROUPS.map(g => (
          <optgroup key={g} label={shadeGroupLabel(g)}>
            {VITA_SHADES.filter(v => v.group === g).map(v => <option key={v.code} value={v.code}>{v.code}</option>)}
          </optgroup>
        ))}
        {patient.natural_shade && !VITA_SHADES.some(v => v.code === patient.natural_shade) && <option value={patient.natural_shade}>{patient.natural_shade}</option>}
      </select>
      <span className="text-[11px] text-ink-faint">{t('smile.naturalShadeHelp')}</span>
    </div>
  )
}
