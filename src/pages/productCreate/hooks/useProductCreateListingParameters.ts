import { useInfiniteQuery, useQueries, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { ApiError } from '@/api/errors'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingSetupParameters } from '@/types/marketplaceIntegrations/offers/offers.types'

function productCreateListingParametersKey(integrationId: string, categoryId: string | undefined) {
  return ['marketplace-listing-creation', integrationId, 'parameters', categoryId]
}

function mergeParameterPages(data: InfiniteData<MarketplaceListingSetupParameters> | undefined) {
  const firstPage = data?.pages[0]
  if (!data || !firstPage) return undefined

  const fields = new Map(firstPage.parameters.map((field) => [field.id, {
    field,
    dictionary: new Map(field.dictionary.map((choice) => [choice.id, choice])),
  }]))
  for (const page of data.pages.slice(1)) {
    for (const parameter of page.parameters) {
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
}

export function getCachedProductCreateListingParameters(queryClient: QueryClient, integrationId: string, categoryId: string) {
  return mergeParameterPages(queryClient.getQueryData<InfiniteData<MarketplaceListingSetupParameters>>(
    productCreateListingParametersKey(integrationId, categoryId),
  ))
}

export function useProductCreateListingParameters(
  integration: MarketplaceIntegrationListItem, categoryId: string | undefined, active: boolean, translate: boolean,
) {
  const queryClient = useQueryClient()
  const { id, channel } = integration
  const isEmag = channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG
  const queryKey = productCreateListingParametersKey(id, categoryId)
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => {
      if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
      return marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, isEmag ? { valuesPage: pageParam } : undefined)
    },
    getNextPageParam: (last, pages, page) => {
      if (!isEmag) return undefined
      const previous = pages.at(-2)
      const hasMoreValues = last.parameters.some((field) => {
        if (!field.hasMoreValues) return false
        const previousChoices = new Set(previous?.parameters.find(({ id }) => id === field.id)?.dictionary.map(({ id }) => id))
        return field.dictionary.some((choice) => !previousChoices.has(choice.id))
      })
      return hasMoreValues ? page + 1 : undefined
    },
    enabled: active && Boolean(categoryId),
    staleTime: (isEmag ? 15 : 5) * 60_000,
    gcTime: isEmag ? 30 * 60_000 : undefined,
    refetchOnWindowFocus: isEmag ? false : undefined,
    refetchOnMount: isEmag ? false : undefined,
    retry: (failureCount, error) => failureCount < (isEmag ? 1 : 3) && error instanceof ApiError
      && error.status === 502 && !error.code,
  })

  const translationEnabled = isEmag && translate && Boolean(categoryId) && Boolean(query.data)
  const nameTranslations = useQuery({
    queryKey: [...queryKey, 'translated-names'],
    queryFn: ({ signal }) => {
      if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
      return marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, { valuesPage: 1, translate: 'names' })
    },
    enabled: active && translationEnabled,
    staleTime: 15 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const rawData = useMemo(() => mergeParameterPages(query.data), [query.data])
  const valueTranslationKey = useMemo(() => [...productCreateListingParametersKey(id, categoryId), 'translated-values'], [id, categoryId])
  const dictionaryPages = useMemo(() => {
    const pages = query.data?.pages
    if (!translationEnabled || !pages || !rawData) return []
    const fields = rawData.parameters.filter(({ editable, dictionary }) => editable && dictionary.length > 0)
    fields.sort((a, b) => Number(b.required) - Number(a.required))
    return fields.flatMap(({ id: parameterId }) => pages.flatMap(({ parameters }, index) =>
      parameters.some(({ id, dictionary }) => id === parameterId && dictionary.length > 0)
        ? [{ parameterId, page: index + 1, key: [...valueTranslationKey, parameterId, index + 1] }] : [],
    ))
  }, [translationEnabled, query.data, rawData, valueTranslationKey])
  const dictionaryStates = dictionaryPages.map(({ key }) => queryClient.getQueryState(key))
  const runningDictionary = dictionaryStates.findIndex((state) => state && state.fetchStatus !== 'idle')
  const nextDictionary = runningDictionary >= 0 ? runningDictionary
    : dictionaryStates.findIndex((state) => !state || state.status === 'pending')
  const valueTranslations = useQueries({
    queries: dictionaryPages.map(({ parameterId, page, key }, index) => ({
      queryKey: key,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        if (!categoryId) throw new Error('Najpierw wybierz kategorię.')
        const { parameters, warnings } = await marketplaceOffersApiClient.getListingCreationParameters(id, categoryId, signal, {
          valuesPage: page, translate: 'values', parameterIds: parameterId,
        })
        return { parameterId, choices: parameters.find(({ id }) => id === parameterId)?.dictionary ?? [], warnings }
      },
      enabled: active && index === nextDictionary,
      staleTime: 15 * 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      retry: false,
    })),
  })

  let data = rawData
  if (rawData && translationEnabled) {
    const names = new Map(nameTranslations.data?.parameters.map(({ id, name }) => [id, name]))
    const dictionaries = new Map<string, Map<string, string>>()
    const warnings = new Set([...rawData.warnings, ...(nameTranslations.data?.warnings ?? [])])
    for (const { data } of valueTranslations) {
      if (!data) continue
      const choices = dictionaries.get(data.parameterId) ?? new Map<string, string>()
      for (const choice of data.choices) choices.set(choice.id, choice.value)
      dictionaries.set(data.parameterId, choices)
      for (const warning of data.warnings) warnings.add(warning)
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
  const translatingDictionaries = new Set(dictionaryPages.flatMap(({ parameterId }, index) =>
    valueTranslations[index].isFetching ? [parameterId] : []))
  const waitingDictionaries = new Set(dictionaryPages.flatMap(({ parameterId }, index) =>
    valueTranslations[index].isPending && !translatingDictionaries.has(parameterId) ? [parameterId] : []))
  return {
    ...query, data,
    translatingNames: translationEnabled && nameTranslations.isFetching,
    translatingDictionaries,
    waitingDictionaries,
    translationFailed: translationEnabled && (nameTranslations.isError || valueTranslations.some(({ isError }) => isError)),
    retryTranslations: () => {
      if (nameTranslations.isError) void nameTranslations.refetch()
      void queryClient.resetQueries({ queryKey: valueTranslationKey, predicate: ({ state }) => state.status === 'error' })
    },
  }
}
