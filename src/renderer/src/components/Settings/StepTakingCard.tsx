/**
 * Settings -> Stages & templates: how a free step is taken (sql/213). Instant
 * (the default): whoever may do a step takes it themselves. Or it needs the
 * owner's OK: a take is a request the owner answers. Hidden on a database
 * without it.
 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { SectionCard } from '@/components/ui/SectionCard'
import { describeError } from '@/components/Patients/errors'
import { setStepTakeNeedsOk, useStepTakeNeedsOk } from '@/lib/freeSteps'
import { t } from '@/lib/i18n'

export function StepTakingCard({ canEdit }: { canEdit: boolean }) {
  const needsOk = useStepTakeNeedsOk()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (needsOk === null) return null
  const choose = async (on: boolean) => {
    if (busy || on === needsOk) return
    setBusy(true)
    setError(null)
    try {
      await setStepTakeNeedsOk(on)
      await qc.invalidateQueries({ queryKey: ['step_take_needs_ok'] })
    } catch (e) { setError(describeError(e)) } finally { setBusy(false) }
  }
  const option = (on: boolean, label: string, help: string) => (
    <label className="flex items-start gap-2 text-base text-ink cursor-pointer">
      <input type="radio" name="step-take" className="mt-1 h-4 w-4 accent-accent" checked={needsOk === on}
        disabled={!canEdit || busy} onChange={() => void choose(on)} />
      <span className="flex flex-col">
        <span>{label}</span>
        <span className="text-sm text-ink-muted">{help}</span>
      </span>
    </label>
  )
  return (
    <SectionCard title={t('freeSteps.settingTitle')} subtitle={t('freeSteps.settingSub')} info={t('freeSteps.settingHelp')}>
      <div className="flex flex-col gap-3" data-step-taking>
        {option(false, t('freeSteps.instant'), t('freeSteps.instantHelp'))}
        {option(true, t('freeSteps.needsOk'), t('freeSteps.needsOkHelp'))}
        {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
      </div>
    </SectionCard>
  )
}
