import { apiHttp } from '@/api/http'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { PrestashopConfigurationInput } from '@/types/marketplaceIntegrations/accounts/prestashop/prestashop.schema'

export const prestashopAccountsApiClient = {
  async getTaxRuleGroups(id: string, signal?: AbortSignal): Promise<{ id: string; name: string }[]> {
    const { data } = await apiHttp.get<{ id: string; name: string }[]>(`/marketplace-integrations/${id}/prestashop/tax-rule-groups`, { signal, showErrorToast: false })
    return data
  },

  async createConfiguration(input: PrestashopConfigurationInput): Promise<MarketplaceIntegration> {
    const { data } = await apiHttp.post<MarketplaceIntegration>('/marketplace-integrations/PRESTASHOP', input, { showErrorToast: false })
    return data
  },
}
