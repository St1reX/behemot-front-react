import { apiHttp } from '@/api/http'
import { toDownloadedFile, type DownloadedFile } from '@/api/files/download'
import type { BolmaIntegration, ImportStatusResponse, OptimaIntegration, ProductImportProgress, ImportSource } from '@/types/imports/imports.types'
import { readProductImportStream } from './productImportStream'

export const importsApiClient = {
  async getStatus(source: ImportSource, signal?: AbortSignal): Promise<ImportStatusResponse> {
    const { data } = await apiHttp.get<ImportStatusResponse>(`/imports/${source}/status`, {
      signal, showErrorToast: false, validateStatus: (status) => status === 200 || status === 503,
    })
    return data
  },

  async getBolmaConfiguration(signal?: AbortSignal): Promise<BolmaIntegration> {
    const { data } = await apiHttp.get<BolmaIntegration>('/imports/bolma/configuration', { signal, showErrorToast: false })
    return data
  },

  async getOptimaConfiguration(signal?: AbortSignal): Promise<OptimaIntegration> {
    const { data } = await apiHttp.get<OptimaIntegration>('/imports/optima/configuration', { signal, showErrorToast: false })
    return data
  },

  async importProducts(source: ImportSource, onProgress: (progress: ProductImportProgress) => void, signal?: AbortSignal) {
    const { data } = await apiHttp.post<ReadableStream<Uint8Array>>(`/imports/${source}/products`, { confirmed: true }, {
      adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false, signal,
      headers: { Accept: 'application/x-ndjson' },
    })
    return readProductImportStream(data, onProgress)
  },

  async downloadReport(source: ImportSource, importId?: string): Promise<DownloadedFile> {
    const response = await apiHttp.get<Blob>(`/imports/${source}/products/report/${importId ? encodeURIComponent(importId) : 'latest'}`, {
      responseType: 'blob', showErrorToast: false,
    })
    return toDownloadedFile(response, `raport_import_${source}.xlsx`)
  },
}
