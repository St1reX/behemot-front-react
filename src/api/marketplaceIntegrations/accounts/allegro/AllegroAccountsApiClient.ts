import { apiHttp } from '@/api/http'
import type { AllegroAuthorizationInput } from '@/types/marketplaceIntegrations/accounts/allegro/allegro.schema'

type AllegroPublicationOption = { id: string; name: string }

export const allegroAccountsApiClient = {
  async getPublicationOptions(accountId: string, signal?: AbortSignal) {
    const { data } = await apiHttp.get<{
      returnPolicies: AllegroPublicationOption[]
      impliedWarranties: AllegroPublicationOption[]
    }>(`/marketplace-integrations/${accountId}/allegro/publication-options`, { signal, showErrorToast: false })
    return data
  },

  async getConfiguration(signal?: AbortSignal) {
    const { data } = await apiHttp.get<{ callbackUrl: string }>('/marketplace-integrations/allegro/configuration', { signal, showErrorToast: false })
    return data
  },

  async authorize(input: AllegroAuthorizationInput) {
    const { data } = await apiHttp.post<{ authorizationUrl: string }>('/marketplace-integrations/allegro/authorize', input, { showErrorToast: false })
    return data
  },
}
