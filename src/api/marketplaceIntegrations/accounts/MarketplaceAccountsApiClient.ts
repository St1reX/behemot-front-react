import { apiHttp } from '@/api/http'
import type {
  ConnectionCheckResponse,
  MarketplaceConfigurationInputByChannel,
  MarketplaceIntegration,
  MarketplaceIntegrationListItem,
  MarketplacePublicationOptions,
} from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplacePublicationDefaults } from '@/types/marketplaceIntegrations/accounts/publicationDefaults.schema'

export const marketplaceAccountsApiClient = {
  async createConfiguration<Channel extends keyof MarketplaceConfigurationInputByChannel>(
    channel: Channel,
    input: MarketplaceConfigurationInputByChannel[Channel],
  ): Promise<MarketplaceIntegration> {
    const { data } = await apiHttp.post<MarketplaceIntegration>(`/marketplace-integrations/${channel}`, input, { showErrorToast: false })
    return data
  },

  async getPublicationOptions(id: string, signal?: AbortSignal): Promise<MarketplacePublicationOptions> {
    const { data } = await apiHttp.get<MarketplacePublicationOptions>(`/marketplace-integrations/${id}/publication-options`, { signal, showErrorToast: false })
    return data
  },

  async getPublicationDefaults(id: string, signal?: AbortSignal): Promise<MarketplacePublicationDefaults> {
    const { data } = await apiHttp.get<MarketplacePublicationDefaults>(`/marketplace-integrations/${id}/publication-defaults`, { signal, showErrorToast: false })
    return data
  },

  async updatePublicationDefaults(id: string, settings: MarketplacePublicationDefaults): Promise<MarketplacePublicationDefaults> {
    const { data } = await apiHttp.patch<MarketplacePublicationDefaults>(`/marketplace-integrations/${id}/publication-defaults`, settings, { showErrorToast: false })
    return data
  },

  async checkConnection(id: string): Promise<ConnectionCheckResponse> {
    const { data } = await apiHttp.post<ConnectionCheckResponse>(`/marketplace-integrations/${id}/check-status`, undefined, { showErrorToast: false, timeout: 90_000 })
    return data
  },

  async remove(id: string): Promise<void> {
    await apiHttp.delete(`/marketplace-integrations/${id}`, { showErrorToast: false })
  },

  async list(signal?: AbortSignal): Promise<MarketplaceIntegrationListItem[]> {
    const { data } = await apiHttp.get<MarketplaceIntegrationListItem[]>('/marketplace-integrations', { signal, showErrorToast: false })
    return data
  },
}
