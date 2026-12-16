/**
 * DEV ONLY: app.wivodent.com's screens with made-up data and no server
 * (npm run network:preview, then http://localhost:5182/network-preview.html;
 * screenshots: npm run network:shots → docs/network-preview/). The real
 * NetworkApp, started exactly as networkMain.tsx starts it (the theme
 * included), with lib/network replaced by dev/previewNetwork.ts.
 *
 *   ?signedOut=1   the sign-in screen
 *
 * Never part of a build: no build names network-preview.html, and no app code
 * imports this (src/renderer/src/dev/chartPreview.test.ts checks).
 */
import '../lib/i18n'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../styles/index.css'
import { ConfirmHost } from '../components/ui/ConfirmHost'
import { NetworkApp } from '../mobile/network/NetworkApp'
import { applyNetworkTheme } from '../mobile/networkTheme'

document.documentElement.classList.add('mobile')
applyNetworkTheme()
history.replaceState(null, '', '/network' + location.search)

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ConfirmHost />
        <NetworkApp />
      </QueryClientProvider>
    </StrictMode>,
  )
}
