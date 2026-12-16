import { apiHttp } from '@/api/http'
import { ApiError } from '@/api/errors'
import { createMultipartFormData } from '@/api/files/multipart'
import { readNdjsonStream } from '@/api/streams/readNdjsonStream'
import { marketplaceListingCategorySearchEventSchema } from '@/types/marketplaceIntegrations/offers/offers.types'
import type {
  MarketplaceListingCategory, MarketplaceListingCategorySearch, MarketplaceListingDetails, MarketplaceListingEditFeatures, MarketplaceListingEditOptions,
  MarketplaceListingImages, MarketplaceListingMergeOutcome, MarketplaceListingOption, MarketplaceListingPreview,
  MarketplaceListingPublication, MarketplaceListingPublicationTarget, MarketplaceListingSetupParameters, MarketplaceListingUpdate,
  MarketplaceListingsSyncProgress,
} from '@/types/marketplaceIntegrations/offers/offers.types'
import { readMarketplaceListingsStream } from './marketplaceListingsStream'

export const marketplaceOffersApiClient = {
  async searchListingCreationCategories(integrationId: string,
    params: { search?: string; parentId?: string; root?: boolean; retry?: boolean },
    onSnapshot: (snapshot: MarketplaceListingCategorySearch) => void, signal: AbortSignal) {
    const { data } = await apiHttp.get<ReadableStream<Uint8Array>>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/listing-options/categories/search`,
      {
        params, signal, adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false,
        headers: { Accept: 'application/x-ndjson' },
      },
    )
    let categories: MarketplaceListingCategory[] = []
    let complete = false
    await readNdjsonStream(data, (message) => {
      const event = marketplaceListingCategorySearchEventSchema.safeParse(message)
      if (!event.success) throw new ApiError('Serwer zwrócił nieprawidłowe dane katalogu kategorii.')
      if (event.data.type === 'category') categories.push(event.data.category)
      if (event.data.type === 'snapshot') {
        const { indexing, error } = event.data
        onSnapshot({ categories, indexing, error })
        categories = []
        complete = !indexing
      }
    })
    if (!complete) throw new ApiError('Połączenie przerwano w trakcie pobierania kategorii.')
  },
  async getListingCreationParameters(integrationId: string, categoryId: string, signal?: AbortSignal) {
    const { data } = await apiHttp.get<MarketplaceListingSetupParameters>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/listing-options/categories/${encodeURIComponent(categoryId)}/parameters`,
      { signal, showErrorToast: false, timeout: 30_000 },
    )
    return data
  },
  async getListingShippingRates(integrationId: string, signal?: AbortSignal) {
    const { data } = await apiHttp.get<{ id: string; name: string }[]>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/listing-options/shipping-rates`,
      { signal, showErrorToast: false, timeout: 30_000 },
    )
    return data
  },
  async mergeListings(integrationId: string, productId: string, keepListingId: string, deactivateListingIds: string[]) {
    const { data } = await apiHttp.post<{ outcomes: MarketplaceListingMergeOutcome[] }>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/products/${encodeURIComponent(productId)}/listings/merge`,
      { keepListingId, deactivateListingIds },
      { showErrorToast: false, timeout: 0 },
    )
    return data
  },
  async getListingPublication(integrationId: string, listingId: string, signal?: AbortSignal, operationId?: string): Promise<MarketplaceListingPublication> {
    const { data } = await apiHttp.get<MarketplaceListingPublication>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/publication`, {
      signal, params: { operationId }, showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async setListingPublication(integrationId: string, listingId: string, status: MarketplaceListingPublicationTarget): Promise<MarketplaceListingPublication> {
    const { data } = await apiHttp.patch<MarketplaceListingPublication>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/publication`, { status }, {
      showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async getListingDetails(integrationId: string, listingId: string, signal?: AbortSignal): Promise<MarketplaceListingDetails> {
    const { data } = await apiHttp.get<MarketplaceListingDetails>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}`, {
      signal, showErrorToast: false, timeout: 120_000,
    })
    return data
  },
  async getListingPreview(integrationId: string, listingId: string, signal?: AbortSignal): Promise<MarketplaceListingPreview> {
    const { data } = await apiHttp.get<MarketplaceListingPreview>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/preview`, {
      signal, showErrorToast: false,
    })
    return data
  },
  async getListingEditOptions<Options = MarketplaceListingEditOptions>(integrationId: string, listingId: string, signal?: AbortSignal): Promise<Options> {
    const { data } = await apiHttp.get<Options>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/edit-options`, {
      signal, showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async getListingEditCategories(integrationId: string, listingId: string, languageId?: string, signal?: AbortSignal): Promise<MarketplaceListingOption[]> {
    const { data } = await apiHttp.get<MarketplaceListingOption[]>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/edit-options/categories`, {
      signal, params: { languageId }, showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async getListingEditFeatures<Features = MarketplaceListingEditFeatures>(integrationId: string, listingId: string, signal?: AbortSignal): Promise<Features> {
    const { data } = await apiHttp.get<Features>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/edit-options/features`, {
      signal, showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async updateListing(integrationId: string, listingId: string, input: MarketplaceListingUpdate): Promise<MarketplaceListingDetails> {
    const { data } = await apiHttp.patch<MarketplaceListingDetails>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}`, input, {
      showErrorToast: false, timeout: 120_000,
    })
    return data
  },
  async addListingImage(integrationId: string, listingId: string, image: File): Promise<MarketplaceListingImages> {
    const body = createMultipartFormData({ image })
    const { data } = await apiHttp.post<MarketplaceListingImages>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/images`, body, {
      showErrorToast: false, timeout: 60_000,
    })
    return data
  },
  async deleteListingImage(integrationId: string, listingId: string, imageId: string): Promise<void> {
    await apiHttp.delete(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(imageId)}`, {
      showErrorToast: false, timeout: 60_000,
    })
  },
  async synchronizeListings(integrationId: string, onProgress: (progress: MarketplaceListingsSyncProgress) => void, signal?: AbortSignal) {
    const { data } = await apiHttp.post<ReadableStream<Uint8Array>>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/synchronize`, {}, {
      adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false, signal,
      headers: { Accept: 'application/x-ndjson' },
    })
    return readMarketplaceListingsStream(data, onProgress)
  },
}
