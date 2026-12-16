import { useQuery } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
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
    const editable = sameRules && accountFields.every((accountField) => accountField?.editable)
      && (field.type !== 'dictionary' || dictionary.length > 0)
    if (!editable && accountFields.some((accountField) => accountField?.editable)) {
      warnings.add('Niektóre pola mają inne opcje na różnych kontach. Odznacz „Ustaw kategorię i parametry tylko raz”, żeby wypełnić je osobno.')
    }
    return { ...field, required: accountFields.some((accountField) => accountField?.required), dictionary, editable }
  })

  return { parameters, warnings: [...warnings] }
}

export function useProductCreateListingParameters(integrations: MarketplaceIntegrationListItem[], categoryId: string | undefined, active: boolean) {
  const integrationIds = integrations.map(({ id }) => id)
  return useQuery({
    queryKey: ['marketplace-listing-creation', integrationIds, 'parameters', categoryId],
    queryFn: async ({ signal }) => {
      if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
      const results = await Promise.all(integrationIds.map((id) =>
        marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal),
      ))
      return results.length === 1 ? results[0] : getSharedParameters(results)
    },
    enabled: active && integrationIds.length > 0 && Boolean(categoryId),
    staleTime: 5 * 60_000,
    retry: false,
  })
}
