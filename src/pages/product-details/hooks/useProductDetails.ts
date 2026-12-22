import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { hasPendingProductOperations } from '../product.utils'
import { useProductListingDetails } from './useProductListingDetails'

export function useProductAccess() {
  const { requirePrivilege } = useAccess()
  const canEdit = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const canReadListings = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`)
    && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`)
  const canRetry = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const canPublish = canEdit && canReadListings && canRetry
  const canDeleteProduct = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.DELETE}`)
  return { canEdit, canReadListings, canPublish, canRetry, canDeleteProduct }
}

export function useProductDetails(id: string | undefined) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { canEdit, canReadListings, canPublish, canRetry, canDeleteProduct } = useProductAccess()
  const validId = z.uuid().safeParse(id).success
  const query = useQuery({
    queryKey: ['products', id],
    queryFn: ({ signal }) => productApiClient.get(id!, signal),
    enabled: validId,
    retry: false,
    refetchInterval: ({ state }) => {
      if (state.error || !state.data) return false
      if (hasPendingProductOperations(state.data)) return 3000
      const checks = state.data.externalListings.flatMap(({ deferredUntil }) => deferredUntil ? [Date.parse(deferredUntil)] : [])
      return checks.length ? Math.max(30_000, Math.min(...checks) - Date.now() + 3000) : false
    },
  })
  const listingDetails = useProductListingDetails(query.data?.externalListings, validId && canReadListings && !query.data?.deletionStatus)
  const errors = query.data?.externalListings.flatMap(({ id, lastError }) => lastError ? [[id, lastError]] : []) ?? []
  const listingErrors = useQuery({
    queryKey: ['product-listing-errors', id, errors],
    queryFn: ({ signal }) => productApiClient.getListingErrors(id!, signal),
    enabled: validId && errors.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const deletion = useMutation({
    mutationFn: productApiClient.remove,
    retry: false,
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onSuccess: (_, productId) => {
      void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
      void queryClient.invalidateQueries({ queryKey: ['products', productId], exact: true, refetchType: 'none' })
      toast.add({ type: 'success', title: 'Usunięto produkt.' })
      void navigate('/products', { replace: true })
    },
  })

  const listings = (query.data?.externalListings ?? []).map((listing) => {
    const details = listingDetails.get(listing.id)
    if (details?.isError) return { ...listing, publicationStatus: LISTING_PUBLICATION_STATUSES.UNKNOWN }
    return details?.data ? { ...listing, publicationStatus: details.data.publicationStatus } : listing
  })
  const blockedSales = listings.filter(({ id, publicationStatus }) => {
    const saleStatus = listingDetails.get(id)?.data?.emagSaleStatus
    return publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE && saleStatus && saleStatus !== 'PENDING_APPROVAL'
  }).length
  const checkingPublication = listings.some(({ id, channel }) =>
    PRODUCT_PUBLICATION_CHANNELS.has(channel) && listingDetails.get(id)?.isFetching,
  )
  const canDelete = query.data && canDeleteProduct
    && (query.data.isLegacy || (!listings.length && !query.data.bolmaListings.length && !query.data.deletionStatus)
      || canRetry)

  return {
    validId, query, deletion, listings, listingDetails, listingErrors: listingErrors.data,
    checkingPublication, blockedSales, canEdit, canPublish, canRetry, canDelete,
  }
}
