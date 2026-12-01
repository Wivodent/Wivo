/**
 * Installing app.wivodent.com on the home screen (a PWA: manifest, icons and
 * a service worker, vite.mobile.config.ts). Chrome, Edge and Android offer
 * their own prompt (`beforeinstallprompt`): it is kept and shown when the
 * person taps Install. Safari on an iPhone or iPad has none: the screen says
 * how to add it from Share. Once it runs installed, nothing is offered.
 */
import { useEffect, useState } from 'react'

interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Whether the page runs as an installed app (its own window, not a browser tab). */
export function runsInstalled(w: { matchMedia?: (q: string) => { matches: boolean }; navigator?: { standalone?: boolean } } = window as never): boolean {
  return !!w.matchMedia?.('(display-mode: standalone)').matches || w.navigator?.standalone === true
}

/** Safari on an iPhone or iPad (an iPad also says "Macintosh", with touch). */
export function isIosSafari(ua: string, touchPoints: number): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

// The browser fires it once, early: kept here so a screen opened later still has it.
let saved: InstallEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    saved = e as InstallEvent
    listeners.forEach(l => l())
  })
  window.addEventListener('appinstalled', () => {
    saved = null
    listeners.forEach(l => l())
  })
}

export function useInstallPrompt(): { canPrompt: boolean; ios: boolean; installed: boolean; prompt: () => Promise<void> } {
  const [, tick] = useState(0)
  useEffect(() => {
    const l = () => tick(n => n + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  const installed = typeof window !== 'undefined' && runsInstalled()
  const ios = typeof navigator !== 'undefined' && isIosSafari(navigator.userAgent, navigator.maxTouchPoints ?? 0)
  return {
    canPrompt: !!saved,
    ios,
    installed,
    prompt: async () => {
      const e = saved
      if (!e) return
      await e.prompt()
      await e.userChoice.catch(() => null)
      saved = null
      listeners.forEach(l => l())
    },
  }
}
