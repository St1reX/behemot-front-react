import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceListingEditorProps } from '../../../hooks/useMarketplaceListingEditor'

export function MarketplaceListingEditorDialog({ listing, onClose, pending, options, children }: Pick<MarketplaceListingEditorProps, 'listing' | 'onClose'> & {
  pending: boolean
  options: Pick<UseQueryResult, 'isPending' | 'error' | 'isFetching' | 'refetch'>
  children: ReactNode
}) {
  return (
    <Dialog open onOpenChange={(open, event) => {
      if (open) return
      if (pending) event.cancel()
      else onClose()
    }}>
      <DialogContent className="flex max-h-[92dvh] min-w-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(70rem,calc(100%_-_3rem))]" showCloseButton={!pending}>
        <DialogHeader className="shrink-0 border-b p-5 pr-12">
          <DialogTitle>Edytuj ofertę</DialogTitle>
          <DialogDescription>{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · {listing.integration.name}</DialogDescription>
        </DialogHeader>
        {options.isPending && <p role="status" className="flex items-center justify-center gap-2 p-8"><Spinner /> Pobieramy dane oferty…</p>}
        {options.error && (
          <div className="space-y-3 p-5">
            <p role="alert" className="text-sm text-destructive">{options.error.message}</p>
            <Button type="button" variant="outline" disabled={options.isFetching} onClick={() => { void options.refetch() }}>Ponów pobieranie</Button>
          </div>
        )}
        {children}
      </DialogContent>
    </Dialog>
  )
}
