/**
 * The PC's side of a second screen (test finding T2, sql/202): start a code
 * for this plan with what Present mode shows, send the doctor's changes as
 * they happen, hear the patient's choice at once (realtime, and a check every
 * few seconds in case a message is missed), and end the code when the
 * doctor stops it or leaves Present mode.
 *
 * The token comes back once, from start_plan_screen; it lives only in this
 * component's memory and in the QR code. The plan's own choice is made by
 * the caller (onChosen), as the signed-in person.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { phoneUrl } from '../../../lib/releaseNotes'
import { TEST_SITE_URL } from '../../../lib/testCopy'
import { screenUrl, type ScreenState } from '@shared/screen'

export interface ScreenSession { id: string; url: string; expiresAt: string }
export type ScreenProblem = 'unavailable' | 'failed' | 'ended' | null

const CHECK_MS = 4000
const PUSH_DELAY_MS = 500

/**
 * The web app the QR code opens: the clinic's own. In test mode (the test
 * copy) the test site, or the phone app this computer serves when
 * WIVO_SCREEN_ORIGIN names it (config/screenOrigin.ts), so it can be tried
 * without pushing `testing`. Any other build ignores the override.
 */
export const screenWebApp = (mode: string = import.meta.env.MODE, override: string | undefined = import.meta.env.VITE_SCREEN_ORIGIN): string =>
  mode === 'test' ? (override?.trim() || TEST_SITE_URL) : phoneUrl()

const missingFunction = (e: { code?: string } | null): boolean => !!e && (e.code === 'PGRST202' || e.code === '42883')

export function usePlanScreen(opts: { planId: string | null; state: ScreenState | null; onChosen: (optionId: string) => void }) {
  const [session, setSession] = useState<ScreenSession | null>(null)
  const [opens, setOpens] = useState(0)
  const [problem, setProblem] = useState<ScreenProblem>(null)
  const [starting, setStarting] = useState(false)
  const pushed = useRef<string>('')
  const chosenAt = useRef<string | null>(null)
  const onChosen = useRef(opts.onChosen)
  onChosen.current = opts.onChosen
  const live = useRef<ScreenSession | null>(null)
  live.current = session
  const stateJson = opts.state ? JSON.stringify(opts.state) : ''

  const ended = useCallback(() => { setSession(null); setProblem('ended') }, [])

  const start = useCallback(async (): Promise<boolean> => {
    if (!opts.planId || !opts.state) return false
    setStarting(true)
    setProblem(null)
    try {
      const { data, error } = await supabase.rpc('start_plan_screen', { p_plan: opts.planId, p_state: opts.state })
      if (error) { setProblem(missingFunction(error) ? 'unavailable' : 'failed'); return false }
      const d = data as { id: string; token: string; expires_at: string }
      pushed.current = JSON.stringify(opts.state)
      chosenAt.current = null
      setOpens(0)
      setSession({ id: d.id, url: screenUrl(screenWebApp(), d.token), expiresAt: d.expires_at })
      return true
    } catch {
      setProblem('failed')
      return false
    } finally {
      setStarting(false)
    }
  }, [opts.planId, opts.state])

  const stop = useCallback(async () => {
    const s = live.current
    setSession(null)
    setProblem(null)
    if (s) await supabase.rpc('stop_plan_screen', { p_screen: s.id }).then(() => {}, () => {})
  }, [])

  // The doctor's changes, a moment after the last one.
  useEffect(() => {
    if (!session || !stateJson || stateJson === pushed.current) return
    const id = window.setTimeout(() => {
      pushed.current = stateJson
      void supabase.rpc('push_plan_screen', { p_screen: session.id, p_state: JSON.parse(stateJson) }).then(({ error }) => {
        if ((error as { hint?: string } | null)?.hint === 'screen_gone') ended()
      }, () => { pushed.current = '' })
    }, PUSH_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [session, stateJson, ended])

  // The patient's choice and the opens: realtime, and a check every few seconds.
  useEffect(() => {
    if (!session) return
    let gone = false
    const check = async () => {
      const { data } = await supabase.from('plan_screens')
        .select('chosen_option_id, chosen_at, opens, revoked_at, expires_at').eq('id', session.id).maybeSingle()
      if (gone || !data) return
      const r = data as { chosen_option_id: string | null; chosen_at: string | null; opens: number; revoked_at: string | null; expires_at: string }
      setOpens(r.opens)
      if (r.revoked_at || new Date(r.expires_at).getTime() <= Date.now()) { ended(); return }
      if (r.chosen_at && r.chosen_at !== chosenAt.current && r.chosen_option_id) {
        chosenAt.current = r.chosen_at
        onChosen.current(r.chosen_option_id)
      }
    }
    const channel = supabase.channel(`plan-screen-${session.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'plan_screens', filter: `id=eq.${session.id}` }, () => { void check() })
      .subscribe()
    const timer = window.setInterval(() => { void check() }, CHECK_MS)
    const expiry = window.setTimeout(ended, Math.max(0, new Date(session.expiresAt).getTime() - Date.now()))
    return () => {
      gone = true
      window.clearInterval(timer)
      window.clearTimeout(expiry)
      void supabase.removeChannel(channel)
    }
  }, [session, ended])

  // Leaving Present mode (the builder unmounts this) ends the code.
  useEffect(() => () => {
    const s = live.current
    if (s) void supabase.rpc('stop_plan_screen', { p_screen: s.id }).then(() => {}, () => {})
  }, [])

  return { session, opens, problem, starting, start, stop }
}
