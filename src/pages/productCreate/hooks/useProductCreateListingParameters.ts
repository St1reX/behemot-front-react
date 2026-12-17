import { useQuery } from '@tanstack/react-query'
import { ApiError } from '@/api/errors'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingSetupParameter, MarketplaceListingSetupParameters } from '@/types/marketplaceIntegrations/offers/offers.types'

function parameterRules(field: MarketplaceListingSetupParameter) {
  const { type, unit, requiredIf, displayedIf, dependsOnParameterId, customValueId, scope, restrictions } = field
  return JSON.stringify([type, unit, requiredIf, displayedIf, dependsOnParameterId, customValueId, scope, restrictions])
}

function getSharedParameters(results: MarketplaceListingSetupParameters[]): MarketplaceListingSetupParameters {
  const fieldsByAccount = results.map(({ parameters }) => new Map(parameters.map((field) => [field.id, field])))
  const allFields = new Map<string, MarketplaceListingSetupParameter>()
  for (const { parameters } of results) {
    for (const field of parameters) {
      if (!allFields.has(field.id)) allFields.set(field.id, field)
    }
  }
  const warnings = new Set(results.flatMap((result) => result.warnings))
  const parameters = [...allFields.values()].map((field) => {
    const accountFields = fieldsByAccount.map((fields) => fields.get(field.id))
    const rules = parameterRules(field)
    const sameRules = accountFields.every((accountField) => accountField && parameterRules(accountField) === rules)
    const dictionary = field.dictionary.filter((choice) => accountFields.every((accountField) =>
      accountField?.dictionary.some((item) => item.id === choice.id
        && JSON.stringify([...(item.dependsOnValueIds ?? [])].sort()) === JSON.stringify([...(choice.dependsOnValueIds ?? [])].sort())),
    ))
    const availableOnAllAccounts = accountFields.every((accountField) => accountField?.editable)
    const editable = sameRules && availableOnAllAccounts
      && (field.type !== 'dictionary' || dictionary.length > 0)
    if (!availableOnAllAccounts && accountFields.some((accountField) => accountField?.editable)) {
      warnings.add('Niektóre parametry są dostępne do uzupełnienia tylko na części kont. Odznacz „Ustaw kategorię i parametry tylko raz”, żeby wypełnić je osobno.')
    }
    return { ...field, required: accountFields.some((accountField) => accountField?.required), dictionary, editable }
  })

  return { parameters, warnings: [...warnings] }
}

export function productCreateListingParametersKey(integrationIds: string[], categoryId: string | undefined) {
  return ['marketplace-listing-creation', integrationIds, 'parameters', categoryId]
}

export function useProductCreateListingParameters(integrations: MarketplaceIntegrationListItem[], categoryId: string | undefined, active: boolean) {
  const integrationIds = integrations.map(({ id }) => id)
  const sharedEmag = integrations.length > 1 && integrations[0].channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG
  return useQuery({
    queryKey: productCreateListingParametersKey(integrationIds, categoryId),
    queryFn: async ({ signal }) => {
      if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
      const results = await Promise.all(integrationIds.map((id) =>
        marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, sharedEmag ? { includeOptional: true } : undefined),
      ))
      if (!sharedEmag) return results.length === 1 ? results[0] : getSharedParameters(results)

      const requiredIds = new Set(results.flatMap(({ parameters }) =>
        parameters.filter(({ required }) => required).map(({ id }) => id),
      ))
      const sharedResults = await Promise.all(results.map(async ({ parameters, warnings }, index) => {
        const relevantFields = parameters.filter(({ id }) => requiredIds.has(id))
        const optionalDictionaryIds = relevantFields.filter(({ required, editable, type }) => !required && editable && type === 'dictionary')
          .map(({ id }) => id)
        if (!optionalDictionaryIds.length) return { parameters: relevantFields, warnings }

        const extra = await marketplaceOffersApiClient.getListingCreationParameters(integrationIds[index], categoryId, signal, {
          parameterIds: optionalDictionaryIds.join(','),
        })
        const extraFields = new Map(extra.parameters.map((field) => [field.id, field]))
        return {
          parameters: relevantFields.map((field) => extraFields.get(field.id) ?? field),
          warnings: [...warnings, ...extra.warnings],
        }
      }))
      return getSharedParameters(sharedResults)
    },
    enabled: active && integrationIds.length > 0 && Boolean(categoryId),
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => failureCount < 3 && error instanceof ApiError
      && error.status === 502 && !error.code,
  })
}
