/**
 * Settings → Updates, for the owner of a clinic whose database was set up
 * before database updates existed (Dentiks; docs/DB-UPDATES-PLAN.md 2.2):
 * "Set up database updates", once. A fresh code, then the clinic's own
 * `wivo-update` checks that the database is exactly what Wivo's signed
 * package builds and records it, changing nothing else. From then on the
 * section above it (DatabaseUpdatesSection) shows what is installed, and
 * database updates arrive as "Database update ready".
 *
 * Shown to nobody else, nowhere once the database is set up, and only when
 * the clinic's own `wivo-update` can do it (offersSetup): hidden in 2.5.0
 * on Dentiks, whose deployed function predates the setup.
 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { DatabaseZap } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { fetchSetupApproval, fetchSetupSupported, offersSetup, setUpDatabaseUpdates, updateReasonText } from '../../lib/databaseUpdate'
import { FreshCodeDialog } from '../ui/FreshCodeDialog'
import { t } from '@/lib/i18n'

export function DatabaseSetupSection() {
  const { user, status, role } = useAuth()
  const qc = useQueryClient()
  const [asking, setAsking] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const { data } = useQuery({
    queryKey: ['update-setup', user?.id],
    queryFn: fetchSetupApproval,
    enabled: status === 'authenticated' && role === 'owner',
    staleTime: 5 * 60_000,
  })
  // Asked only when the rest would offer it: the owner, a database not set up.
  const { data: supported } = useQuery({
    queryKey: ['update-setup-supported', user?.id],
    queryFn: fetchSetupSupported,
    enabled: offersSetup(data ?? null, true),
    staleTime: 5 * 60_000,
  })
  if (!result && !offersSetup(data ?? null, supported === true)) return null

  return (
    <DatabaseSetupView
      result={result}
      onStart={() => setAsking(true)}
      dialog={asking && (
        <FreshCodeDialog
          title={t('dbSetup.title')}
          explanation={t('dbSetup.explanation')}
          confirmLabel={t('dbSetup.button')}
          onClose={() => setAsking(false)}
          onConfirmed={async () => {
            const r = await setUpDatabaseUpdates()
            setResult(r.ok
              ? { ok: true, text: t('dbSetup.done', { version: r.to ?? '' }) }
              : { ok: false, text: `${t('dbSetup.notDone')} ${updateReasonText(r.reason)}` })
            await qc.invalidateQueries({ queryKey: ['update-status'] })
            await qc.invalidateQueries({ queryKey: ['update-setup'] })
          }}
        />
      )}
    />
  )
}

/** The card itself, without the database: also what docs/updates-preview/ shows. */
export function DatabaseSetupView({ result, onStart, dialog }: {
  result: { ok: boolean; text: string } | null
  onStart: () => void
  dialog?: React.ReactNode
}) {
  return (
    <section className="pt-4 border-t border-ink-faint/20 space-y-2">
      <div className="flex items-center gap-2">
        <DatabaseZap size={14} className="text-accent" />
        <h3 className="text-sm font-semibold text-ink">{t('dbUpdate.sectionTitle')}</h3>
      </div>
      <p className="text-xs text-ink-faint max-w-xl leading-relaxed">{t('dbSetup.hint')}</p>
      {result ? (
        <p role="status" className={`text-xs ${result.ok ? 'text-emerald-700' : 'text-amber-700'}`}>{result.text}</p>
      ) : (
        <button type="button" onClick={onStart} className="btn-primary text-xs py-1.5">{t('dbSetup.button')}</button>
      )}
      {dialog}
    </section>
  )
}
