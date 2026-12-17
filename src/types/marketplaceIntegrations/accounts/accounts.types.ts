import type { IntegrationEnvironment, MARKETPLACE_INTEGRATION_CHANNELS, MarketplaceIntegrationChannel, MarketplaceIntegrationStatus } from '@/constants/marketplaceIntegrations'

export interface MarketplaceIntegration {
  id: string
  name: string
  channel: MarketplaceIntegrationChannel
  baseUrl: string | null
  externalAccountId: string | null
  externalUsername: string | null
  environment: IntegrationEnvironment
  market: string | null
  isEnabled: boolean
  status: MarketplaceIntegrationStatus
  accessTokenExpiresAt: string | null
  lastConnectionCheckAt: string | null
  lastSuccessfulSyncAt: string | null
  lastErrorAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ConnectionCheckResponse {
  integration: MarketplaceIntegration
  error: string | null
}

export interface MarketplaceIntegrationListItem extends MarketplaceIntegration {
  publicationDefaultsConfigured: boolean | null
  requiresListingShippingRate: boolean
}

type PublicationOption = { id: string; name: string }

export type MarketplacePublicationOptions =
  | { channel: typeof MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO; options: {
    returnPolicies: PublicationOption[]
    impliedWarranties: PublicationOption[]
  } }
  | { channel: typeof MARKETPLACE_INTEGRATION_CHANNELS.EMAG; options: { id: string; rate: string }[] }
  | { channel: typeof MARKETPLACE_INTEGRATION_CHANNELS.ERLI; options: [] }
  | { channel: typeof MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP; options: PublicationOption[] }
