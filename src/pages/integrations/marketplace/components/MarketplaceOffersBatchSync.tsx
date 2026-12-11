import { CheckCircle2, Circle, CircleAlert, LoaderCircle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { useBlockNavigation } from '@/hooks/useBlockNavigation'
import { useMarketplaceOffersBatchSync, type SyncEntry } from '../hooks/useMarketplaceOffersBatchSync'
import { MarketplaceOffersSyncStats } from './MarketplaceOffersSyncStats'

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
  const [open, setOpen] = useState(false)
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const { entries, startSync, enabledCount, isPending, error, finished, failed } = useMarketplaceOffersBatchSync(integrations, disabled)
  useBlockNavigation(isPending)

  function confirmSync() {
    if (!startSync()) return
    setConfirmationOpen(false)
    setOpen(true)
  }

  return <>
    <Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={disabled || isPending || !enabledCount} onClick={() => setConfirmationOpen(true)}>
      <RefreshCw aria-hidden="true" className={isPending ? 'animate-spin motion-reduce:animate-none' : undefined} />
      Synchronizuj wszystkie marketplace
    </Button>
    <ConfirmDialog
      open={confirmationOpen}
      title="Synchronizować wszystkie marketplace?"
      description={`Synchronizacja obejmie wszystkie włączone integracje (${enabledCount}). Oferty zostaną pobrane i powiązane z produktami po SKU, kolejno dla każdego konta. Wyłączone integracje zostaną pominięte.`}
      confirmLabel="Rozpocznij synchronizację"
      onOpenChange={setConfirmationOpen}
      onConfirm={confirmSync}
    />
    <Dialog open={open} onOpenChange={(value) => { if (!isPending) setOpen(value) }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-3xl" showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>Synchronizacja wszystkich marketplace</DialogTitle>
          <DialogDescription>Import ofert i powiązanie z produktami po SKU, kolejno dla każdej włączonej integracji. Wyłączone integracje są pomijane.</DialogDescription>
        </DialogHeader>
        <p role="status" className="text-sm font-medium">
          {isPending ? 'Synchronizacja w toku' : 'Synchronizacja zakończona'} · {finished} / {entries.length} integracji · błędy: {failed}
        </p>
        <Trace>{entries.map((entry) => <SyncEntryDetails key={entry.integration.id} entry={entry} />)}</Trace>
        {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={isPending} onClick={() => setOpen(false)}>Zamknij</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
