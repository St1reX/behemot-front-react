import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { Button } from '@/components/ui/button'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useAccess } from '@/hooks/useAccess'
import type { MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { MarketplaceOffersSyncStats } from './MarketplaceOffersSyncStats'

export function MarketplaceOffersSync({ integration, disabled, onPendingChange, onUpdated }: {
  integration: MarketplaceIntegration
  disabled: boolean
  onPendingChange: (pending: boolean) => void
  onUpdated: (integration: MarketplaceIntegration) => void
}) {
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canSync = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
    && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const [progress, setProgress] = useState<MarketplaceListingsSyncProgress | null>(null)
  const abortController = useRef<AbortController | null>(null)
  useEffect(() => () => abortController.current?.abort(), [])
  const sync = useMutation({
    mutationFn: () => {
      abortController.current = new AbortController()
      return marketplaceOffersApiClient.synchronizeListings(integration.id, setProgress, abortController.current.signal)
    },
    retry: false,
    onMutate: () => { setProgress(null) },
    onSettled: async () => {
      abortController.current = null
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['marketplaceIntegrations'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ])
      const updated = queryClient.getQueryData<MarketplaceIntegration[]>(['marketplaceIntegrations'])?.find((item) => item.id === integration.id)
      if (updated) onUpdated(updated)
    },
  })
  useEffect(() => { onPendingChange(sync.isPending) }, [sync.isPending, onPendingChange])
  const blocker = useBlocker(sync.isPending)
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])
  useEffect(() => {
    if (!sync.isPending) return
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [sync.isPending])

  return <section aria-label="Synchronizacja ofert" className="space-y-4 rounded-xl border p-4">
    <div className="space-y-1">
      <h3 className="font-medium">Oferty konta</h3>
      <p className="text-sm text-muted-foreground">Pobierz oferty konta, powiąż je z produktami po SKU i odśwież linki oraz statusy publikacji istniejących ofert.</p>
    </div>
    <MarketplaceOffersSyncStats progress={progress} result={sync.data} isPending={sync.isPending} error={sync.error?.message} />
    {canSync && <Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={disabled || sync.isPending || !integration.isEnabled} onClick={() => sync.mutate()}>
      <RefreshCw aria-hidden="true" className={sync.isPending ? 'animate-spin motion-reduce:animate-none' : undefined} />
      {sync.isPending ? 'Synchronizowanie ofert…' : 'Synchronizuj oferty'}
    </Button>}
  </section>
}
