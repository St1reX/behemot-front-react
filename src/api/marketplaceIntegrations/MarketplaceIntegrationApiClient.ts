import { apiHttp } from '@/api/http'
import type { ConnectionCheckResponse, MarketplaceIntegration } from '@/types/marketplaceIntegrations/marketplaceIntegration.types'
import type { MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/marketplaceListings.types'
import { readMarketplaceListingsStream } from './marketplaceListingsStream'

export const marketplaceIntegrationApiClient = {
  async synchronizeListings(integrationId: string, onProgress: (progress: MarketplaceListingsSyncProgress) => void, signal?: AbortSignal) {
    const { data } = await apiHttp.post<ReadableStream<Uint8Array>>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/synchronize`, {}, {
      adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false, signal,
      headers: { Accept: 'application/x-ndjson' },
    })
    return readMarketplaceListingsStream(data, onProgress)
  },

  async checkConnection(id: string): Promise<ConnectionCheckResponse> {
    const { data } = await apiHttp.post<ConnectionCheckResponse>(`/marketplace-integrations/${id}/check-status`, undefined, { showErrorToast: false, timeout: 90_000 })
    return data
  },

  async remove(id: string): Promise<void> {
    await apiHttp.delete(`/marketplace-integrations/${id}`, { showErrorToast: false })
  },

  async list(signal?: AbortSignal): Promise<MarketplaceIntegration[]> {
    const { data } = await apiHttp.get<MarketplaceIntegration[]>('/marketplace-integrations', { signal, showErrorToast: false })
    return data
  },
}
