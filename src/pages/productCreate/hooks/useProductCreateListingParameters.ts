import { useInfiniteQuery, useQueries, useQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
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
    const accountDictionaries = accountFields.filter((accountField) => accountField !== field).map((accountField) =>
      new Map(accountField?.dictionary.map((choice) => [choice.id, choice])),
    )
    const dictionary = field.dictionary.filter((choice) => accountDictionaries.every((choices) => {
      const item = choices.get(choice.id)
      return item && ((!item.dependsOnValueIds?.length && !choice.dependsOnValueIds?.length)
        || JSON.stringify([...(item.dependsOnValueIds ?? [])].sort()) === JSON.stringify([...(choice.dependsOnValueIds ?? [])].sort()))
    }))
    const availableOnAllAccounts = accountFields.every((accountField) => accountField?.editable)
    const hasMoreValues = accountFields.some((accountField) => accountField?.hasMoreValues)
    const editable = sameRules && availableOnAllAccounts
      && (field.type !== 'dictionary' || dictionary.length > 0 || hasMoreValues)
    if (!availableOnAllAccounts && accountFields.some((accountField) => accountField?.editable)) {
      warnings.add('Niektóre parametry są dostępne do uzupełnienia tylko na części kont. Odznacz „Ustaw kategorię i parametry tylko raz”, żeby wypełnić je osobno.')
    }
    if (availableOnAllAccounts && !dictionary.length && !hasMoreValues
      && accountFields.some((accountField) => accountField?.hasMoreValues === false)) {
      warnings.add('Niektóre parametry eMAG nie mają wspólnych wartości dla tych kont. Odznacz „Ustaw kategorię i parametry tylko raz”, żeby wypełnić je osobno.')
    }
    return { ...field, required: accountFields.some((accountField) => accountField?.required), dictionary, editable, hasMoreValues }
  })

  return { parameters, warnings: [...warnings] }
}

interface ListingParameterPage {
  page: number
  accounts: { id: string; data: MarketplaceListingSetupParameters }[]
}

function productCreateListingParametersKey(integrationIds: string[], categoryId: string | undefined) {
  return ['marketplace-listing-creation', integrationIds, 'parameters', categoryId]
}

function mergeParameterPages(data: InfiniteData<ListingParameterPage> | undefined) {
  if (!data) return undefined

  const firstAccounts = data.pages[0].accounts
  const results = firstAccounts.map(({ id, data: firstPage }) => {
    const fields = new Map(firstPage.parameters.map((field) => [field.id, {
      field,
      dictionary: new Map(field.dictionary.map((choice) => [choice.id, choice])),
    }]))
    for (const page of data.pages.slice(1)) {
      const account = page.accounts.find((account) => account.id === id)
      for (const parameter of account?.data.parameters ?? []) {
        const entry = fields.get(parameter.id)
        if (!entry?.field.hasMoreValues) continue
        let addedValue = false
        for (const choice of parameter.dictionary) {
          if (!entry.dictionary.has(choice.id)) {
            entry.dictionary.set(choice.id, choice)
            addedValue = true
          }
        }
        entry.field = { ...entry.field, hasMoreValues: Boolean(parameter.hasMoreValues && addedValue) }
      }
    }
    return {
      parameters: [...fields.values()].map(({ field, dictionary }) => ({ ...field, dictionary: [...dictionary.values()] })),
      warnings: firstPage.warnings,
    }
  })

  return results.length === 1 ? results[0] : getSharedParameters(results)
}

export function getCachedProductCreateListingParameters(queryClient: QueryClient, integrationIds: string[], categoryId: string) {
  return mergeParameterPages(queryClient.getQueryData<InfiniteData<ListingParameterPage>>(
    productCreateListingParametersKey(integrationIds, categoryId),
  ))
}

export function useProductCreateListingParameters(
  integrations: MarketplaceIntegrationListItem[], categoryId: string | undefined, active: boolean, translate: boolean,
) {
  const integrationIds = integrations.map(({ id }) => id)
  const isEmag = integrations[0]?.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG
  const query = useInfiniteQuery({
    queryKey: productCreateListingParametersKey(integrationIds, categoryId),
    initialPageParam: { page: 1, accountIds: integrationIds },
    queryFn: async ({ signal, pageParam: { page, accountIds } }): Promise<ListingParameterPage> => {
      if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
      const accounts = await Promise.all(accountIds.map(async (id) => ({
        id,
        data: await marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, isEmag ? { valuesPage: page } : undefined),
      })))
      return { page, accounts }
    },
    getNextPageParam: (last, pages) => {
      const accountIds = last.accounts.filter(({ id, data }) => {
        const previous = pages.at(-2)?.accounts.find((account) => account.id === id)
        return data.parameters.some((field) => {
          if (!field.hasMoreValues) return false
          const previousChoices = new Set(previous?.data.parameters.find(({ id }) => id === field.id)?.dictionary.map(({ id }) => id))
          return field.dictionary.some(({ id }) => !previousChoices.has(id))
        })
      }).map(({ id }) => id)
      return accountIds.length ? { page: last.page + 1, accountIds } : undefined
    },
    enabled: active && integrationIds.length > 0 && Boolean(categoryId),
    staleTime: (isEmag ? 15 : 5) * 60_000,
    gcTime: isEmag ? 30 * 60_000 : undefined,
    refetchOnWindowFocus: isEmag ? false : undefined,
    refetchOnMount: isEmag ? false : undefined,
    retry: (failureCount, error) => failureCount < (isEmag ? 1 : 3) && error instanceof ApiError
      && error.status === 502 && !error.code,
  })

  const translationPages = isEmag && translate && categoryId ? query.data?.pages ?? [] : []
  const firstPage = translationPages[0]
  const nameTranslations = useQuery({
    queryKey: [...productCreateListingParametersKey(integrationIds, categoryId), 'translated-names'],
    queryFn: ({ signal }) => {
      if (!categoryId || !firstPage) throw new Error('Najpierw wczytaj parametry kategorii.')
      return Promise.all(firstPage.accounts.map(({ id }) =>
        marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, { valuesPage: 1, translate: 'names' }),
      ))
    },
    enabled: active && Boolean(firstPage),
    staleTime: 15 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const valueTranslations = useQueries({
    queries: translationPages.filter(({ accounts }) =>
      accounts.some(({ data }) => data.parameters.some(({ dictionary }) => dictionary.length > 0)),
    ).map(({ page, accounts }) => ({
      queryKey: [...productCreateListingParametersKey(integrationIds, categoryId), 'translated-values', page],
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
        return Promise.all(accounts.map(({ id }) =>
          marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, { valuesPage: page, translate: 'values' }),
        ))
      },
      enabled: active && (nameTranslations.isSuccess || nameTranslations.isError),
      staleTime: 15 * 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      retry: false,
    })),
  })

  const rawData = useMemo(() => mergeParameterPages(query.data), [query.data])
  let data = rawData
  if (rawData && firstPage) {
    const translatedNames = nameTranslations.data ?? []
    const translatedValues = valueTranslations.flatMap(({ data }) => data ?? [])
    const warnings = new Set([...rawData.warnings, ...[...translatedNames, ...translatedValues].flatMap(({ warnings }) => warnings)])
    if (nameTranslations.isError || valueTranslations.some(({ isError }) => isError)) {
      warnings.add('Nie udało się przetłumaczyć części parametrów eMAG.')
    }
    const names = new Map<string, string>()
    for (const { parameters } of translatedNames) {
      for (const field of parameters) {
        if (!names.has(field.id)) names.set(field.id, field.name)
      }
    }
    const dictionaries = new Map<string, Map<string, string>>()
    for (const { parameters } of translatedValues) {
      for (const field of parameters) {
        const choices = dictionaries.get(field.id) ?? new Map<string, string>()
        for (const choice of field.dictionary) {
          if (!choices.has(choice.id)) choices.set(choice.id, choice.value)
        }
        dictionaries.set(field.id, choices)
      }
    }
    data = {
      parameters: rawData.parameters.map((field) => {
        const choices = dictionaries.get(field.id)
        return {
          ...field,
          name: names.get(field.id) ?? field.name,
          dictionary: choices ? field.dictionary.map((choice) => ({ ...choice, value: choices.get(choice.id) ?? choice.value })) : field.dictionary,
        }
      }),
      warnings: [...warnings],
    }
  }
  return {
    ...query, data,
    translatingNames: Boolean(firstPage) && nameTranslations.isFetching,
    translatingValues: valueTranslations.some(({ isFetching }) => isFetching),
  }
}
