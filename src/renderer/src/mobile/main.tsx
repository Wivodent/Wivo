/**
 * The phone app's entry (Phase 1b; the connection: docs/PLAN-SELF-SERVE-
 * ONBOARDING.md §4.4, RIGA-GO-LIVE.md B1.7).
 *
 * First the connection, then the app. The app's modules build the database
 * client when they load (lib/supabase.ts), so they are loaded only once the
 * connection is known (lib/webConnection): the build's own address, else the
 * clinic's signed licence from `/connection` on this origin or kept in this
 * browser. Without either, "Connect Wivo to your clinic" (WebConnect), and
 * no request goes to any Supabase host.
 *
 * /network (the Wivo Network mode) needs no clinic connection and opens
 * without one. /screen (a treatment plan on a second screen, by QR code)
 * needs no sign-in: only this web app's own address (PlanScreenPage).
 */
import '../lib/i18n'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { installErrorLog } from '../lib/errorLog'
import { setWebLicence } from '../lib/licensedApi'
import { browserWebDeps, resolveWebConnection } from '../lib/webConnection'
import { isNetworkPath } from './route'

document.documentElement.classList.add('mobile')
movePhoneToGlass()

installErrorLog()

/**
 * Once: Wivo Glass is the phone's default too. The old default (Wivo) was
 * saved in this browser without anyone choosing it, so it is forgotten; a
 * theme chosen on the profile comes back from there after sign-in.
 */
function movePhoneToGlass() {
  try {
    if (localStorage.getItem('wivo.phone.glass')) return
    const raw = localStorage.getItem('wivo_settings_v2')
    const saved = raw ? (JSON.parse(raw) as { teema?: string }) : null
    if (saved?.teema === 'wivo') {
      delete saved.teema
      localStorage.setItem('wivo_settings_v2', JSON.stringify(saved))
    }
    localStorage.setItem('wivo.phone.glass', '1')
  } catch { /* storage refused or unreadable: the settings decide */ }
}

/** Whether this build carries its own address (a clinic's own Cloudflare project, the test site). */
const BAKED = !!import.meta.env.VITE_SUPABASE_URL?.trim() && !!import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

void (async () => {
  const boot = await resolveWebConnection(browserWebDeps(BAKED)).catch(() => ({ kind: 'none' as const, reason: null }))
  // A treatment plan on a second screen (sql/202): the patient's device, no sign-in, before the app.
  if (location.pathname === '/screen') {
    const [{ renderPlanScreen }] = await Promise.all([import('./PlanScreenPage'), import('../styles/index.css')])
    renderPlanScreen(BAKED ? import.meta.env.VITE_SUPABASE_URL!.trim() : boot.kind === 'connected' ? boot.boot.conn?.url ?? null : null)
    return
  }
  if (boot.kind === 'connected') setWebLicence(boot.boot)
  if (boot.kind === 'none' && !isNetworkPath(location.pathname)) {
    const [{ WebConnect }] = await Promise.all([import('./WebConnect'), import('../styles/index.css')])
    ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
      <React.StrictMode>
        <WebConnect refused={boot.reason} />
      </React.StrictMode>,
    )
    return
  }
  const { renderMobileApp } = await import('./mobileRoot')
  renderMobileApp()
})()
