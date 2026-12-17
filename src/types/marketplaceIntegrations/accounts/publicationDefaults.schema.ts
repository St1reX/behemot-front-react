import { z } from 'zod'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'

const uuid = z.uuid('Podaj poprawny identyfikator UUID.')
const prestashopId = z.string().regex(/^[1-9]\d{0,15}$/, 'Podaj dodatni identyfikator PrestaShop.')
export const erliDispatchTimeSchema = z.strictObject({
  period: z.number().int('Podaj pełną liczbę.').nonnegative('Podaj liczbę większą lub równą zero.'),
  unit: z.enum(['hour', 'day', 'month']),
})
export const emagHandlingTimeDaysSchema = z.number().int('Podaj pełną liczbę dni.')
  .min(0, 'Podaj co najmniej 0 dni.').max(255, 'Podaj maksymalnie 255 dni.').nullish()

export const marketplacePublicationDefaultsSchema = z.discriminatedUnion('channel', [
  z.strictObject({ channel: z.literal(MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO), defaults: z.strictObject({
    shippingRateId: uuid.nullish(),
    returnPolicyId: uuid.nullish(),
    impliedWarrantyId: uuid.nullish(),
    responsibleProducerId: uuid.nullish(),
    safetyInformation: z.string().trim().min(1).max(5000).nullish(),
  }) }),
  z.strictObject({ channel: z.literal(MARKETPLACE_INTEGRATION_CHANNELS.EMAG), defaults: z.strictObject({
    vatId: z.string().regex(/^\d{1,15}$/, 'Podaj numeryczny identyfikator stawki VAT eMAG.').nullish(),
    handlingTimeDays: emagHandlingTimeDaysSchema,
  }) }),
  z.strictObject({ channel: z.literal(MARKETPLACE_INTEGRATION_CHANNELS.ERLI), defaults: z.strictObject({
    dispatchTime: erliDispatchTimeSchema.nullish(),
  }) }),
  z.strictObject({ channel: z.literal(MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP), defaults: z.strictObject({
    languageId: prestashopId.nullish(),
    categoryId: prestashopId.nullish(),
    taxRulesGroupId: prestashopId.nullish(),
  }) }),
])

export type MarketplacePublicationDefaults = z.infer<typeof marketplacePublicationDefaultsSchema>
export type ErliDispatchTime = z.infer<typeof erliDispatchTimeSchema>
