import type { MarketplaceIntegrationChannel } from '@/constants/marketplaceIntegrations'
import type { IntegrationSyncStatus } from '@/constants/integrationSyncStatuses'
import type { ListingPublicationStatus } from '@/constants/listingPublicationStatuses'
import type { ProductSide } from '@/constants/productSides'
import type { CarGeneration, CarModel } from '@/types/vehicles/vehicle.types'
import type { MarketplaceListingCategory, MarketplaceListingParameterValue, MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductFormDetails } from './product.schema'

export interface ProductFitment {
  id: string
  isPrimary: boolean
  carBrand: { id: string; name: string } | null
  carModel: Pick<CarModel, 'id' | 'name' | 'carBrand'> | null
  carGeneration: Omit<CarGeneration, 'createdAt' | 'updatedAt'> | null
}

export interface ProductFormFitment {
  id: string
  model: NonNullable<ProductFitment['carModel']>
  generation: ProductFitment['carGeneration']
}

export interface ProductFormOfferSettings {
  category?: MarketplaceListingCategory
  parameterValues: ReadonlyMap<string, MarketplaceListingParameterValue>
}

export type EmagListingTranslations = Record<'RO' | 'HU' | 'BG', { title: string; description: string }>

export interface ProductFitmentEmagTranslation {
  carModelId: string
  carGenerationId: string | null
  translations: EmagListingTranslations
}

export type ProductCreateInput = Omit<ProductFormDetails, 'photos'> & {
  includePhotosInDescription?: boolean
  bolmaPublication?: ProductBolmaPublication
  productFitments: { carBrandId: string; carModelId: string; carGenerationId: string | null; isPrimary: boolean }[]
  listingCreation?: {
    integrations: ProductListingDraftInput[]
    emagTranslations?: ProductFitmentEmagTranslation[]
  }
}

export type ProductUpdateInput = Omit<ProductCreateInput, 'quantity' | 'productFitments'> & {
  listingChanges?: { listingId: string; input: MarketplaceListingUpdate }[]
  descriptionImagesUrls: string[]
  productFitments?: (Omit<ProductCreateInput['productFitments'][number], 'carBrandId' | 'carModelId'> & {
    id?: string
    carBrandId: string | null
    carModelId: string | null
  })[]
}

export interface ProductBolmaPublication {
  fitments: {
    carModelId: string
    carGenerationId: string | null
    category: { action: 'select'; categoryId: string } | { action: 'create'; branchId: string }
  }[]
}

export type ProductBolmaSelection = { brand: string; model: string; categoryId: string } | { branchId: string }

export interface ProductBolmaCategoryOptions {
  categories: { id: string; label: string }[]
  branches: { id: string; label: string }[]
  matchedCategoryId: string | null
}

export interface ProductListingDraftInput {
  integrationId: string
  categoryId: string
  shippingRateId?: string
  parameters: { id: string; value: MarketplaceListingParameterValue }[]
}

export type ProductListingErrors = Record<string, { original: string | null; polish: string | null }>

export interface MarketplaceListingsMergeGroup {
  integrationId: string
  accountName: string
  channel: ProductExternalListing['channel']
  listings: ProductExternalListing[]
}

export interface ProductExternalListing {
  id: string
  integrationId: string
  fitmentIds: string[]
  integration: { id: string; name: string; isEnabled: boolean }
  canVerifyDraft: boolean
  canRetryPending: boolean
  canRetryUpdate?: boolean
  channel: MarketplaceIntegrationChannel
  externalId: string | null
  externalUrl: string | null
  publicationStatus: ListingPublicationStatus
  lastImportedAt: string | null
  syncStatus: IntegrationSyncStatus
  syncConflicts: string[]
  deferredUntil: string | null
  lastSyncedAt: string | null
  lastError: string | null
}
export interface Product {
  id: string
  isLegacy: boolean
  version: number
  deletionStatus: 'PENDING' | 'FAILED' | null
  deletionError: string | null
  bolmaSyncStatus: IntegrationSyncStatus | null
  bolmaLastError: string | null
  canRetryBolmaUpdate: boolean
  sku: string
  ean: string | null
  oem: string[]
  customName: string | null
  customSummary: string | null
  customDescription: string | null
  internalNote: string | null
  title: string | null
  summary: string | null
  description: string | null
  listingContentError: string | null
  imagesUrls: string[]
  descriptionImagesUrls: string[]
  price: string | null
  priceInListingContent: boolean
  includePhotosInDescription: boolean | null
  bolmaListings: { id: string; externalId: string; categoryId: string; fitmentIds: string[] }[]
  quantity: number | null
  side: ProductSide | null
  weight: string | null
  length: string | null
  width: string | null
  height: string | null
  warehouseLocation: string | null
  warehouse: { id: string; name: string } | null
  listingTemplate: { id: string; name: string } | null
  department: { id: string; name: string; shortcut: string } | null
  producer: { id: string; name: string } | null
  primaryFitment: ProductFitment | null
  productFitments: ProductFitment[]
  externalListings: ProductExternalListing[]
  createdAt: string
  updatedAt: string
}
