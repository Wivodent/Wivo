/**
 * Draws nothing. While a staged desktop update waits for the clinic's
 * database (main/databaseWait.ts), asks the database every few minutes, and
 * at once after a database update installs here, whether it has the
 * migration the update needs; when it does, tells the main process, and the
 * update installs at the next start (or with "Restart and update").
 */
import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useUpdate } from '../providers/UpdateProvider'
import { useUpdateStatus } from '../hooks/useUpdateStatus'
import { databaseReadiness } from '../lib/databaseWait'

const EVERY_MS = 5 * 60_000

export function DatabaseWait() {
  const { state } = useUpdate()
  const { status: auth } = useAuth()
  // An approver's install changes this: ask again right away.
  const installed = useUpdateStatus()?.installed?.version ?? null
  const schema = state.stage === 'waitingDatabase' ? state.schema : null

  useEffect(() => {
    if (!schema || auth !== 'authenticated' || !window.wivo?.databaseReady) return
    let stopped = false
    const ask = async () => {
      if ((await databaseReadiness(schema)) === 'ready' && !stopped) await window.wivo?.databaseReady?.(schema)
    }
    void ask()
    const timer = setInterval(() => void ask(), EVERY_MS)
    return () => { stopped = true; clearInterval(timer) }
  }, [schema, auth, installed])

  return null
}
