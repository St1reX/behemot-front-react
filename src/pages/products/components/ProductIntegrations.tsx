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
import { MarketplaceListingDetailsDialog } from '@/pages/integrations/marketplace/components/MarketplaceListingDetailsDialog'

export function ProductIntegrations({ listings, compact = false }: { listings: ProductExternalListing[]; compact?: boolean }) {
  const [selectedListing, setSelectedListing] = useState<ProductExternalListing | null>(null)
  const { requirePrivilege } = useAccess()
  const canReadDetails = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`)
  return <><div className={cn('grid gap-3 sm:grid-cols-2 xl:grid-cols-4', compact && 'flex flex-wrap gap-1.5')}>
    {Object.values(MARKETPLACE_INTEGRATION_CHANNELS).map((channel) => {
      const offers = listings.filter((listing) => listing.channel === channel)
      const active = offers.filter((listing) => listing.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE).length
      const failed = offers.some((listing) => listing.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)
      const synced = offers.length > 0 && offers.every((listing) => Boolean(listing.externalId) && listing.syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED)
      const imported = synced && offers.every((listing) => listing.lastSyncedContentVersion === null && listing.lastImportedAt !== null)
      const pending = offers.some((listing) => listing.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
      const Icon = failed ? TriangleAlert : pending ? Clock3 : synced ? CircleCheck : CircleDashed
      const label = failed ? 'Błąd synchronizacji' : pending ? 'Oczekuje na synchronizację' : imported ? 'Pobrano / powiązano' : synced ? 'Synchronizacja zakończona' : offers.length ? 'Powiązane oferty' : 'Brak ofert'
      return <div key={channel} title={`${MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]}: ${label}; aktywne oferty: ${active} / ${offers.length}`} className={cn(
        'min-w-0 rounded-xl border bg-muted/20 p-4',
        compact && 'flex items-center gap-1 rounded-md px-2 py-1 text-[11px]',
        failed ? 'border-destructive/25 text-destructive' : offers.length ? 'border-primary/25 text-primary' : 'text-muted-foreground',
      )}>
        {compact && <span className="sr-only">{label}. Aktywne oferty: {active} z {offers.length} powiązań.</span>}
        <div className="flex items-center gap-2">
          <Icon aria-hidden="true" className={compact ? 'size-3' : 'size-4'} />
          <span className="font-medium">
            {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]}
          </span>
          {compact && offers.length > 0 && <span>
            {active}/{offers.length}
          </span>}
        </div>
        {!compact && <>
          <p className="mt-3 text-sm font-medium">
            {label}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {active} aktywnych · {offers.length} powiązań</p>
          {offers.map((listing) => <div key={listing.id} className="mt-3 border-t pt-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>Konto: {listing.integration.name}</p>
              <span className={cn('rounded-md px-2 py-1 text-xs font-medium', LISTING_PUBLICATION_STATUS_CLASSES[listing.publicationStatus])}>
                {LISTING_PUBLICATION_STATUS_LABELS[listing.publicationStatus]}
              </span>
            </div>
            <p className="break-all">ID: {listing.externalId ?? 'Jeszcze nie nadano'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {canReadDetails && listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && listing.externalId && <Button type="button" variant="outline" size="sm" onClick={() => setSelectedListing(listing)}>
                <Eye aria-hidden="true" />Szczegóły oferty
              </Button>}
              {listing.externalUrl && <Button nativeButton={false} variant="link" size="sm" className="h-auto px-0" render={<a href={listing.externalUrl} target="_blank" rel="noopener noreferrer" />}>
                <ExternalLink aria-hidden="true" />Otwórz ofertę
              </Button>}
            </div>
            <p className="mt-1">Ostatni import: {listing.lastImportedAt ? new Date(listing.lastImportedAt).toLocaleString('pl-PL') : 'Brak danych'}</p>
            {listing.lastSyncedAt && <p className="mt-1">Synchronizacja treści: {new Date(listing.lastSyncedAt).toLocaleString('pl-PL')}
            </p>}
            {listing.lastError && <p className="mt-1 whitespace-pre-wrap break-words text-destructive">
              {listing.lastError}
            </p>}
          </div>)}
        </>}
      </div>
    })}
  </div>
    {selectedListing && <MarketplaceListingDetailsDialog key={selectedListing.id} listing={selectedListing} onClose={() => setSelectedListing(null)} />}
  </>
}
