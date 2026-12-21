import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import type { Product, ProductFitment } from '@/types/products/product.types'
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types'
import { MARKETPLACE_INTEGRATION_CHANNELS as CHANNELS, type MarketplaceIntegrationChannel } from '@/constants/marketplaceIntegrations'

export function hasPendingProductOperations(product: Product) {
  return product.deletionStatus === 'PENDING' || product.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.PENDING
    || product.externalListings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
}

export function supportsProductPublication(channel: MarketplaceIntegrationChannel) {
  return channel === CHANNELS.ALLEGRO || channel === CHANNELS.ERLI || channel === CHANNELS.EMAG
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

export function formatFitment(fitment: ProductFitment) {
  const generation = fitment.carGeneration
  const model = fitment.carModel ?? generation?.carModel
  const brand = fitment.carBrand ?? model?.carBrand
  return [brand?.name, model?.name, generation ? `${generation.startProduction}–${generation.endProduction ?? 'obecnie'}` : null].filter(Boolean).join(' ')
}
