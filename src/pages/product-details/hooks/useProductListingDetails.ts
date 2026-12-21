import { queryOptions, useQueries } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import type { ProductExternalListing } from '@/types/products/product.types'

export function useProductListingDetails(listings: ProductExternalListing[] | undefined, enabled: boolean) {
  const linkedListings = enabled ? listings?.filter(({ integration, externalId, syncStatus }) =>
    integration.isEnabled && externalId && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING,
  ) ?? [] : []
  const queries = useQueries({
    queries: linkedListings.map(({ id, integrationId }) => queryOptions({
      queryKey: ['marketplace-listing-details', integrationId, id],
      queryFn: ({ signal }) => marketplaceOffersApiClient.getListingDetails(integrationId, id, signal),
      refetchOnMount: 'always' as const,
      refetchInterval: (query) => !query.state.error && query.state.data?.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVATING ? 5000 : false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: false,
    })),
  })

  return new Map(linkedListings.map(({ id }, index) => [id, queries[index]]))
}
