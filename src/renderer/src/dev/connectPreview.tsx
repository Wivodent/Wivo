/**
 * DEV ONLY: "Connect Wivo to your clinic" (components/Connect/ConnectClinic,
 * mobile/WebConnect) with a made-up main process, for screenshots
 * (npm run connect:shots -> docs/connect-preview/). No licence, no database.
 *
 *   ?state=<name>&theme=hele|contrast[&lang=en|et|ru]
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/index.css'
import { ConnectClinic, type ConnectBridge } from '../components/Connect/ConnectClinic'
import { WebConnect } from '../mobile/WebConnect'
import { t } from '@/lib/i18n'

const TOKEN = 'WIVO1.eyJ2IjoyLCJuYW1lIjoiUHJldmlldyJ9.cHJldmlldw'

/** A main process that has checked a licence for a made-up clinic. */
const bridge = (opened: boolean, answer: unknown): ConnectBridge => ({
  licenceFile: async () => (opened ? TOKEN : null),
  licencePreview: async () => answer,
  licenseInstall: async () => ({ state: 'active' }),
})

const CLINIC = { ok: true, name: 'Hammaslabor Preview OY', org: null, url: 'https://abcdefghijklmnopqrst.supabase.co', exp: '2027-01-09' }

export const PREVIEWS: Record<string, () => JSX.Element> = {
  'desktop-enter': () => <ConnectClinic bridge={bridge(false, CLINIC)} reload={() => {}} />,
  'desktop-confirm': () => <ConnectClinic bridge={bridge(true, CLINIC)} reload={() => {}} />,
  'desktop-refused': () => <ConnectClinic bridge={bridge(true, { ok: false, reason: 'no_connection' })} reload={() => {}} />,
  'desktop-production': () => <ConnectClinic bridge={bridge(false, CLINIC)} refused={t('connect.refusedProduction')} reload={() => {}} />,
  'web-enter': () => <WebConnect />,
  'web-refused-slug': () => <WebConnect refused="slug" />,
}

const q = new URLSearchParams(location.search)
document.documentElement.dataset.theme = q.get('theme') === 'contrast' ? 'contrast' : 'hele'
if (q.get('state')?.startsWith('web-')) document.documentElement.classList.add('mobile')
const render = PREVIEWS[q.get('state') ?? ''] ?? PREVIEWS['desktop-enter']

createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode>{render()}</StrictMode>)
