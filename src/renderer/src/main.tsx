import React from 'react'
import ReactDOM from 'react-dom/client'
// First, so <html lang> is right before anything renders.
import './lib/i18n'
import { IS_TEST_COPY, installTestModeNetworkGuard } from './lib/testCopy'
import { installErrorLog } from './lib/errorLog'

// Test mode: nothing leaves for a Supabase project other than the test copy
// (lib/testCopy). Before anything else runs.
if (IS_TEST_COPY) installTestModeNetworkGuard(window)
import { initSentryRenderer } from './lib/sentry'
import { initSounds, installUiSounds } from './lib/sound'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { TestCopyBanner } from './components/TestCopyBanner'
import { FirstScreen, StartTimeout } from './components/FirstScreen'
import { ConnectClinic } from './components/Connect/ConnectClinic'
import { BUILD_HAS_ADDRESS, testCopyProblem } from './lib/supabase'
import { showConnectScreen } from './lib/connectClinic'
import { t } from './lib/i18n'
import { markGlassSupport } from './lib/glassSupport'
import './styles/index.css'

// Before the app renders, so errors during start-up are kept for a bug report.
installErrorLog()
// The Glass theme's surfaces turn near-opaque where blur has no GPU (lib/glassSupport).
markGlassSupport()
initSentryRenderer()
void initSounds()
installUiSounds()

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      {/* No address in the build and no licence naming one: the licence
          first, and no request to any database until then (RIGA-GO-LIVE.md
          B1.4-B1.5, lib/connectClinic). */}
      {showConnectScreen(testCopyProblem, BUILD_HAS_ADDRESS)
        ? <><FirstScreen /><ConnectClinic refused={testCopyProblem === 'production-refused' ? t('connect.refusedProduction') : null} /></>
        : <App />}
    </ErrorBoundary>
    <TestCopyBanner />
    {/* Desktop: only if starting takes too long (main/startSplash.ts). */}
    <StartTimeout />
  </React.StrictMode>
)
