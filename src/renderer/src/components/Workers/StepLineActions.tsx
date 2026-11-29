/**
 * What a payroll manager can do with one step pay line before it is paid
 * (sql/155): give it to someone else, or remove it with a reason. A line in a
 * payout is frozen and offers nothing.
 */
import { useState } from 'react'
import { t } from '@/lib/i18n'
import type { StepPayLine } from '@shared/workflow/stepPay'
import { useReassignStepPay, useVoidStepPay } from '../../hooks/useStepPay'
import { describeError } from '../Patients/errors'

export function StepLineActions({ line, people }: { line: StepPayLine; people: { id: string; name: string }[] }) {
  const [mode, setMode] = useState<'idle' | 'reassign' | 'void'>('idle')
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reassign = useReassignStepPay()
  const remove = useVoidStepPay()
  if (line.frozen || line.voided_at) return null

  if (mode === 'reassign') {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <select value={to} onChange={e => setTo(e.target.value)} aria-label={t('stepLine.giveTo')} className="input w-auto h-[34px] py-0 text-sm">
          <option value="">{t('stepLine.giveTo')}</option>
          {people.filter(p => p.id !== line.profile_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button type="button" disabled={!to || reassign.isPending} className="btn-primary min-h-[34px] px-3 text-sm font-bold disabled:opacity-50"
          onClick={async () => {
            setError(null)
            try { await reassign.mutateAsync({ id: line.id, profileId: to }); setMode('idle') }
            catch (e) { setError(describeError(e)) }
          }}>{t('stepLine.give')}</button>
        <button type="button" onClick={() => setMode('idle')} className="text-sm text-ink-muted hover:text-ink">{t('payRules.cancel')}</button>
        {error && <span role="alert" className="w-full text-sm text-red-700">{error}</span>}
      </span>
    )
  }
  if (mode === 'void') {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <input value={reason} onChange={e => setReason(e.target.value)} placeholder={t('stepLine.reason')}
          aria-label={t('stepLine.reason')} className="input w-48 h-[34px] text-sm" />
        <button type="button" disabled={!reason.trim() || remove.isPending}
          className="min-h-[34px] px-3 rounded-lg bg-red-700 text-white text-sm font-bold disabled:opacity-50"
          onClick={async () => {
            setError(null)
            try { await remove.mutateAsync({ id: line.id, reason: reason.trim() }); setMode('idle') }
            catch (e) { setError(describeError(e)) }
          }}>{t('stepLine.remove')}</button>
        <button type="button" onClick={() => setMode('idle')} className="text-sm text-ink-muted hover:text-ink">{t('payRules.cancel')}</button>
        {error && <span role="alert" className="w-full text-sm text-red-700">{error}</span>}
      </span>
    )
  }
  return (
    <span className="flex items-center gap-3">
      <button type="button" onClick={() => setMode('reassign')} className="text-sm font-semibold text-accent hover:underline">{t('stepLine.reassign')}</button>
      <button type="button" onClick={() => setMode('void')} className="text-sm font-semibold text-red-700 hover:underline">{t('stepLine.remove')}</button>
    </span>
  )
}
