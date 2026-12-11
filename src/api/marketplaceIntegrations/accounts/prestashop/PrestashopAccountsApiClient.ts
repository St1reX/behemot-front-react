import { apiHttp } from '@/api/http'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { PrestashopConfigurationInput } from '@/types/marketplaceIntegrations/accounts/prestashop/prestashop.schema'

export const prestashopAccountsApiClient = {
  async createConfiguration(input: PrestashopConfigurationInput): Promise<MarketplaceIntegration> {
    const { data } = await apiHttp.post<MarketplaceIntegration>('/marketplace-integrations/PRESTASHOP', input, { showErrorToast: false })
    return data
  },
}
