import axios from 'axios'
import { appConfig } from '@/config/app.config'
import { toast } from '@/lib/toast'
import { normalizeApiError } from './errors'

let sessionExpiredHandler: (() => void) | undefined

export function setSessionExpiredHandler(handler: (() => void) | undefined) {
  sessionExpiredHandler = handler
}

export const apiHttp = axios.create({
  baseURL: appConfig.apiBaseUrl,
  headers: { Accept: 'application/json' },
  timeout: 30_000,
  withCredentials: true,
})

apiHttp.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    // Aborted React Query requests should not produce errors or notifications.
    if (axios.isCancel(error)) return Promise.reject(error)

    // Downloads and streamed imports still use the standard JSON body on HTTP errors.
    if (axios.isAxiosError(error) && error.response
      && (error.response.data instanceof Blob || error.response.data instanceof ReadableStream)
      && String(error.response.headers['content-type']).includes('application/json')) {
      try {
        error.response.data = await new Response(error.response.data).json()
      } catch { /* Keep the original response for the standard error normalizer. */ }
    }

    const apiError = normalizeApiError(error)
    const config = axios.isAxiosError(error) ? error.config : undefined
    const sessionExpired = apiError.status === 401 && config?.redirectOnUnauthorized !== false

    if (sessionExpired && sessionExpiredHandler) {
      sessionExpiredHandler()
    } else if (config?.showErrorToast !== false) {
      toast.add({ type: 'error', title: 'Błąd', description: apiError.message })
    }

    return Promise.reject(apiError)
  },
)
