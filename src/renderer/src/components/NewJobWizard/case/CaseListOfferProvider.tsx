/**
 * Gives the case editor its "Add to your list?" (caseListOffer) for the people
 * who may change the clinic's lists: the owner (clinic_settings is written by
 * the owner only, sql/019). Everyone else gets no offer.
 */
import { useMemo, type ReactNode } from 'react'
import { useAuth } from '@/context/AuthContext'
import { addToCaseList } from '@/stores/useSettings'
import { CaseListOfferContext, type CaseListOffer } from './caseListOffer'

export function CaseListOfferProvider({ children }: { children: ReactNode }) {
  const { role } = useAuth()
  const value = useMemo<CaseListOffer | null>(() => (role === 'owner' ? { add: addToCaseList } : null), [role])
  return <CaseListOfferContext.Provider value={value}>{children}</CaseListOfferContext.Provider>
}
