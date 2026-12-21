import { apiHttp } from '@/api/http'
import { createMultipartFormData } from '@/api/files/multipart'
import type { ProductCreateDetails, ProductCreateListingPreviewInput, ProductDetailsUpdate } from '@/types/products/product.schema'
import type { ListingTemplatePreview } from '@/types/product-listing-templates/productListingTemplate.types'
import type { EmagListingTranslations, Product, ProductBolmaCategoryOptions, ProductCreateInput, ProductCreateListingInput, ProductListingErrors, ProductUpdateInput } from '@/types/products/product.types'
import type { MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'

export const productApiClient = {
  async create(input: ProductCreateInput, photos: ProductCreateDetails['photos']): Promise<Product> {
    const imagesUrls = photos.filter((photo) => typeof photo === 'string')
    const formData = createMultipartFormData({
      data: { ...input, imagesUrls, descriptionImagesUrls: [] },
      productPhotoes: photos.filter((photo) => typeof photo !== 'string'),
    }, { jsonFields: ['data'] })
    const { data } = await apiHttp.post<Product>('/product', formData, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async update(id: string, input: ProductUpdateInput, photos: ProductCreateDetails['photos']): Promise<Product> {
    const formData = createMultipartFormData({
      data: { ...input, imagesUrls: photos.filter((photo) => typeof photo === 'string') },
      productPhotoes: photos.filter((photo) => typeof photo !== 'string'),
    }, { jsonFields: ['data'] })
    const { data } = await apiHttp.put<Product>(`/product/${id}`, formData, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async list(signal?: AbortSignal): Promise<Product[]> {
    const { data } = await apiHttp.get<Product[]>('/product', { signal, showErrorToast: false })
    return data
  },
  async get(id: string, signal?: AbortSignal): Promise<Product> {
    const { data } = await apiHttp.get<Product>(`/product/${id}`, { signal, showErrorToast: false })
    return data
  },
  async getListingErrors(id: string, signal?: AbortSignal): Promise<ProductListingErrors> {
    const { data } = await apiHttp.get<ProductListingErrors>(`/product/${id}/listing-errors`, { signal, showErrorToast: false, timeout: 60_000 })
    return data
  },
  async getListingDraftSettings(id: string, listingId: string, signal?: AbortSignal) {
    const { data } = await apiHttp.get<{ settings: ProductCreateListingInput | null; allegroReference: string | null }>(
      `/product/${id}/listings/${listingId}/draft-settings`, { signal, showErrorToast: false },
    )
    return data
  },
  async retryBolmaUpdate(id: string): Promise<Product> {
    const { data } = await apiHttp.post<Product>(`/product/${id}/bolma/retry`, {}, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async retryListingDraft(id: string, listingId: string, input: { confirmMissingAllegroDraft?: boolean; settings?: ProductCreateListingInput; price?: number }): Promise<Product> {
    const { data } = await apiHttp.post<Product>(`/product/${id}/listings/${listingId}/retry`, input, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async retryListingUpdate(id: string, listingId: string, correction: { price?: number; input?: MarketplaceListingUpdate } = {}): Promise<Product> {
    const { data } = await apiHttp.post<Product>(`/product/${id}/listings/${listingId}/retry-update`, correction, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async remove(id: string): Promise<void> {
    await apiHttp.delete(`/product/${id}`, { showErrorToast: false, timeout: 0 })
  },
  async getBolmaCategories(carModelId: string, carGenerationId: string | undefined, signal?: AbortSignal): Promise<ProductBolmaCategoryOptions> {
    const { data } = await apiHttp.get<ProductBolmaCategoryOptions>('/product/bolma-categories', {
      params: { carModelId, carGenerationId }, signal, showErrorToast: false,
    })
    return data
  },
  async updateDetails(id: string, input: ProductDetailsUpdate): Promise<Product> {
    const { data } = await apiHttp.patch<Product>(`/product/${id}`, input, { showErrorToast: false })
    return data
  },
  async previewListing(input: ProductCreateListingPreviewInput, signal?: AbortSignal): Promise<ListingTemplatePreview> {
    const { data } = await apiHttp.post<ListingTemplatePreview>('/product/preview', input, { signal, showErrorToast: false })
    return data
  },
  async prepareEmagTranslations(input: ProductCreateListingPreviewInput): Promise<EmagListingTranslations> {
    const { data } = await apiHttp.post<EmagListingTranslations>('/product/emag-translations', input, {
      showErrorToast: false, timeout: 60_000,
    })
    return data
  },
}
