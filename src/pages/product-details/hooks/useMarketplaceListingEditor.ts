import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import type {
  MarketplaceListingDetails,
  MarketplaceListingEditOptions,
  MarketplaceListingImages,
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

export function useMarketplaceListingImages({ integrationId, id, channel }: ProductExternalListing, optionsKey: string[]) {
  const queryClient = useQueryClient()
  const [selectedCover, setSelectedCover] = useState<string>()
  const [deletingImage, setDeletingImage] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)

  const imageChange = useMutation({
    mutationFn: async (change: { file: File } | { imageId: string }) => 'file' in change
      ? marketplaceOffersApiClient.addListingImage(integrationId, id, change.file)
      : marketplaceOffersApiClient.deleteListingImage(integrationId, id, change.imageId),
    onSuccess: (images, change) => {
      if (images) {
        queryClient.setQueryData<MarketplaceListingImages>(optionsKey, (previous) => previous && { ...previous, ...images })
        setImageFile(null)
        if (imageInput.current) imageInput.current.value = ''
      } else if ('imageId' in change) {
        queryClient.setQueryData<MarketplaceListingImages>(optionsKey, (previous) => {
          if (!previous) return previous
          const images = previous.images.filter((image) => image.id !== change.imageId)
          const coverImageId = channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO
            ? images[0]?.id ?? null
            : previous.coverImageId === change.imageId ? null : previous.coverImageId
          return { ...previous, images, coverImageId }
        })
        setSelectedCover((current) => current === change.imageId ? undefined : current)
        setDeletingImage(null)
        if (channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) {
          void queryClient.invalidateQueries({ queryKey: optionsKey, exact: true })
        }
      }
    },
    retry: false,
  })

  return { selectedCover, setSelectedCover, deletingImage, setDeletingImage, imageFile, setImageFile, imageInput, imageChange }
}
