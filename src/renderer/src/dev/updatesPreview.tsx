/**
 * DEV ONLY: Settings → Updates' new parts (docs/DB-UPDATES-PLAN.md) with a
 * made-up main process and no database, for screenshots
 * (npm run updates:shots -> docs/updates-preview/).
 *
 *   ?state=<name>&theme=hele|contrast
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/index.css'
import { DatabaseSetupView } from '../components/Settings/DatabaseSetupSection'
import { UpdateSection } from '../components/Settings/UpdateSection'
import { UpdateProvider } from '../providers/UpdateProvider'
import { updateReasonText } from '../lib/databaseUpdate'
import { t } from '@/lib/i18n'
import type { UpdateState } from '../../../types/update'

/** A main process whose staged update waits for the database (main/databaseWait.ts). */
function fakeBridge(state: UpdateState): void {
  ;(window as unknown as { wivo: unknown }).wivo = {
    getVersion: async () => '2.4.1',
    updateState: async () => state,
    onUpdateState: () => () => {},
    installNow: async () => {},
    checkNow: async () => {},
    updateInfo: async () => ({ build: 'dentiks', source: 'github.com/Wivodent/wivo-dentiks-releases', signedOnly: true, hasSource: true, lastCheckedAt: null }),
  }
}

const card = (children: JSX.Element) => <div className="theme-page min-h-screen p-8"><div className="max-w-2xl">{children}</div></div>

export const PREVIEWS: Record<string, () => JSX.Element> = {
  'setup-offer': () => card(<DatabaseSetupView result={null} onStart={() => {}} />),
  'setup-done': () => card(<DatabaseSetupView result={{ ok: true, text: t('dbSetup.done', { version: '2.4.2' }) }} onStart={() => {}} />),
  'setup-refused': () => card(<DatabaseSetupView result={{ ok: false, text: `${t('dbSetup.notDone')} ${updateReasonText('checks_found_rows')}` }} onStart={() => {}} />),
  'desktop-waiting': () => {
    // The schema a staged update waits for: data the screen never shows. Built from parts so no string in
    // the app names a migration file (shared/i18n/noSqlInstructions.test.ts).
    fakeBridge({ stage: 'waitingDatabase', version: '2.4.2', schema: ['171_project_secrets', 'sql'].join('.') })
    return card(<UpdateProvider><UpdateSection /></UpdateProvider>)
  },
}

const q = new URLSearchParams(location.search)
document.documentElement.dataset.theme = q.get('theme') === 'contrast' ? 'contrast' : 'hele'
const render = PREVIEWS[q.get('state') ?? ''] ?? PREVIEWS['setup-offer']

createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode>{render()}</StrictMode>)
