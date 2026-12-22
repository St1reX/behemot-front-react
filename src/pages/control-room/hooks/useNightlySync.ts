import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'

const queryKey = ['marketplace-nightly-sync']

export function useNightlySync() {
  const queryClient = useQueryClient()
  const status = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.nightlySyncStatus(signal),
    refetchInterval: ({ state }) => ['active', 'queued'].includes(state.data?.state ?? '') ? 5000 : 30_000,
    retry: false,
  })
  const start = useMutation({
    mutationFn: marketplaceOffersApiClient.startNightlySync,
    retry: false,
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })
  return { status, start, busy: status.data?.state === 'active' || status.data?.state === 'queued' }
}
