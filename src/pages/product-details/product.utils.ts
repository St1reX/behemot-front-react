import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { Product, ProductExternalListing, ProductFitment } from '@/types/products/product.types'
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types'

export function hasPendingProductOperations(product: Product) {
  return product.deletionStatus === 'PENDING' || product.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.PENDING
    || product.externalListings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
}

export function getListingActivationError(listing: ProductExternalListing, status = listing.publicationStatus) {
  if (!listing.integration.isEnabled) return 'Włącz konto integracji, aby aktywować ofertę.'
  if (!listing.externalId) return listing.lastError || 'Oferta wymaga utworzenia szkicu przed publikacją.'
  if (listing.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING) return 'Poczekaj na zakończenie synchronizacji tej oferty.'
  if (listing.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED || listing.lastError) {
    return listing.lastError || 'Popraw błąd synchronizacji tej oferty przed publikacją.'
  }
  if (status === LISTING_PUBLICATION_STATUSES.ENDED && listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI) {
    return 'Zarchiwizowanej oferty ERLI nie można aktywować.'
  }
  if (status !== LISTING_PUBLICATION_STATUSES.INACTIVE && status !== LISTING_PUBLICATION_STATUSES.ENDED) {
    return 'Aktualny status oferty nie pozwala na aktywację.'
  }
  return null
}

export function formatPrice(price: string | number | null) {
  if (price === null) return 'Nie podano'
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(Number(price))
}

export function formatMarketplaceListingPrice(price: NonNullable<MarketplaceListingDetails['price']>) {
  if (price.currency && /^[a-z]{3}$/i.test(price.currency)) {
    return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: price.currency }).format(Number(price.amount))
  }
  const amount = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(Number(price.amount))
  return `${amount} ${price.currency || '(waluta sklepu)'}`
}

export function getFitmentLabels(fitment: ProductFitment) {
  const generation = fitment.carGeneration
  const model = fitment.carModel ?? generation?.carModel
  const brand = fitment.carBrand ?? model?.carBrand
  return {
    vehicle: [brand?.name, model?.name].filter(Boolean).join(' '),
    years: generation ? `${generation.startProduction}–${generation.endProduction ?? 'obecnie'}` : null,
  }
}

export function formatFitment(fitment: ProductFitment) {
  const { vehicle, years } = getFitmentLabels(fitment)
  return [vehicle, years].filter(Boolean).join(' ')
}

export function groupListingsByFitment(product: Product, listings: ProductExternalListing[]) {
  const sections: { id: string; label: string; primary: boolean; offers: ProductExternalListing[] }[] = []
  const byFitment = new Map<string, ProductExternalListing[]>()
  for (const fitment of product.productFitments) {
    const offers: ProductExternalListing[] = []
    byFitment.set(fitment.id, offers)
    sections.push({ id: fitment.id, label: formatFitment(fitment) || 'Dopasowanie bez nazwy', primary: fitment.isPrimary, offers })
  }
  sections.sort((a, b) => Number(b.primary) - Number(a.primary))
  const shared: ProductExternalListing[] = []
  const unassigned: ProductExternalListing[] = []
  for (const listing of listings) {
    const offers = listing.fitmentIds.length > 1 ? shared : byFitment.get(listing.fitmentIds[0]) ?? unassigned
    offers.push(listing)
  }
  sections.push(
    { id: 'shared', label: 'Oferty dla wielu dopasowań', primary: false, offers: shared },
    { id: 'unassigned', label: 'Oferty bez dopasowania', primary: false, offers: unassigned },
  )
  return sections
}
