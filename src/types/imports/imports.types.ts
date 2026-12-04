import { z } from 'zod'

export interface ImportConfiguration {
  id: 'bolma' | 'optima'
  name: string
  engine: string
  isConfigured: boolean
}

export type ImportSource = ImportIntegration['id']

export interface BolmaIntegration extends ImportConfiguration {
  id: 'bolma'
  sslEnabled: boolean
}

export interface ImportStatusResponse {
  status: 'ok' | 'error'
  components: { database: 'ok' | 'error' }
}

export interface OptimaIntegration extends ImportConfiguration {
  id: 'optima'
  priceList: number
  priceType: string
  currency: string
}

export type ImportIntegration = BolmaIntegration | OptimaIntegration

const importCountsSchema = z.object({
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  existing: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  conflict: z.number().int().nonnegative(),
  error: z.number().int().nonnegative(),
})

export const productImportEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('progress'),
    stage: z.enum(['loading', 'vehicles', 'updating', 'reporting']),
    total: z.number().int().nonnegative(),
    processed: z.number().int().nonnegative(),
    counts: importCountsSchema,
  }),
  z.object({
    type: z.literal('complete'),
    importId: z.uuid(),
    total: z.number().int().nonnegative(),
    processed: z.number().int().nonnegative(),
    summary: z.object({
      completed: z.boolean(),
      startedAt: z.string(),
      finishedAt: z.string(),
      counts: importCountsSchema,
      fatalError: z.string().optional(),
    }),
  }),
  z.object({ type: z.literal('heartbeat') }),
  z.object({ type: z.literal('error'), message: z.string() }),
])

export type ProductImportEvent = z.infer<typeof productImportEventSchema>
export type ProductImportProgress = Extract<ProductImportEvent, { type: 'progress' }>
export type ProductImportCompletion = Extract<ProductImportEvent, { type: 'complete' }>
