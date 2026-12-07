import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Circle, CircleAlert, LoaderCircle, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingsSyncCompletion, MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/offers/offers.types'
import { MarketplaceOffersSyncStats } from './MarketplaceOffersSyncStats'

interface SyncEntry {
  integration: MarketplaceIntegration
  status: 'pending' | 'running' | 'success' | 'error'
  progress: MarketplaceListingsSyncProgress | null
  result?: MarketplaceListingsSyncCompletion
  error?: string
}

function SyncNavigationGuard() {
  const blocker = useBlocker(true)
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])
  useEffect(() => {
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [])
  return null
}

function SyncEntryDetails({ entry }: { entry: SyncEntry }) {
  const [open, setOpen] = useState<boolean>()
  const running = entry.status === 'running'
  const labels = { pending: 'W kolejce', running: 'Synchronizowanie…', success: 'Zakończono', error: 'Błąd synchronizacji' }
  const Icon = running ? LoaderCircle : entry.status === 'error' ? CircleAlert : entry.status === 'success' ? CheckCircle2 : Circle

  return <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
    <TraceCollapsibleTrigger className="w-full py-2">
      <TraceLine status={entry.status === 'success' ? undefined : entry.status} className="min-w-0 flex-1 flex-wrap">
        <TraceIcon><Icon className={running ? 'animate-spin motion-reduce:animate-none' : undefined} /></TraceIcon>
        <TraceTitle className="whitespace-normal wrap-anywhere">{entry.integration.name} · {labels[entry.status]}</TraceTitle>
        <TraceDescription className="ml-6 sm:ml-auto">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[entry.integration.channel]}</TraceDescription>
      </TraceLine>
    </TraceCollapsibleTrigger>
    <TraceCollapsibleContent className="text-foreground">
      {entry.status === 'pending' ? <p className="text-sm text-muted-foreground">Import rozpocznie się po zakończeniu poprzednich integracji.</p>
        : <MarketplaceOffersSyncStats progress={entry.progress} result={entry.result} isPending={running} error={entry.error} />}
    </TraceCollapsibleContent>
  </TraceCollapsible>
}

export function MarketplaceOffersBatchSync({ integrations, disabled }: { integrations: MarketplaceIntegration[]; disabled: boolean }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [confirmationOpen, setConfirmationOpen] = useState(false)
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
    if (disabled || sync.isPending || abortController.current || !enabledIntegrations.length) return
    setConfirmationOpen(false)
    setEntries(enabledIntegrations.map((integration) => ({ integration, status: 'pending', progress: null })))
    setOpen(true)
    sync.mutate(enabledIntegrations)
  }

  return <>
    <Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={disabled || sync.isPending || !enabledIntegrations.length} onClick={() => setConfirmationOpen(true)}>
      <RefreshCw aria-hidden="true" className={sync.isPending ? 'animate-spin motion-reduce:animate-none' : undefined} />
      Synchronizuj wszystkie marketplace
    </Button>
    <ConfirmDialog
      open={confirmationOpen}
      title="Synchronizować wszystkie marketplace?"
      description={`Synchronizacja obejmie wszystkie włączone integracje (${enabledIntegrations.length}). Oferty zostaną pobrane i powiązane z produktami po SKU, kolejno dla każdego konta. Wyłączone integracje zostaną pominięte.`}
      confirmLabel="Rozpocznij synchronizację"
      onOpenChange={setConfirmationOpen}
      onConfirm={startSync}
    />
    {sync.isPending && <SyncNavigationGuard />}
    <Dialog open={open} onOpenChange={(value) => { if (!sync.isPending) setOpen(value) }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto font-sans sm:max-w-3xl" showCloseButton={!sync.isPending}>
        <DialogHeader>
          <DialogTitle>Synchronizacja wszystkich marketplace</DialogTitle>
          <DialogDescription>Import ofert i powiązanie z produktami po SKU, kolejno dla każdej włączonej integracji. Wyłączone integracje są pomijane.</DialogDescription>
        </DialogHeader>
        <p role="status" className="text-sm font-medium">
          {sync.isPending ? 'Synchronizacja w toku' : 'Synchronizacja zakończona'} · {finished} / {entries.length} integracji · błędy: {failed}
        </p>
        <Trace>{entries.map((entry) => <SyncEntryDetails key={entry.integration.id} entry={entry} />)}</Trace>
        {sync.error && <p role="alert" className="text-sm text-destructive">{sync.error.message}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={sync.isPending} onClick={() => setOpen(false)}>Zamknij</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
