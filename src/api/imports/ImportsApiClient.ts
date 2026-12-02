import { apiHttp } from '@/api/http'
import { toDownloadedFile, type DownloadedFile } from '@/api/files/download'
import type { BolmaIntegration, BolmaStatusResponse } from '@/types/imports/imports.types'
import type { OptimaIntegration, OptimaImportProgress } from '@/types/imports/imports.types'
import { readOptimaImportStream } from './optimaImportStream'

export const importsApiClient = {
  async getOptimaConfiguration(signal?: AbortSignal): Promise<OptimaIntegration> {
    const { data } = await apiHttp.get<OptimaIntegration>('/imports/optima/configuration', { signal, showErrorToast: false })
    return data
  },

  async importOptimaProducts(onProgress: (progress: OptimaImportProgress) => void, signal?: AbortSignal) {
    const { data } = await apiHttp.post<ReadableStream<Uint8Array>>('/imports/optima/products', { confirmed: true }, {
      adapter: 'fetch', responseType: 'stream', timeout: 0, showErrorToast: false, signal,
      headers: { Accept: 'application/x-ndjson' },
    })
    return readOptimaImportStream(data, onProgress)
  },

  async downloadOptimaReport(importId?: string): Promise<DownloadedFile> {
    const response = await apiHttp.get<Blob>(`/imports/optima/products/report/${importId ? encodeURIComponent(importId) : 'latest'}`, {
      responseType: 'blob', showErrorToast: false,
    })
    return toDownloadedFile(response, 'raport_import_optima.xlsx')
  },

  async getBolmaStatus(signal?: AbortSignal): Promise<BolmaStatusResponse> {
    const { data } = await apiHttp.get<BolmaStatusResponse>('/imports/bolma/status', {
      signal, showErrorToast: false, validateStatus: (status) => status === 200 || status === 503,
    })
    return data
  },

  async getBolmaConfiguration(signal?: AbortSignal): Promise<BolmaIntegration> {
    const { data } = await apiHttp.get<BolmaIntegration>('/imports/bolma/configuration', { signal, showErrorToast: false })
    return data
  },

  async importBolmaProducts(): Promise<DownloadedFile> {
    const response = await apiHttp.post<Blob>('/imports/bolma/products', { confirmed: true }, {
      responseType: 'blob', timeout: 0, showErrorToast: false,
    })
    return toDownloadedFile(response, 'raport_import_bolma.xlsx')
  },

  async downloadLatestBolmaReport(): Promise<DownloadedFile> {
    const response = await apiHttp.get<Blob>('/imports/bolma/products/report/latest', {
      responseType: 'blob', showErrorToast: false,
    })
    return toDownloadedFile(response, 'raport_import_bolma.xlsx')
  },
}
