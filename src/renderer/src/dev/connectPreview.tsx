/**
 * DEV ONLY: "Connect Wivo to your clinic" (components/Connect/ConnectClinic,
 * mobile/WebConnect) with a made-up main process, and "Create the owner
 * account" (components/Auth/OwnerClaim) with a made-up clinic answer, for
 * screenshots (npm run connect:shots -> docs/connect-preview/). No licence,
 * no database: nothing is sent.
 *
 *   ?state=<name>&theme=hele|contrast[&lang=en|et|ru]
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/index.css'
import { ConnectClinic, type ConnectBridge } from '../components/Connect/ConnectClinic'
import { WebConnect } from '../mobile/WebConnect'
import { OwnerClaim } from '../components/Auth/OwnerClaim'
import { LoginPage } from '../components/Auth/LoginPage'
import { claimReasonText } from '../lib/ownerClaim'
import { t } from '@/lib/i18n'

const TOKEN = 'WIVO1.eyJ2IjoyLCJuYW1lIjoiUHJldmlldyJ9.cHJldmlldw'

/** A main process that has checked a licence for a made-up clinic. */
const bridge = (opened: boolean, answer: unknown): ConnectBridge => ({
  licenceFile: async () => (opened ? TOKEN : null),
  licencePreview: async () => answer,
  licenseInstall: async () => ({ state: 'active' }),
})

const CLINIC = { ok: true, name: 'Hammaslabor Preview OY', org: null, url: 'https://abcdefghijklmnopqrst.supabase.co', exp: '2027-01-09' }

/** The owner claim, for a made-up clinic: nothing is asked of anyone. */
const ORG = '7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b'
const noAsk = async () => ({ data: null, error: 'no_answer' })
const claim = (status: Parameters<typeof OwnerClaim>[0]['status'], initialError?: string) =>
  <OwnerClaim org={ORG} status={status} ask={noAsk} onSignIn={() => {}} clinicName={CLINIC.name} initialError={initialError} />
const inAnHour = new Date(Date.now() + 60 * 60_000).toISOString()

export const PREVIEWS: Record<string, () => JSX.Element> = {
  'desktop-enter': () => <ConnectClinic bridge={bridge(false, CLINIC)} reload={() => {}} />,
  'desktop-confirm': () => <ConnectClinic bridge={bridge(true, CLINIC)} reload={() => {}} />,
  'desktop-refused': () => <ConnectClinic bridge={bridge(true, { ok: false, reason: 'no_connection' })} reload={() => {}} />,
  'desktop-production': () => <ConnectClinic bridge={bridge(false, CLINIC)} refused={t('connect.refusedProduction')} reload={() => {}} />,
  'desktop-claim': () => claim({ state: 'open' }),
  'desktop-claim-wrong': () => claim({ state: 'open' }, claimReasonText({ reason: 'wrong_code', triesLeft: 2 })),
  'desktop-claim-locked': () => claim({ state: 'locked', until: inAnHour }),
  'desktop-claim-expired': () => claim({ state: 'expired' }),
  'desktop-claim-owned': () => claim({ state: 'open' }, claimReasonText({ reason: 'already_owned' })),
  'desktop-claim-ready': () => <LoginPage initialEmail="mari@hammaslabor.ee" notice={t('claim.readySignIn')} />,
  'web-enter': () => <WebConnect />,
  'web-refused-slug': () => <WebConnect refused="slug" />,
}

const q = new URLSearchParams(location.search)
document.documentElement.dataset.theme = q.get('theme') === 'contrast' ? 'contrast' : 'hele'
if (q.get('state')?.startsWith('web-')) document.documentElement.classList.add('mobile')
const render = PREVIEWS[q.get('state') ?? ''] ?? PREVIEWS['desktop-enter']

createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode>{render()}</StrictMode>)
