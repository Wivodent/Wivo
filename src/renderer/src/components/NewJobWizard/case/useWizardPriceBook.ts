/**
 * The price book the wizard prices from: the clinic's, as the chosen client
 * pays it (its discount and own prices: shared/pricing/clientPrices). Our own
 * clinic, or no client yet: the clinic's book as it is. Step 1 sets the
 * client, so every price on steps 2 and 3 is already the client's.
 */
import { useMemo } from 'react'
import type { NewJobState } from '@shared/wizard'
import { clientPriceBook } from '@shared/pricing/clientPrices'
import type { PriceBook } from '@shared/pricing/priceBook'
import { useSettings, priceBookOf } from '@/stores/useSettings'
import { useCustomers } from '@/hooks/useCustomers'
import { clientPricingOf } from '@/lib/orderPrice'

export function useWizardPriceBook(state: Pick<NewJobState, 'orderSource' | 'customer'>): PriceBook {
  const { settings } = useSettings()
  const { data: customers = [] } = useCustomers()
  const client = state.orderSource === 'own' ? null : customers.find(c => c.id === state.customer) ?? null
  return useMemo(() => clientPriceBook(priceBookOf(settings), clientPricingOf(client)), [settings, client])
}
