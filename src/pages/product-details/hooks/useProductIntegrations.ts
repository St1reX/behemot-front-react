import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS, PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { toast } from '@/lib/toast'
import type { MarketplaceListingMergeOutcome } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { MarketplaceListingsMergeGroup, Product, ProductExternalListing } from '@/types/products/product.types'
import { hasPendingProductOperations } from '../product.utils'
import type { useProductListingDetails } from './useProductListingDetails'
import { useProductAccess } from './useProductDetails'

export function useProductIntegrations(
  listings: ProductExternalListing[],
  compact: boolean,
  product?: Product,
  listingDetails?: ReturnType<typeof useProductListingDetails>,
) {
  const [showMergeNotice, setShowMergeNotice] = useState(true)
  const [mergeGroup, setMergeGroup] = useState<MarketplaceListingsMergeGroup | null>(null)
  const [mergeOutcomes, setMergeOutcomes] = useState<Map<string, MarketplaceListingMergeOutcome['status']>>(new Map())
  const { canReadListings, canPublish } = useProductAccess()
  const canManageListings = !compact && Boolean(product) && !product?.deletionStatus && canPublish
  const canPrepareOffer = canManageListings && product?.isLegacy === true
  const syncing = product && hasPendingProductOperations(product)
  const correctionBlocked = product?.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED
    ? 'Użyj edycji produktu, aby ponowić również aktualizację Bolmy.'
    : syncing ? 'Poczekaj na zakończenie synchronizacji, aby poprawić dane.' : null
  const queryClient = useQueryClient()
  const retryListing = useMutation({
    mutationFn: ({ productId, listingId, action }: { productId: string; listingId: string; action: 'draft' | 'verify' | 'update' }) =>
      action === 'update' ? productApiClient.retryListingUpdate(productId, listingId) : productApiClient.retryListingDraft(productId, listingId, {}),
    onSuccess: (updated, { listingId, action }) => {
      queryClient.setQueryData(['products', updated.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
      if (action === 'verify') {
        void listingDetails?.get(listingId)?.refetch()
        const listing = updated.externalListings.find(({ id }) => id === listingId)
        if (listing?.syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED) {
          toast.add({ type: 'success', title: 'Potwierdzono dane szkicu.' })
        } else {
          toast.add({ type: 'error', title: 'Nie potwierdzono danych szkicu.', description: listing?.lastError ?? undefined })
        }
      }
    },
    onError: (error, { action, productId }) => {
      void queryClient.invalidateQueries({ queryKey: ['products', productId] })
      toast.add({
        type: 'error', title: action === 'verify' ? 'Nie udało się sprawdzić szkicu.' : 'Nie udało się ponowić operacji.', description: error.message,
      })
    },
    retry: false,
  })
  const accountsQuery = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: canPrepareOffer,
    retry: false,
  })
  const linkedAccountIds = new Set(listings.map((listing) => listing.integrationId))
  const accountsWithoutOffers = canPrepareOffer
    ? accountsQuery.data?.filter((account) => account.isEnabled && !linkedAccountIds.has(account.id)) ?? []
    : []
  const groupsByAccount = new Map<string, MarketplaceListingsMergeGroup>()
  if (canManageListings) {
    for (const listing of listings) {
      const details = listingDetails?.get(listing.id)
      if (!listing.integration.isEnabled || !listing.externalId || listing.publicationStatus !== LISTING_PUBLICATION_STATUSES.ACTIVE
        || details?.isFetching || details?.isPaused || mergeOutcomes.has(listing.id)) continue

      const group = groupsByAccount.get(listing.integrationId)
      if (group) group.listings.push(listing)
      else groupsByAccount.set(listing.integrationId, {
        integrationId: listing.integrationId, accountName: listing.integration.name, channel: listing.channel, listings: [listing],
      })
    }
  }
  const mergeGroups = [...groupsByAccount.values()].filter((group) => group.listings.length > 1)
  const channels = Object.values(MARKETPLACE_INTEGRATION_CHANNELS).filter((channel) =>
    listings.some((listing) => listing.channel === channel) || accountsWithoutOffers.some((account) => account.channel === channel),
  )

  function openMerge(group: MarketplaceListingsMergeGroup) {
    setShowMergeNotice(false)
    setMergeGroup(group)
  }

  function completeMerge(outcomes: MarketplaceListingMergeOutcome[]) {
    setMergeOutcomes((previous) => {
      const next = new Map(previous)
      for (const { listingId, status } of outcomes) {
        if (status !== 'failed') next.set(listingId, status)
      }
      return next
    })
  }

  function getListingState(listing: ProductExternalListing) {
    const details = listingDetails?.get(listing.id)
    const canOpenDetails = canReadListings && Boolean(listing.externalId)
    const failed = listing.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED
    const verifyDraft = listing.canVerifyDraft && PRODUCT_PUBLICATION_CHANNELS.has(listing.channel)
    const canCorrect = canManageListings && product?.isLegacy === false && listing.integration.isEnabled
    const canRetry = canCorrect && (listing.canRetryUpdate || verifyDraft || listing.canRetryPending)
    const canResolve = canCorrect && failed && PRODUCT_PUBLICATION_CHANNELS.has(listing.channel)
    const awaitingDeactivation = listing.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE && mergeOutcomes.get(listing.id) === 'accepted'
    const savedError = listing.lastError?.trim()
    const shownMessages = new Set([savedError, ...(savedError?.split('\n').map((line) => line.trim()) ?? [])])
    const messages = details?.isSuccess && !details.isFetching ? details.data.messages.filter(({ message }) => {
      const text = message.trim()
      if (shownMessages.has(text)) return false
      shownMessages.add(text)
      return true
    }) : []
    const status = !listing.integration.isEnabled || details?.isFetching || details?.isPaused ? LISTING_PUBLICATION_STATUSES.UNKNOWN : listing.publicationStatus
    const pending = listing.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING
    const readError = !details?.isFetching ? details?.error : null
    const hasError = Boolean(failed || savedError || readError || messages.some(({ type }) => type === 'error'))
    let issueLabel: string | undefined
    if (failed) {
      issueLabel = listing.canRetryUpdate ? 'Błąd aktualizacji oferty' : verifyDraft ? 'Błąd potwierdzenia szkicu'
        : !listing.externalId ? 'Błąd utworzenia szkicu' : 'Błąd synchronizacji'
    } else if (savedError) issueLabel = 'Błąd oferty'
    else if (readError) issueLabel = 'Nie udało się odświeżyć oferty'
    else if (messages.length) issueLabel = hasError ? 'Błąd zgłoszony przez integrację' : 'Ostrzeżenie integracji'
    let statusLabel: string | undefined
    if (!listing.integration.isEnabled) statusLabel = 'Konto wyłączone'
    else if (details?.isFetching) statusLabel = 'Sprawdzanie…'
    else if (details?.isPaused) statusLabel = 'Oczekiwanie na połączenie'
    else if (details?.isError) statusLabel = 'Status niepotwierdzony'
    else if (awaitingDeactivation) statusLabel = 'Zlecono dezaktywację'

    return { details, canOpenDetails, failed, verifyDraft, canRetry, canResolve, messages, status, pending, readError, hasError, issueLabel, statusLabel }
  }

  return {
    accountsQuery, accountsWithoutOffers, channels, canPrepareOffer, canManageListings,
    mergeGroups, mergeGroup, setMergeGroup, openMerge, showMergeNotice, setShowMergeNotice, completeMerge,
    getListingState, retryListing, syncing, correctionBlocked,
  }
}
