import { useMutation, useQuery } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import type {
  MarketplaceListingDetails,
  MarketplaceListingEditOptions,
  MarketplaceListingUpdate,
} from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'

export const listingEditQueryOptions = {
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: false,
} as const

export interface MarketplaceListingEditorProps {
  listing: ProductExternalListing
  onClose: () => void
  onSaved: (details: MarketplaceListingDetails) => void | Promise<void>
}

export function useMarketplaceListingEditor<Options = MarketplaceListingEditOptions>(
  { integrationId, id }: ProductExternalListing,
  onSaved: MarketplaceListingEditorProps['onSaved'],
) {
  const optionsKey = ['marketplace-listing-edit-options', integrationId, id]
  const options = useQuery({
    queryKey: optionsKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditOptions<Options>(integrationId, id, signal),
    ...listingEditQueryOptions,
  })
  const save = useMutation({
    mutationFn: (input: MarketplaceListingUpdate) => marketplaceOffersApiClient.updateListing(integrationId, id, input),
    onSuccess: onSaved,
    retry: false,
  })
  return { options, optionsKey, save }
}
