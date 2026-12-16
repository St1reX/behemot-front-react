import { apiHttp } from '@/api/http'
import { createMultipartFormData } from '@/api/files/multipart'
import type { ProductCreateListingPreviewInput, ProductDetailsUpdate } from '@/types/products/product.schema'
import type { ListingTemplatePreview } from '@/types/product-listing-templates/productListingTemplate.types'
import type { Product, ProductCreateInput } from '@/types/products/product.types'

export const productApiClient = {
  async create(input: ProductCreateInput, photos: File[]): Promise<Product> {
    const formData = createMultipartFormData({
      data: { ...input, imagesUrls: [], descriptionImagesUrls: [] },
      productPhotoes: photos,
    }, { jsonFields: ['data'] })
    const { data } = await apiHttp.post<Product>('/product', formData, { showErrorToast: false, timeout: 120_000 })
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
  async updateDetails(id: string, input: ProductDetailsUpdate): Promise<Product> {
    const { data } = await apiHttp.patch<Product>(`/product/${id}`, input, { showErrorToast: false })
    return data
  },
  async previewListing(input: ProductCreateListingPreviewInput, signal?: AbortSignal): Promise<ListingTemplatePreview> {
    const { data } = await apiHttp.post<ListingTemplatePreview>('/product/preview', input, { signal, showErrorToast: false })
    return data
  },
}
