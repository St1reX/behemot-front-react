import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingsSyncCompletion, MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'

export interface SyncEntry {
  integration: MarketplaceIntegration
  status: 'pending' | 'running' | 'success' | 'error'
  progress: MarketplaceListingsSyncProgress | null
  result?: MarketplaceListingsSyncCompletion
  error?: string
}

export function useMarketplaceOffersBatchSync(integrations: MarketplaceIntegration[], disabled: boolean) {
  const queryClient = useQueryClient()
  const [entries, setEntries] = useState<SyncEntry[]>([])
  const abortController = useRef<AbortController | null>(null)
  useEffect(() => () => abortController.current?.abort(), [])
  const enabledIntegrations = integrations.filter((integration) => integration.isEnabled)
  const sync = useMutation({
    retry: false,
    mutationFn: async (queue: MarketplaceIntegration[]) => {
      const controller = new AbortController()
      abortController.current = controller
      const updateEntry = (id: string, changes: Partial<SyncEntry>) => {
        setEntries((previous) => previous.map((entry) => entry.integration.id === id ? { ...entry, ...changes } : entry))
      }
      try {
        for (const integration of queue) {
          if (controller.signal.aborted) break
          updateEntry(integration.id, { status: 'running' })
          try {
            const result = await marketplaceOffersApiClient.synchronizeListings(integration.id,
              (progress) => updateEntry(integration.id, { progress }), controller.signal)
            if (controller.signal.aborted) break
            updateEntry(integration.id, {
              result,
              status: result.completed && !result.error ? 'success' : 'error',
              error: result.error ?? (result.completed ? undefined : 'Nie udało się zakończyć synchronizacji ofert.'),
            })
          } catch (error) {
            if (controller.signal.aborted) break
            updateEntry(integration.id, { status: 'error', error: error instanceof Error ? error.message : 'Nie udało się zsynchronizować ofert.' })
          }
        }
      } finally {
        abortController.current = null
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['products'] }),
          queryClient.invalidateQueries({ queryKey: ['marketplaceIntegrations'] }),
          queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
        ])
      }
    },
  })
  const finished = entries.filter((entry) => entry.status === 'success' || entry.status === 'error').length
  const failed = entries.filter((entry) => entry.status === 'error').length

  function startSync() {
    if (disabled || sync.isPending || abortController.current || !enabledIntegrations.length) return false
    setEntries(enabledIntegrations.map((integration) => ({ integration, status: 'pending', progress: null })))
    sync.mutate(enabledIntegrations)
    return true
  }

  return { entries, startSync, enabledCount: enabledIntegrations.length, isPending: sync.isPending, error: sync.error, finished, failed }
}
