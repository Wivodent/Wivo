/**
 * The signed-in app as a first screen (lib/firstScreen): ready once nothing
 * its first page shows is still on its way. Apart from components/FirstScreen,
 * which the sign-in and the crash screen mount: this one reads the settings.
 */
import { useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { useLicense } from '../hooks/useLicense'
import { useClinicSyncState } from './ClinicSettingsSync'
import { firstLoadPending } from '../lib/firstScreen'
import { FirstScreen } from './FirstScreen'

function Watch() {
  const loadingQueries = useIsFetching({ predicate: q => q.state.status === 'pending' })
  const { loading: licenceLoading } = useLicense()
  const settings = useClinicSyncState()
  return <FirstScreen when={loadingQueries === 0 && !licenceLoading && settings.status !== 'loading'} />
}

export function AppFirstScreen() {
  // Only during a first load: afterwards there is nothing to watch for.
  const [watch] = useState(firstLoadPending)
  return watch ? <Watch /> : null
}
