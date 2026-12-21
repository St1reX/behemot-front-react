import { useQueries } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS as CHANNELS, PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type {
  AllegroListingEditOptions, EmagListingEditFeatures, EmagListingEditOptions, ErliListingEditOptions, ErliParameterChange,
} from '@/types/marketplaceIntegrations/offers/offers.types'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { ProductExternalListing, ProductFormOfferSettings } from '@/types/products/product.types'
import type { ProductEditListingOptions } from '../types/productEditListings.types'

async function loadOptions(listing: ProductExternalListing, signal: AbortSignal): Promise<ProductEditListingOptions> {
  const { integrationId, id, channel } = listing
  if (channel === CHANNELS.ALLEGRO) {
    const data = await marketplaceOffersApiClient.getListingEditOptions<AllegroListingEditOptions>(integrationId, id, signal)
    const hasUnlinkedProduct = data.parameterGroups.some(({ productIndex, productId }) => productIndex !== null && productId === null)
    const parameters = data.parameterGroups.flatMap(({ productIndex, productId, parameters: fields }) =>
      fields.map((field) => ({
        ...field, key: `${productIndex ?? 'offer'}:${field.id}`, productIndex: productIndex ?? undefined,
        productId: productId ?? undefined, clearable: !field.required,
        editable: field.editable && (productIndex === null || !hasUnlinkedProduct),
      })),
    )
    return {
      listing, canEditPrice: data.price?.currency === 'PLN', category: data.category, categories: data.categoryOptions, parameters,
      warnings: hasUnlinkedProduct
        ? [...data.warnings, 'Edycja parametrów produktu wymaga powiązania każdej pozycji zestawu z Katalogiem Allegro.']
        : data.warnings,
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
    const restriction = data.archived ? 'Oferta jest zarchiwizowana w ERLI.'
      : data.lockedFields.includes('parameters') ? 'ERLI zablokowało zmianę parametrów tej oferty.' : null
    const parameters = settings?.fields.map((field) => ({ ...field, key: field.id, editable: field.editable && !restriction })) ?? []
    return {
      listing, canEditPrice: !data.archived && !data.lockedFields.includes('grossPrice') && data.price?.currency === 'PLN',
      category: settings?.category ?? null, categories: [], parameters,
      categoryRestriction: 'Zmiana kategorii przez integrację ERLI jest niedostępna.',
      warnings: [restriction, data.parameterWarning].filter((message): message is string => Boolean(message)),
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
    const options = await marketplaceOffersApiClient.getListingEditOptions<EmagListingEditOptions>(integrationId, id, signal)
    const canEditPrice = options.price?.currency === 'PLN'
    if (!options.documentation?.canLoadParameters) {
      return {
        listing, canEditPrice, category: null, categories: [], parameters: [],
        categoryRestriction: 'Parametry eMAG są niedostępne do edycji.',
        warnings: options.warnings, buildUpdate: () => ({}),
      }
    }
    const [data, details] = await Promise.all([
      marketplaceOffersApiClient.getListingEditFeatures<EmagListingEditFeatures>(integrationId, id, signal),
      marketplaceOffersApiClient.getListingDetails(integrationId, id, signal),
    ])
    const parameters = data.parameters.map((field) => ({
      ...field, key: JSON.stringify([field.id, field.tag]), unit: null,
      type: field.allowCustomValues ? field.numeric ? 'float' : 'string' : 'dictionary',
      restrictions: { multipleChoices: field.multiple, maxLength: 255 },
      dictionary: field.dictionary.map((id) => ({ id, value: field.valueLabels?.[id] ?? id })),
      value: field.allowCustomValues ? { values: field.values } : { valuesIds: field.values },
      clearable: false,
    }))
    return {
      listing, canEditPrice,
      category: details.category && { ...details.category, name: data.categoryName ?? details.category.name },
      categories: [], parameters,
      categoryRestriction: 'Zmiana kategorii przez integrację eMAG jest niedostępna.',
      warnings: [...options.warnings, ...data.warnings],
      buildUpdate: (_, changes) => ({
        emag: { version: data.version, parameters: parameters.filter(({ key }) => changes.has(key)).map(({ id, key, tag }) => {
          const value = changes.get(key)
          return { id, tag: tag ?? undefined, values: value?.valuesIds ?? value?.values ?? [] }
        }) },
      }),
    }
  }

  throw new Error('Edycja ustawień ofert tego kanału jest niedostępna w edycji produktu.')
}

export function useProductEditListings(listings: ProductExternalListing[]) {
  return useQueries({ queries: listings.map((listing) => ({
    queryKey: ['product-edit-listing', listing.integrationId, listing.id],
    queryFn: ({ signal }: { signal: AbortSignal }) => loadOptions(listing, signal),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })) })
}

export function useProductEditAccounts(
  externalListings: ProductExternalListing[], canEditOffers: boolean, integrations: MarketplaceIntegrationListItem[],
) {
  const linked = externalListings.filter(({ externalId }) => externalId)
  const listings = canEditOffers ? linked.filter(({ integration, channel, syncStatus }) =>
    integration.isEnabled && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING && PRODUCT_PUBLICATION_CHANNELS.has(channel)) : []
  const listingOptions = useProductEditListings(listings)
  const contentLocked = linked.length !== listings.length
  const priceLocked = contentLocked || listingOptions.some(({ data, isError }, index) =>
    !data?.canEditPrice && !(isError && listings[index].syncStatus === INTEGRATION_SYNC_STATUSES.FAILED))
  const accounts = new Map<string, { listing: ProductExternalListing; query: (typeof listingOptions)[number] }[]>()
  listings.forEach((listing, index) => {
    const entry = { listing, query: listingOptions[index] }
    const account = accounts.get(listing.integrationId)
    if (account) account.push(entry)
    else accounts.set(listing.integrationId, [entry])
  })

  const defaults = new Map<string, ProductFormOfferSettings>()
  for (const { id } of integrations) {
    const offers = accounts.get(id)?.map(({ query }) => query.data) ?? []
    const first = offers[0]
    if (!first?.category || !offers.every((offer) => offer?.category?.id === first.category?.id)) continue
    const category = first.category
    const parameterValues = new Map(first.parameters.flatMap(({ key, id, value }) => {
      if (!value || !offers.every((offer) => JSON.stringify(offer?.parameters.find((field) => field.key === key)?.value) === JSON.stringify(value))) return []
      return [[id, value] as const]
    }))
    defaults.set(id, { category: { id: category.id, name: category.name ?? category.id, leaf: true }, parameterValues })
  }

  const listingAccounts = [...accounts].map(([accountId, entries]) => {
    const { integration, channel } = entries[0].listing
    const pending = entries.some(({ query }) => query.isPending)
    const failures = entries.filter(({ query }) => query.isError && !query.data)
    const groups = new Map<string, ProductEditListingOptions[]>()
    for (const { query: { data } } of entries) {
      if (!data) continue
      const key = JSON.stringify([accountId, data.category?.id ?? null, data.category ? null : data.listing.id])
      const group = groups.get(key)
      if (group) group.push(data)
      else groups.set(key, [data])
    }
    return { accountId, integration, channel, pending, failures, groups }
  })
  return {
    accounts: listingAccounts, defaults, contentLocked, priceLocked,
    hasLinkedOffers: linked.length > 0, listingPending: listingOptions.some(({ isPending }) => isPending),
  }
}
