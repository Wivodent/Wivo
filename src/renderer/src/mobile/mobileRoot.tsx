/**
 * The phone app itself (Phase 1b), loaded by mobile/main.tsx once the
 * connection is known (lib/webConnection). Same providers as the desktop
 * where the phone needs them — auth, settings sync, pipeline labels,
 * language — and nothing Electron (no updater, no licence file, no scanner
 * folder).
 *
 * Its modules build the database client when they load (lib/supabase.ts),
 * which is why this file is imported, not the entry itself.
 */
import '../lib/i18n'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initSounds, installUiSounds } from '../lib/sound'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { AuthProvider } from '../context/AuthContext'
import { PipelineProvider } from '../context/PipelineContext'
import { ClinicSettingsSync } from '../components/ClinicSettingsSync'
import { LanguageSync } from '../components/LanguageSync'
import { UiPrefsSync } from '../components/UiPrefsSync'
import { MobileAuthGuard } from './MobileAuthGuard'
import { MobileApp } from './MobileApp'
import { NetworkApp } from './network/NetworkApp'
import { isNetworkPath } from './route'
import { AuthConfirmPage } from '../components/Auth/AuthConfirmPage'
import { isConfirmPath } from '../lib/authConfirm'
import { ConfirmHost } from '../components/ui/ConfirmHost'
import { t } from '@/lib/i18n'
import { CaseListOfferProvider } from '../components/NewJobWizard/case/CaseListOfferProvider'
import '../styles/index.css'

export function renderMobileApp(): void {
  void initSounds()
  installUiSounds()

  if ('serviceWorker' in navigator) {
    // This runs after the connection is resolved (mobile/main.tsx), which may
    // be after the page's load event: register now when it has passed.
    const register = () => { void navigator.serviceWorker.register('/sw.js') }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register)
    // The title of a push that came without its own words (an older sender), in
    // this user's language: sw.js reads it, as a worker cannot load the catalog.
    void caches.open('wivo-text').then(c => c.put('/push-text', new Response(t('mobile.pushFallbackTitle')))).catch(() => {})
  }

  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ConfirmHost />
            {/* The e-mails' links (invite, new password, new address): before sign-in. */}
            {isConfirmPath(location.pathname) ? <AuthConfirmPage /> : isNetworkPath(location.pathname) ? (
              // The Wivo Network mode: an outside account, not a clinic member (docs/PLAN-NETWORK-1.md).
              // Its language is its own (shared/i18n NETWORK_LANG_KEY), never the staff's: no LanguageSync
              // here, which would set the staff app's language and reload this page for nothing.
              <NetworkApp />
            ) : (
              <MobileAuthGuard>
                <PipelineProvider>
                  <ClinicSettingsSync />
                  <LanguageSync />
                  {/* The person's theme and views follow them to the phone (2.3.2). */}
                  <UiPrefsSync />
                  <CaseListOfferProvider><MobileApp /></CaseListOfferProvider>
                </PipelineProvider>
              </MobileAuthGuard>
            )}
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </React.StrictMode>,
  )
}
