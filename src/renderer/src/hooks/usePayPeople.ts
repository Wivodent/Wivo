/**
 * How Payroll names the clinic's current members (2.3.2): the full name, else
 * how they sign in (the owner's view, team_accounts), else their role. Never
 * "Unnamed": two of those cannot be told apart.
 */
import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { teamAccounts } from '../lib/teamAccount'
import { personName } from '../lib/personName'
import type { Profile } from '../lib/supabase'

export function usePayPeople(): (worker: Profile) => string {
  const { role, clinicId } = useAuth()
  const { data: accounts } = useQuery({
    queryKey: ['team_accounts', clinicId],
    enabled: !!clinicId && role === 'owner',
    staleTime: 5 * 60_000,
    queryFn: teamAccounts,
  })
  return useCallback((w: Profile) => personName(w, accounts?.get(w.id)?.login), [accounts])
}
