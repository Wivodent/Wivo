/**
 * The second screen while Present mode (or kiosk) is open (test finding
 * T2): mounted when the doctor asks for it, it starts a code with what
 * Present mode shows, keeps the device up to date, and passes the patient's
 * choice on. Unmounted (Back to plan, Continue, closing the plan), the code
 * ends.
 */
import { useEffect, useRef } from 'react'
import { screenStateOf, type ScreenStateInput } from '@shared/screen'
import { useSmileImages, type SmileAsk } from '../smile/useSmile'
import { usePlanScreen } from './usePlanScreen'
import { ScreenQrDialog } from './ScreenQrDialog'

export function SecondScreen(p: {
  planId: string
  /** What Present mode shows, without the smile pictures (made here, smaller). */
  input: Omit<ScreenStateInput, 'smiles'>
  smileAsks: readonly (SmileAsk | null)[]
  dialog: boolean
  onCloseDialog: () => void
  onChosen: (optionId: string) => void
  onStopped: () => void
}) {
  const smiles = useSmileImages(p.smileAsks)
  const state = screenStateOf({ ...p.input, smiles: smiles.map(s => (s.status === 'ready' ? s.url : null)) })
  const screen = usePlanScreen({ planId: p.planId, state, onChosen: p.onChosen })
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void screen.start()
  }, [screen])

  if (!p.dialog) return null
  return (
    <ScreenQrDialog session={screen.session} opens={screen.opens} problem={screen.problem} starting={screen.starting}
      onStop={() => { void screen.stop().then(p.onStopped) }} onClose={p.onCloseDialog} onRestart={() => void screen.start()} />
  )
}
