import { apiHttp } from '@/api/http'
import type { EmagConfigurationInput } from '@/types/marketplaceIntegrations/accounts/emag/emag.schema'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'

export const emagAccountsApiClient = {
  async createConfiguration(input: EmagConfigurationInput): Promise<MarketplaceIntegration> {
    const { data } = await apiHttp.post<MarketplaceIntegration>('/marketplace-integrations/EMAG', input, { showErrorToast: false })
    return data
  },
}
