import { apiHttp } from '@/api/http'
import { createMultipartFormData } from '@/api/files/multipart'
import type {
  MarketplaceListingCategorySearch, MarketplaceListingDetails, MarketplaceListingEditFeatures, MarketplaceListingEditOptions,
  MarketplaceListingImages, MarketplaceListingMergeOutcome, MarketplaceListingOption, MarketplaceListingPreview,
  MarketplaceListingPublication, MarketplaceListingPublicationTarget, MarketplaceListingSetupParameters, MarketplaceListingUpdate,
  EmagEndOfLifeResult, MarketplaceListingsSyncProgress, NightlySyncStatus,
} from '@/types/marketplaceIntegrations/offers/offers.types'
import { readMarketplaceListingsStream } from './marketplaceListingsStream'

export const marketplaceOffersApiClient = {
  async nightlySyncStatus(signal: AbortSignal) {
    const { data } = await apiHttp.get<NightlySyncStatus>('/marketplace-integrations/nightly-sync/status', { signal, showErrorToast: false })
    return data
  },
  async startNightlySync() {
    const { data } = await apiHttp.post<NightlySyncStatus>('/marketplace-integrations/nightly-sync/start', undefined, { showErrorToast: false })
    return data
  },
  async endEmagOffer(integrationId: string, externalId: string) {
    const { data } = await apiHttp.post<EmagEndOfLifeResult>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/emag/offers/${encodeURIComponent(externalId)}/end-of-life`,
      undefined, { showErrorToast: false, timeout: 90_000 },
    )
    return data
  },
  async searchListingCreationCategories(integrationId: string,
    params: { search?: string; parentId?: string; root?: boolean }, signal: AbortSignal) {
    const { data } = await apiHttp.get<MarketplaceListingCategorySearch>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/listing-options/categories/search`,
      { params, signal, showErrorToast: false },
    )
    return data
  },
  async getListingCreationParameters(integrationId: string, categoryId: string, signal?: AbortSignal,
    params?: { valuesPage: number; translate?: 'names' | 'values'; parameterIds?: string }) {
    const { data } = await apiHttp.get<MarketplaceListingSetupParameters>(
      `/marketplace-integrations/${encodeURIComponent(integrationId)}/listing-options/categories/${encodeURIComponent(categoryId)}/parameters`,
      { params, signal, showErrorToast: false, timeout: params?.translate ? 40_000 : params ? 16_000 : 120_000 },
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
  async getListingDetails(integrationId: string, listingId: string, signal?: AbortSignal, translate = false): Promise<MarketplaceListingDetails> {
    const { data } = await apiHttp.get<MarketplaceListingDetails>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}`, {
      signal, params: translate ? { translate: true } : undefined, showErrorToast: false, timeout: 120_000,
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
      signal, showErrorToast: false, timeout: 120_000,
    })
    return data
  },
  async updateListing(integrationId: string, listingId: string, input: MarketplaceListingUpdate): Promise<MarketplaceListingDetails> {
    const { data } = await apiHttp.patch<MarketplaceListingDetails>(`/marketplace-integrations/${encodeURIComponent(integrationId)}/listings/${encodeURIComponent(listingId)}`, input, {
      showErrorToast: false, timeout: input.emag?.parameters || input.emag?.contentInPolish ? 240_000 : 120_000,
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
