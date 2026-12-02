import { z } from 'zod'

export interface ImportIntegration {
  id: 'bolma' | 'optima'
  name: string
  engine: string
  isConfigured: boolean
}

export interface BolmaIntegration extends ImportIntegration {
  id: 'bolma'
  sslEnabled: boolean
}

export interface BolmaStatusResponse {
  status: 'ok' | 'error'
  components: { database: 'ok' | 'error' }
}

export interface OptimaIntegration extends ImportIntegration {
  id: 'optima'
  priceList: number
  priceType: string
  currency: string
}

const importCountsSchema = z.object({
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  existing: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  conflict: z.number().int().nonnegative(),
  error: z.number().int().nonnegative(),
})

export const optimaImportEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('progress'),
    stage: z.enum(['loading', 'updating', 'reporting']),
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

export type OptimaImportEvent = z.infer<typeof optimaImportEventSchema>
export type OptimaImportProgress = Extract<OptimaImportEvent, { type: 'progress' }>
export type OptimaImportCompletion = Extract<OptimaImportEvent, { type: 'complete' }>
