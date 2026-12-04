import { apiHttp } from '@/api/http'
import type { ErliConfigurationInput } from '@/types/marketplaceIntegrations/accounts/erli/erli.schema'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'

export const erliAccountsApiClient = {
  async createConfiguration(input: ErliConfigurationInput): Promise<MarketplaceIntegration> {
    const { data } = await apiHttp.post<MarketplaceIntegration>('/marketplace-integrations/ERLI', input, { showErrorToast: false })
    return data
  },
}
