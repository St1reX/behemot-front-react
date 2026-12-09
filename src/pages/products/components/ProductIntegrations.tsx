import { CircleCheck, CircleDashed, Clock3, ExternalLink, Eye, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES, LISTING_PUBLICATION_STATUS_CLASSES, LISTING_PUBLICATION_STATUS_LABELS } from '@/constants/listingPublicationStatuses'
import { Button } from '@/components/ui/button'
import type { ProductExternalListing } from '@/types/products/product.types'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MarketplaceListingDetailsDialog } from './MarketplaceListingDetailsDialog'

export function ProductIntegrations({ listings, compact = false }: { listings: ProductExternalListing[]; compact?: boolean }) {
  const [selectedListing, setSelectedListing] = useState<ProductExternalListing | null>(null)
  const { requirePrivilege } = useAccess()
  const canReadDetails = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`)
  return <><div className={compact ? 'flex flex-wrap gap-1.5' : 'grid items-start gap-4 @2xl:grid-cols-2'}>
    {Object.values(MARKETPLACE_INTEGRATION_CHANNELS).map((channel) => {
      const offers = listings.filter((listing) => listing.channel === channel)
      const active = offers.filter((listing) => listing.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE).length
      const failed = offers.some((listing) => listing.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)
      const synced = offers.length > 0 && offers.every((listing) => Boolean(listing.externalId) && listing.syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED)
      const imported = synced && offers.every((listing) => listing.lastSyncedContentVersion === null && listing.lastImportedAt !== null)
      const pending = offers.some((listing) => listing.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
      const Icon = failed ? TriangleAlert : pending ? Clock3 : synced ? CircleCheck : CircleDashed
      const label = failed ? 'Błąd synchronizacji' : pending ? 'Oczekuje na synchronizację' : imported ? 'Pobrano / powiązano' : synced ? 'Synchronizacja zakończona' : offers.length ? 'Powiązane oferty' : 'Brak ofert'
      const channelName = MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]

      if (compact) {
        return (
          <div
            key={channel}
            title={`${channelName}: ${label}; aktywne oferty: ${active} / ${offers.length}`}
            className={cn(
              'flex min-w-0 items-center gap-1 rounded-md border bg-muted/20 px-2 py-1 text-[11px]',
              failed ? 'border-destructive/25 text-destructive' : offers.length ? 'border-primary/25 text-primary' : 'text-muted-foreground',
            )}
          >
            <span className="sr-only">{label}. Aktywne oferty: {active} z {offers.length} powiązań.</span>
            <div className="flex items-center gap-2">
              <Icon aria-hidden="true" className="size-3" />
              <span className="font-medium">{channelName}</span>
              {offers.length > 0 && <span>{active}/{offers.length}</span>}
            </div>
          </div>
        )
      }

      return (
        <div key={channel} className={cn('min-w-0 overflow-hidden rounded-lg border', failed && 'border-destructive/25')}>
          <div className="space-y-2 bg-muted/25 px-4 py-4 sm:px-5">
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <Icon aria-hidden="true" className={cn('size-4 shrink-0', failed ? 'text-destructive' : 'text-muted-foreground')} />
              {channelName}
            </h3>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
              <p className={failed ? 'text-destructive' : 'text-muted-foreground'}>{label}</p>
              {offers.length > 0 && <p className="text-xs text-muted-foreground">{active} aktywnych z {offers.length}</p>}
            </div>
          </div>
          {offers.length > 0 && (
            <ul className="divide-y border-t">
              {offers.map((listing) => {
                const canOpenDetails = canReadDetails && Boolean(listing.externalId)

                return (
                  <li key={listing.id} className="space-y-3 px-4 py-4 sm:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium wrap-anywhere"><span className="text-muted-foreground">Konto:</span> {listing.integration.name}</p>
                        <p className="text-xs text-muted-foreground wrap-anywhere">ID: {listing.externalId ?? 'Jeszcze nie nadano'}</p>
                      </div>
                      <span className={cn('rounded-md px-2 py-1 text-xs font-medium', LISTING_PUBLICATION_STATUS_CLASSES[listing.publicationStatus])}>
                        {LISTING_PUBLICATION_STATUS_LABELS[listing.publicationStatus]}
                      </span>
                    </div>
                    <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                      <p>Ostatni import: {listing.lastImportedAt ? new Date(listing.lastImportedAt).toLocaleString('pl-PL') : 'Brak danych'}</p>
                      {listing.lastSyncedAt && <p>Synchronizacja treści: {new Date(listing.lastSyncedAt).toLocaleString('pl-PL')}</p>}
                    </div>
                    {listing.lastError && <p className="whitespace-pre-wrap wrap-anywhere text-sm text-destructive">{listing.lastError}</p>}
                    {(canOpenDetails || listing.externalUrl) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        {canOpenDetails && <Button type="button" variant="outline" onClick={() => setSelectedListing(listing)}>
                          <Eye aria-hidden="true" /> Szczegóły oferty
                        </Button>}
                        {listing.externalUrl && <Button nativeButton={false} variant="link" className="px-0" render={<a href={listing.externalUrl} target="_blank" rel="noopener noreferrer" />}>
                          <ExternalLink aria-hidden="true" /> Otwórz ofertę
                        </Button>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )
    })}
  </div>
    {selectedListing && <MarketplaceListingDetailsDialog key={selectedListing.id} listing={selectedListing} onClose={() => setSelectedListing(null)} />}
  </>
}
