import { z } from 'zod'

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
