import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ApiError } from '@/api/errors'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { useBlockNavigation } from '@/hooks/useBlockNavigation'
import type { EmagEndOfLifeResult } from '@/types/marketplaceIntegrations/offers/offers.types'

export function useEmagEndOfLife() {
  const queryClient = useQueryClient()
  const stop = useRef(false)
  const [results, setResults] = useState<(EmagEndOfLifeResult | { externalId: string; error: string })[]>([])
  const mutation = useMutation({
    retry: false,
    mutationFn: async ({ integrationId, ids }: { integrationId: string; ids: string[] }) => {
      stop.current = false
      setResults([])
      for (const externalId of ids) {
        if (stop.current) break
        try {
          const result = await marketplaceOffersApiClient.endEmagOffer(integrationId, externalId)
          setResults((previous) => [...previous, result])
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Nie udało się potwierdzić EOL.'
          setResults((previous) => [...previous, { externalId, error: message }])
          if (error instanceof ApiError && (error.status === 401 || error.status === 403 || error.status === 429)) break
        }
      }
    },
    onSettled: () => {
      for (const key of ['products', 'marketplace-listing-details', 'marketplace-listing-publication', 'audit-logs']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
  useBlockNavigation(mutation.isPending)

  return {
    results, run: mutation.mutate, pending: mutation.isPending,
    stop: () => { stop.current = true },
    reset: () => { setResults([]); mutation.reset() },
  }
}
