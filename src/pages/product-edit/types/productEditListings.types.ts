import type {
  MarketplaceListingOption, MarketplaceListingParameterValue, MarketplaceListingSetupParameter, MarketplaceListingUpdate,
} from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'

type ProductEditParameter = MarketplaceListingSetupParameter & {
  key: string
  value: MarketplaceListingParameterValue | null
  clearable: boolean
}

export interface ProductEditListingOptions {
  listing: ProductExternalListing
  canEditPrice: boolean
  category: MarketplaceListingOption | null
  categories: MarketplaceListingOption[]
  categoryRestriction?: string
  parameters: ProductEditParameter[]
  warnings: string[]
  buildUpdate: (categoryId: string | undefined, changes: ReadonlyMap<string, MarketplaceListingParameterValue | null>) => MarketplaceListingUpdate
}

export interface ProductEditListingChange {
  listing: ProductExternalListing
  input: MarketplaceListingUpdate
}
