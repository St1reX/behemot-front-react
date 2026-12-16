import { apiHttp } from '@/api/http'
import type { ProductDetailsUpdate } from '@/types/products/product.schema'
import type { Product } from '@/types/products/product.types'

export const productApiClient = {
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
}
