import { useEffect, useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import type { MarketplaceListingCategorySearch } from '@/types/marketplaceIntegrations/offers/offers.types'

export function useProductCreateCategorySearch(
  integrationId: string, enabled: boolean, search: string, parentId?: string, root?: boolean,
) {
  const [attempt, setAttempt] = useState(0)
  const requestKey = JSON.stringify([integrationId, search, parentId, root, attempt])
  const [state, setState] = useState<{ key: string; snapshot: MarketplaceListingCategorySearch }>()

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const updateSnapshot = (snapshot: MarketplaceListingCategorySearch) => {
      if (!controller.signal.aborted) setState({ key: requestKey, snapshot })
    }
    void marketplaceOffersApiClient.searchListingCreationCategories(integrationId,
      { search: search || undefined, parentId, root: root || undefined }, controller.signal,
    ).then(updateSnapshot).catch((error: unknown) => updateSnapshot({
      categories: [],
      indexing: false,
      error: error instanceof Error ? error.message : 'Nie udało się połączyć z katalogiem kategorii.',
    }))
    return () => controller.abort()
  }, [integrationId, enabled, parentId, requestKey, root, search])

  const snapshot = state?.key === requestKey ? state.snapshot : undefined
  return {
    categories: snapshot?.categories ?? [],
    loading: !snapshot,
    error: snapshot?.error,
    retry: () => setAttempt((current) => current + 1),
  }
}
