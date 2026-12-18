import { useQueries } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { MARKETPLACE_INTEGRATION_CHANNELS as CHANNELS } from '@/constants/marketplaceIntegrations'
import type {
  AllegroListingEditOptions, EmagListingEditFeatures, ErliListingEditOptions, ErliParameterChange,
} from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'
import type { ProductEditListingOptions } from '../types/productEditListings.types'

async function loadOptions(listing: ProductExternalListing, signal: AbortSignal): Promise<ProductEditListingOptions> {
  const { integrationId, id, channel } = listing
  if (channel === CHANNELS.ALLEGRO) {
    const data = await marketplaceOffersApiClient.getListingEditOptions<AllegroListingEditOptions>(integrationId, id, signal)
    const parameters = data.parameterGroups.flatMap(({ productIndex, productId, parameters: fields }) =>
      fields.map((field) => ({
        ...field, key: `${productIndex ?? 'offer'}:${field.id}`, productIndex: productIndex ?? undefined,
        productId: productId ?? undefined, clearable: !field.required,
        editable: field.editable && (productIndex === null || productId !== null),
      })),
    )
    return {
      listing, category: data.category, categories: data.categoryOptions, parameters,
      buildUpdate: (categoryId, changes) => ({
        allegro: categoryId ? { categoryId } : {
          parametersCategoryId: data.category.id,
          parameters: parameters.filter(({ key }) => changes.has(key)).map(({ key, id, productIndex, productId }) =>
            ({ id, productIndex, productId, value: changes.get(key) ?? null })),
        },
      }),
    }
  }
  if (channel === CHANNELS.ERLI) {
    const data = await marketplaceOffersApiClient.getListingEditOptions<ErliListingEditOptions>(integrationId, id, signal)
    const settings = data.categoryParameters
    const parameters = settings && !data.archived && !data.lockedFields.includes('parameters')
      ? settings.fields.filter(({ editable }) => editable).map((field) => ({ ...field, key: field.id }))
      : []
    return {
      listing, category: settings?.category ?? null, categories: [], parameters,
      buildUpdate: (_, changes) => settings ? {
        erli: { parameters: {
          categoryId: settings.category.id, version: settings.version,
          changes: parameters.filter(({ key }) => changes.has(key)).map(({ key, id }): ErliParameterChange => {
            const value = changes.get(key)
            return { id, value: value?.rangeValue ? { rangeValue: value.rangeValue }
              : value?.valuesIds ? { valuesIds: value.valuesIds } : value?.values ? { values: value.values } : null }
          }),
        } },
      } : {},
    }
  }
  if (channel === CHANNELS.EMAG) {
    const [data, details] = await Promise.all([
      marketplaceOffersApiClient.getListingEditFeatures<EmagListingEditFeatures>(integrationId, id, signal),
      marketplaceOffersApiClient.getListingDetails(integrationId, id, signal),
    ])
    const parameters = data.parameters.filter(({ editable }) => editable).map((field) => ({
      ...field, key: JSON.stringify([field.id, field.tag]), unit: null,
      type: field.allowCustomValues ? field.numeric ? 'float' : 'string' : 'dictionary',
      restrictions: { multipleChoices: field.multiple, maxLength: 255 },
      dictionary: field.dictionary.map((id) => ({ id, value: field.valueLabels?.[id] ?? id })),
      value: field.allowCustomValues ? { values: field.values } : { valuesIds: field.values },
      clearable: false,
    }))
    return {
      listing,
      category: details.category && { ...details.category, name: data.categoryName ?? details.category.name },
      categories: [], parameters,
      buildUpdate: (_, changes) => ({
        emag: { version: data.version, parameters: parameters.filter(({ key }) => changes.has(key)).map(({ id, key, tag }) => {
          const value = changes.get(key)
          return { id, tag: tag ?? undefined, values: value?.valuesIds ?? value?.values ?? [] }
        }) },
      }),
    }
  }

  const [data, features] = await Promise.all([
    marketplaceOffersApiClient.getListingEditOptions(integrationId, id, signal),
    marketplaceOffersApiClient.getListingEditFeatures(integrationId, id, signal),
  ])
  const categories = await marketplaceOffersApiClient.getListingEditCategories(integrationId, id, data.languageId ?? undefined, signal)
  const parameters = features.features.map((field) => ({
    id: field.id, key: field.id, name: field.name ?? field.id, unit: null,
    type: 'dictionary', restrictions: {}, editable: true, required: false, clearable: true,
    dictionary: field.values.map(({ id, name }) => ({ id, value: name ?? id })),
    value: { valuesIds: field.valueIds },
  }))
  return {
    listing, category: categories.find(({ id }) => id === data.categoryId) ?? (data.categoryId ? { id: data.categoryId, name: null } : null),
    categories, parameters,
    buildUpdate: (categoryId, changes) => ({
      ...(categoryId ? { categoryId } : {}),
      ...(changes.size ? { featureValues: Object.fromEntries([...changes].map(([id, value]) => [id, value?.valuesIds ?? []])) } : {}),
    }),
  }
}

export function useProductEditListings(listings: ProductExternalListing[], active: boolean) {
  return useQueries({ queries: listings.map((listing) => ({
    queryKey: ['product-edit-listing', listing.integrationId, listing.id],
    queryFn: ({ signal }: { signal: AbortSignal }) => loadOptions(listing, signal),
    enabled: active,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })) })
}
