import { apiHttp } from '@/api/http'
import { createMultipartFormData } from '@/api/files/multipart'
import type { ProductFormDetails, ProductListingPreviewInput, ProductDetailsUpdate } from '@/types/products/product.schema'
import type { ListingTemplatePreview } from '@/types/product-listing-templates/productListingTemplate.types'
import type { EmagListingTranslations, Product, ProductBolmaCategoryOptions, ProductCreateInput, ProductListingDraftInput, ProductListingErrors, ProductUpdateInput } from '@/types/products/product.types'
import type { MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'

function productFormData(input: ProductCreateInput | ProductUpdateInput, photos: ProductFormDetails['photos']) {
  return createMultipartFormData({
    data: { descriptionImagesUrls: [], ...input, imagesUrls: photos.filter((photo) => typeof photo === 'string') },
    productPhotoes: photos.filter((photo) => typeof photo !== 'string'),
  }, { jsonFields: ['data'] })
}

export const productApiClient = {
  async create(input: ProductCreateInput, photos: ProductFormDetails['photos']): Promise<Product> {
    const formData = productFormData(input, photos)
    const { data } = await apiHttp.post<Product>('/product', formData, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async update(id: string, input: ProductUpdateInput, photos: ProductFormDetails['photos']): Promise<Product> {
    const formData = productFormData(input, photos)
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
    const { data } = await apiHttp.get<{ settings: ProductListingDraftInput | null; allegroReference: string | null }>(
      `/product/${id}/listings/${listingId}/draft-settings`, { signal, showErrorToast: false },
    )
    return data
  },
  async retryBolmaUpdate(id: string): Promise<Product> {
    const { data } = await apiHttp.post<Product>(`/product/${id}/bolma/retry`, {}, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async retryListingDraft(id: string, listingId: string, input: { confirmMissingAllegroDraft?: boolean; settings?: ProductListingDraftInput }): Promise<Product> {
    const { data } = await apiHttp.post<Product>(`/product/${id}/listings/${listingId}/retry`, input, { showErrorToast: false, timeout: 120_000 })
    return data
  },
  async retryListingUpdate(id: string, listingId: string, correction: { input?: MarketplaceListingUpdate } = {}): Promise<Product> {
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
  async previewListing(input: ProductListingPreviewInput, signal?: AbortSignal): Promise<ListingTemplatePreview> {
    const { data } = await apiHttp.post<ListingTemplatePreview>('/product/preview', input, { signal, showErrorToast: false })
    return data
  },
  async prepareEmagTranslations(input: ProductListingPreviewInput): Promise<EmagListingTranslations> {
    const { data } = await apiHttp.post<EmagListingTranslations>('/product/emag-translations', input, {
      showErrorToast: false, timeout: 60_000,
    })
    return data
  },
}
