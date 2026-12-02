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
 * without one.
 */
import '../lib/i18n'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { installErrorLog } from '../lib/errorLog'
import { setWebLicence } from '../lib/licensedApi'
import { browserWebDeps, resolveWebConnection } from '../lib/webConnection'
import { isNetworkPath } from './route'

document.documentElement.classList.add('mobile')

installErrorLog()

/** Whether this build carries its own address (a clinic's own Cloudflare project, the test site). */
const BAKED = !!import.meta.env.VITE_SUPABASE_URL?.trim() && !!import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

void (async () => {
  const boot = await resolveWebConnection(browserWebDeps(BAKED)).catch(() => ({ kind: 'none' as const, reason: null }))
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
