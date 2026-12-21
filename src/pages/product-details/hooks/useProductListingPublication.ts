import { useMutation, useQueryClient } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES as STATUSES } from '@/constants/listingPublicationStatuses'
import type { MarketplaceListingPublication, MarketplaceListingPublicationTarget } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'
import { getListingActivationError } from '../product.utils'

export function useProductListingPublication(productId: string) {
  const queryClient = useQueryClient()

  async function changeListing(listing: ProductExternalListing, target: MarketplaceListingPublicationTarget) {
    const { id, integrationId, integration, externalId, syncStatus, lastError } = listing
    const publish = target === STATUSES.ACTIVE
    if (!publish && !externalId) return
    if (!integration.isEnabled) return 'Włącz konto integracji, aby potwierdzić status tej oferty.'
    if (!externalId) return lastError || 'Oferta wymaga utworzenia szkicu przed publikacją.'
    if (syncStatus === INTEGRATION_SYNC_STATUSES.PENDING) return 'Poczekaj na zakończenie synchronizacji tej oferty.'

    const queryKey = ['marketplace-listing-publication', integrationId, id]
    async function read(operationId?: string, signal?: AbortSignal) {
      const result = await marketplaceOffersApiClient.getListingPublication(integrationId, id, signal, operationId)
      queryClient.setQueryData(queryKey, result)
      return result
    }

    async function waitForStatus(result: MarketplaceListingPublication) {
      const deadline = Date.now() + 45_000
      while (!result.error && (result.operationId || result.publicationStatus === STATUSES.ACTIVATING)) {
        const delay = Math.max(1000, result.retryAfterMs || 3000)
        const remaining = deadline - Date.now() - delay
        if (remaining <= 0) {
          // Retry-After może być dłuższe niż czas oczekiwania na publikację.
          const refreshDelay = 10_000
          if (result.operationId && deadline - Date.now() > refreshDelay) {
            await new Promise<void>((resolve) => window.setTimeout(resolve, refreshDelay))
          }
          break
        }
        await new Promise<void>((resolve) => window.setTimeout(resolve, delay))
        const signal = AbortSignal.timeout(remaining)
        try {
          result = await read(result.operationId ?? undefined, signal)
        } catch (error) {
          if (!signal.aborted) throw error
          break
        }
      }
      if (!result.error && (result.operationId || result.publicationStatus === STATUSES.ACTIVATING)) {
        return null
      }
      return result
    }

    function reachedTarget(status: MarketplaceListingPublication['publicationStatus']) {
      return publish ? status === STATUSES.ACTIVE : status === STATUSES.INACTIVE || status === STATUSES.ENDED
    }

    try {
      const current = await waitForStatus(await read(queryClient.getQueryData<MarketplaceListingPublication>(queryKey)?.operationId ?? undefined))
      if (!current) return null
      if (current.error && (current.operationId || current.publicationStatus === STATUSES.ACTIVATING)) return current.error
      if (reachedTarget(current.publicationStatus)) return
      if (current.error && publish) return current.error
      if (current.publicationStatus === null || current.publicationStatus === STATUSES.UNKNOWN) {
        return current.error || 'Nie udało się potwierdzić statusu oferty. Sprawdź ją w integracji.'
      }
      if (publish) {
        const activationError = getListingActivationError(listing, current.publicationStatus)
        if (activationError) return activationError
      }
      const response = await marketplaceOffersApiClient.setListingPublication(integrationId, id, target)
      queryClient.setQueryData(queryKey, response)
      const result = await waitForStatus(response)
      if (!result) return null
      if (result.error) return result.error
      if (!reachedTarget(result.publicationStatus)) return 'Integracja nie potwierdziła zmiany statusu oferty.'
    } catch (error) {
      return error instanceof Error ? error.message : 'Nie udało się potwierdzić statusu oferty.'
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['marketplace-listing-details', integrationId, id] })
    }
  }

  return useMutation({
    mutationFn: async ({ listings, status }: { listings: ProductExternalListing[]; status: MarketplaceListingPublicationTarget }) => {
      const accounts = new Map<string, ProductExternalListing[]>()
      for (const listing of listings) {
        const account = accounts.get(listing.integrationId)
        if (account) account.push(listing)
        else accounts.set(listing.integrationId, [listing])
      }
      const results = await Promise.all([...accounts.values()].map(async (account) => {
        const issues: { listing: ProductExternalListing; message: string }[] = []
        const pending: string[] = []
        for (const listing of account) {
          const message = await changeListing(listing, status)
          if (message === null) pending.push(listing.id)
          else if (message) issues.push({ listing, message })
        }
        return { issues, pending }
      }))
      return { issues: results.flatMap((result) => result.issues), pending: results.flatMap((result) => result.pending) }
    },
    retry: false,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products', productId], exact: true }),
        queryClient.invalidateQueries({ queryKey: ['products'], exact: true }),
      ])
    },
  })
}
