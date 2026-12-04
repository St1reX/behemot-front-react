import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useAccess } from '@/hooks/useAccess'
import type { MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'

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

  const snapshot = sync.data ?? progress
  const loading = sync.isPending && (!progress || (progress.stage === 'loading' && progress.total === 0))
  const percent = sync.data?.completed ? 100 : snapshot?.total ? Math.min(99, Math.floor(snapshot.processed / snapshot.total * 100)) : 0
  const unknownTotal = snapshot?.total === null
  const progressText = unknownTotal
    ? `Przetworzono ${snapshot?.processed ?? 0} ofert`
    : `Przetworzono ${snapshot?.processed ?? 0} / ${snapshot?.total ?? 0} ofert`
  const error = sync.error?.message ?? sync.data?.error
  const status = error ? 'Synchronizacja przerwana' : sync.data?.completed ? 'Synchronizacja zakończona'
    : progress?.stage === 'waiting' ? 'Oczekiwanie na integrację' : loading ? 'Pobieranie listy ofert…' : 'Powiązywanie ofert z produktami…'

  return <section aria-label="Synchronizacja ofert" className="space-y-4 rounded-xl border p-4">
    <div className="space-y-1">
      <h3 className="font-medium">Oferty konta</h3>
      <p className="text-sm text-muted-foreground">Pobierz oferty konta, powiąż je z produktami po SKU i odśwież linki oraz statusy publikacji istniejących ofert.</p>
    </div>
    {snapshot || sync.isPending || error ? <div className="space-y-3">
      <p role="status" className="flex items-center gap-2 text-sm font-medium">
        {sync.isPending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}{status}
      </p>
      <Progress value={loading || unknownTotal ? null : percent} aria-label="Postęp synchronizacji ofert" aria-valuetext={progressText} />
      <p className="text-xs text-muted-foreground">{loading ? 'Odczyt ofert konta…' : progressText}</p>
      {sync.isPending && progress?.stage === 'waiting' && <p className="text-sm text-muted-foreground">{progress.message}</p>}
      {snapshot && <dl className="grid grid-cols-2 gap-2 text-sm">
        {([
          ['Nowe powiązania', snapshot.counts.created], ['Odświeżone powiązania', snapshot.counts.existing],
          ['Brak SKU w ofercie', snapshot.counts.missingSku], ['Brak produktu z SKU', snapshot.counts.unmatched],
          ['Konflikty', snapshot.counts.conflict],
        ] as const).map(([label, count]) => <div key={label} className="rounded-lg bg-muted/40 p-3">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-medium tabular-nums">{count}</dd>
        </div>)}
      </dl>}
    </div> : null}
    {error && <div role="alert" className="space-y-1 text-sm">
      <p className="text-destructive">{error}</p>
      <p className="text-muted-foreground">Zapisane powiązania pozostają w bazie. Możesz ponowić synchronizację.</p>
    </div>}
    {sync.data && sync.data.issues.length > 0 && <Collapsible className="text-sm">
      <CollapsibleTrigger render={<Button type="button" variant="outline" className="h-auto whitespace-normal" />}>Powody pominięcia ofert (pierwsze {sync.data.issues.length})</CollapsibleTrigger>
      <CollapsibleContent><ul className="mt-3 space-y-3">
        {sync.data.issues.map((issue) => <li key={issue.externalId} className="wrap-anywhere text-muted-foreground">
          <span className="font-medium text-foreground">Oferta {issue.externalId} · SKU: {issue.sku ?? 'brak'}</span><p>{issue.message}</p>
        </li>)}
      </ul></CollapsibleContent>
    </Collapsible>}
    {canSync && <Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={disabled || sync.isPending || !integration.isEnabled} onClick={() => sync.mutate()}>
      <RefreshCw aria-hidden="true" className={sync.isPending ? 'animate-spin motion-reduce:animate-none' : undefined} />
      {sync.isPending ? 'Synchronizowanie ofert…' : 'Synchronizuj oferty'}
    </Button>}
  </section>
}
