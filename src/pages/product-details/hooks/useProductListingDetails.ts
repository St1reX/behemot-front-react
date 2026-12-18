import { useQueries } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import type { ProductExternalListing } from '@/types/products/product.types'

export function useProductListingDetails(listings: ProductExternalListing[] | undefined, enabled: boolean) {
  const linkedListings = enabled ? listings?.filter(({ integration, externalId, syncStatus }) =>
    integration.isEnabled && externalId && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING,
  ) ?? [] : []
  const queries = useQueries({
    queries: linkedListings.map(({ id, integrationId }) => ({
      queryKey: ['marketplace-listing-details', integrationId, id],
      queryFn: ({ signal }) => marketplaceOffersApiClient.getListingDetails(integrationId, id, signal),
      refetchOnMount: 'always' as const,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: false,
    })),
  })

  return new Map(linkedListings.map(({ id }, index) => [id, queries[index]]))
}
