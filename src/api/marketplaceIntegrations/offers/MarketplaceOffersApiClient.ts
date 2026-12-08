import { apiHttp } from '@/api/http'
import type { MarketplaceListingDetails, MarketplaceListingPublication, MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'
import { readMarketplaceListingsStream } from './marketplaceListingsStream'

export const marketplaceOffersApiClient = {
  async getListingPublication(integrationId: string, listingId: string, signal?: AbortSignal, operationId?: string): Promise<MarketplaceListingPublication> {
    const { data } = await apiHttp.get<MarketplaceListingPublication>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/publication`, {
      signal, params: { operationId }, showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async setListingPublication(integrationId: string, listingId: string, status: 'ACTIVE' | 'ENDED'): Promise<MarketplaceListingPublication> {
    const { data } = await apiHttp.patch<MarketplaceListingPublication>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/publication`, { status }, {
      showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async getListingDetails(integrationId: string, listingId: string, signal?: AbortSignal): Promise<MarketplaceListingDetails> {
    const { data } = await apiHttp.get<MarketplaceListingDetails>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}`, {
      signal, showErrorToast: false, timeout: 120_000,
    })
    return data
  },
  async synchronizeListings(integrationId: string, onProgress: (progress: MarketplaceListingsSyncProgress) => void, signal?: AbortSignal) {
    const { data } = await apiHttp.post<ReadableStream<Uint8Array>>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/synchronize`, {}, {
      adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false, signal,
      headers: { Accept: 'application/x-ndjson' },
    })
    return readMarketplaceListingsStream(data, onProgress)
  },
}
