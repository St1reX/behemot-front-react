import { apiHttp } from '@/api/http'
import type { MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'
import { readMarketplaceListingsStream } from './marketplaceListingsStream'

export const marketplaceOffersApiClient = {
  async synchronizeListings(integrationId: string, onProgress: (progress: MarketplaceListingsSyncProgress) => void, signal?: AbortSignal) {
    const { data } = await apiHttp.post<ReadableStream<Uint8Array>>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/synchronize`, {}, {
      adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false, signal,
      headers: { Accept: 'application/x-ndjson' },
    })
    return readMarketplaceListingsStream(data, onProgress)
  },
}
