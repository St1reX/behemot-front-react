import { z } from 'zod'
import type { ListingPublicationStatus } from '@/constants/listingPublicationStatuses'

export interface MarketplaceListingDetails {
  externalId: string
  title: string
  externalReference: string | null
  publicationStatus: ListingPublicationStatus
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

export interface MarketplaceListingPublication {
  publicationStatus: ListingPublicationStatus | null
  operationId: string | null
  retryAfterMs: number
  error: string | null
}
