import { z } from 'zod'
import type { LISTING_PUBLICATION_STATUSES, ListingPublicationStatus } from '@/constants/listingPublicationStatuses'

export interface NightlySyncStatus {
  state: 'idle' | 'queued' | 'active' | 'completed' | 'failed'
  timestamp: number | null
}

export interface EmagEndOfLifeResult {
  externalId: string
  alreadyEnded: boolean
}

export interface MarketplaceListingDetails {
  externalId: string
  title: string
  externalReference: string | null
  publicationStatus: ListingPublicationStatus
  emagSaleStatus?: 'PENDING_APPROVAL' | 'DOCUMENTATION_REJECTED' | 'INVALID_PRICE' | 'BLOCKED'
  category: { id: string; name: string | null } | null
  price: { amount: string; currency: string | null; label?: string } | null
  stock: { available: number; unit: string } | null
  images: string[]
  summary: MarketplaceListingDetails['description'] | null
  description: { items: ({ type: 'TEXT'; content: string } | { type: 'IMAGE'; url: string })[] }[]
  parameterGroups: { title: string; parameters: { name: string; values: string[] }[] }[]
  informationGroups: { title: string; fields: { label: string; value: string }[] }[]
  messages: { type: 'error' | 'warning'; message: string }[]
}

export type MarketplaceListingPreview = Pick<MarketplaceListingDetails,
  'title' | 'externalReference' | 'publicationStatus' | 'price' | 'stock' | 'images'>

export interface MarketplaceListingOption {
  id: string
  name: string | null
}

export interface MarketplaceListingImages {
  images: { id: string; url: string }[]
  coverImageId: string | null
}

export interface MarketplaceListingEditOptions extends MarketplaceListingImages {
  title: string
  reference: string
  ean: string
  summary: string
  description: string
  grossPrice: string
  quantity: number | null
  languageId: string | null
  categoryId: string | null
  warnings: string[]
}

export interface MarketplaceListingEditFeatures {
  features: (MarketplaceListingOption & { valueIds: string[]; values: MarketplaceListingOption[] })[]
  unavailableFeatures: string[]
  warnings: string[]
}

export interface MarketplaceListingUpdate {
  title?: string
  reference?: string
  ean?: string
  summary?: string
  description?: string
  grossPrice?: string
  quantity?: number
  coverImageId?: string
  categoryId?: string
  featureValues?: Record<string, string[]>
  allegro?: {
    categoryId?: string
    parametersCategoryId?: string
    description?: MarketplaceListingDetails['description']
    parameters?: AllegroParameterChange[]
  }
  erli?: {
    description?: ErliListingEditOptions['description']
    gallery?: { version: string; urls: string[] }
    parameters?: { categoryId: string; version: string; changes: ErliParameterChange[] }
  }
  emag?: {
    version: string
    contentInPolish?: boolean
    title?: string
    description?: string
    gallery?: string[]
    parameters?: { id: string; tag?: string; values: string[] }[]
  }
}

export interface ErliListingEditOptions {
  title: string
  reference: string
  price: MarketplaceListingDetails['price']
  quantity: number
  description: MarketplaceListingDetails['description'] | string
  images: { url: string; previewUrl: string }[]
  galleryVersion: string
  lockedFields: ('title' | 'reference' | 'grossPrice' | 'quantity' | 'description' | 'gallery' | 'parameters')[]
  archived: boolean
  categoryParameters: {
    category: { id: string; name: string }
    version: string
    fields: ErliListingParameter[]
  } | null
  parameterWarning: string | null
}

export interface EmagListingEditOptions {
  price: { amount: string; currency: string } | null
  quantity: number | null
  documentation: {
    version: string
    title: string
    description: string
    images: string[] | null
    canLoadParameters: boolean
    contentInPolish?: boolean
  } | null
  warnings: string[]
}

export interface EmagListingEditFeatures {
  version: string
  parameters: EmagListingParameter[]
  categoryName: string | null
  warnings: string[]
}

export interface EmagListingParameter {
  id: string
  tag: string | null
  name: string
  required: boolean
  editable: boolean
  values: string[]
  dictionary: string[]
  valueLabels?: Record<string, string>
  allowCustomValues: boolean
  multiple: boolean
  numeric: boolean
}

type ErliParameterValue = { values: string[] } | { valuesIds: string[] } | { rangeValue: { from: string; to: string } }

export interface ErliParameterChange {
  id: string
  value: ErliParameterValue | null
}

export interface ErliListingParameter {
  id: string
  name: string
  type: 'number' | 'range' | 'dictionary' | 'string'
  unit: string | null
  required: boolean
  editable: boolean
  clearable: boolean
  value: ErliParameterValue | null
  displayValue: string
  dictionary: { id: string; value: string }[]
  restrictions: {
    multipleChoices: boolean
    allowedNumberOfValues: number
    maxLength: number
    range: boolean
    min?: number
    max?: number
    precision?: number
  }
}

export interface MarketplaceListingParameterValue {
  values?: string[]
  valuesIds?: string[]
  rangeValue?: { from: string; to: string }
}

export type AllegroParameterValue = MarketplaceListingParameterValue

export interface AllegroParameterChange {
  id: string
  productIndex?: number
  productId?: string
  value: AllegroParameterValue | null
}

export interface AllegroParameterCondition {
  parametersWithValue?: { id: string; oneOfValueIds: string[] }[] | null
  parametersWithoutValue?: { id: string }[] | null
}

export interface AllegroListingParameter {
  id: string
  name: string
  type: string
  required: boolean
  requiredIf: AllegroParameterCondition | null
  displayedIf: AllegroParameterCondition | null
  dependsOnParameterId: string | null
  unit: string | null
  value: AllegroParameterValue | null
  displayValue: string
  editable: boolean
  dictionary: { id: string; value: string; dependsOnValueIds?: string[] | null }[]
  customValueId: string | null
  restrictions: {
    multipleChoices?: boolean
    allowedNumberOfValues?: number
    maxLength?: number
    range?: boolean
  }
}

export interface MarketplaceListingCategory {
  id: string
  name: string
  leaf: boolean
  path?: string
}

export interface MarketplaceListingCategorySearch {
  categories: MarketplaceListingCategory[]
  indexing: boolean
  error: string | null
}

export interface MarketplaceListingSetupParameter extends Pick<AllegroListingParameter,
  'id' | 'name' | 'type' | 'unit' | 'required' | 'dictionary' | 'restrictions' | 'editable'> {
  requiredIf?: AllegroListingParameter['requiredIf']
  displayedIf?: AllegroListingParameter['displayedIf']
  dependsOnParameterId?: string | null
  customValueId?: string | null
  scope?: 'product' | 'offer'
  hasMoreValues?: boolean
}

export interface MarketplaceListingSetupParameters {
  parameters: MarketplaceListingSetupParameter[]
  warnings: string[]
}

export interface AllegroListingEditOptions extends MarketplaceListingImages {
  title: string
  reference: string
  price: { amount: string; currency: string } | null
  quantity: number | null
  category: { id: string; name: string | null }
  categoryOptions: { id: string; name: string | null }[]
  description: MarketplaceListingDetails['description']
  warnings: string[]
  parameterGroups: {
    label: string
    productIndex: number | null
    productId: string | null
    parameters: AllegroListingParameter[]
  }[]
}

const countsSchema = z.object({
  created: z.number().int().nonnegative(),
  existing: z.number().int().nonnegative(),
  missingSku: z.number().int().nonnegative(),
  unmatched: z.number().int().nonnegative(),
  conflict: z.number().int().nonnegative(),
})

const progressFields = {
  processed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative().nullable(),
  counts: countsSchema,
  categories: z.object({
    processed: z.number().int().nonnegative(),
    pages: z.number().int().nonnegative(),
    remainingBranches: z.number().int().nonnegative().optional(),
    reused: z.boolean().optional(),
  }).optional(),
}

export const marketplaceListingsSyncEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('progress'),
    stage: z.enum(['loading', 'linking', 'waiting']),
    message: z.string().optional(),
    ...progressFields,
  }),
  z.object({
    type: z.literal('complete'),
    completed: z.boolean(),
    startedAt: z.string(),
    finishedAt: z.string(),
    issues: z.array(z.object({ externalId: z.string(), sku: z.string().nullable(), message: z.string() })).max(20),
    error: z.string().optional(),
    ...progressFields,
  }),
  z.object({ type: z.literal('heartbeat') }),
  z.object({ type: z.literal('error'), message: z.string() }),
])

type MarketplaceListingsSyncEvent = z.infer<typeof marketplaceListingsSyncEventSchema>
export type MarketplaceListingsSyncProgress = Extract<MarketplaceListingsSyncEvent, { type: 'progress' }>
export type MarketplaceListingsSyncCompletion = Extract<MarketplaceListingsSyncEvent, { type: 'complete' }>

export type MarketplaceListingPublicationTarget =
  typeof LISTING_PUBLICATION_STATUSES.ACTIVE | typeof LISTING_PUBLICATION_STATUSES.ENDED

export interface MarketplaceListingPublication {
  publicationStatus: ListingPublicationStatus | null
  operationId: string | null
  retryAfterMs: number
  error: string | null
}

export interface MarketplaceListingMergeOutcome {
  listingId: string
  status: 'deactivated' | 'accepted' | 'failed'
  error: string | null
}
