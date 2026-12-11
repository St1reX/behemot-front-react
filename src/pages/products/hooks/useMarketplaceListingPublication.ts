import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import type { ProductExternalListing } from '@/types/products/product.types'
import type { MarketplaceListingPublication, MarketplaceListingPublicationTarget } from '@/types/marketplaceIntegrations/offers/offers.types'

export function useMarketplaceListingPublication(listing: ProductExternalListing, enabled: boolean) {
  const queryClient = useQueryClient()
  const queryKey = ['marketplace-listing-publication', listing.integrationId, listing.id]
  const publication = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingPublication(listing.integrationId, listing.id, signal,
      queryClient.getQueryData<MarketplaceListingPublication>(queryKey)?.operationId ?? undefined),
    enabled,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: ({ state: { data, error } }) => {
      if (error || !data?.operationId) return false
      return data.retryAfterMs > 0 ? data.retryAfterMs : 5_000
    },
  })
  const mutation = useMutation({
    mutationFn: (status: MarketplaceListingPublicationTarget) => marketplaceOffersApiClient.setListingPublication(listing.integrationId, listing.id, status),
    retry: false,
    onSuccess: (result) => {
      queryClient.setQueryData(queryKey, result)
    },
  })
  const data = publication.data
  useEffect(() => {
    if (!enabled || !data || data.operationId || data.publicationStatus === null) return
    if (data.publicationStatus !== listing.publicationStatus) {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    }
    if (data.publicationStatus !== listing.publicationStatus || data.error) {
      void queryClient.invalidateQueries({ queryKey: ['marketplace-listing-details', listing.integrationId, listing.id] })
    }
  }, [enabled, data, queryClient, listing.integrationId, listing.id, listing.publicationStatus])

  const pending = enabled && (mutation.isPending || (Boolean(data?.operationId) && (!publication.error || publication.isFetching)))
  return { publication, mutation, pending }
}
