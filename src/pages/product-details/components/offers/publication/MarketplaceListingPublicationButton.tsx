import { LoaderCircle, Power } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { ProductExternalListing } from '@/types/products/product.types'
import type { useMarketplaceListingPublication } from '@/pages/product-details/hooks/useMarketplaceListingPublication'
import { getListingActivationError } from '../../../product.utils'

export function MarketplaceListingPublicationButton({ listing, publicationChange }: {
  listing: ProductExternalListing
  publicationChange: ReturnType<typeof useMarketplaceListingPublication>
}) {
  const { publication, mutation, pending } = publicationChange
  const data = publication.data
  const status = data?.publicationStatus ?? listing.publicationStatus
  const error = mutation.error?.message ?? publication.error?.message ?? (mutation.isSuccess ? data?.error : null)
  const active = status === LISTING_PUBLICATION_STATUSES.ACTIVE
  const needsRefresh = Boolean(publication.error || mutation.error ||
    (listing.channel !== MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && data?.error))
  const isPrestaShop = listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP
  const activationError = active || isPrestaShop ? null : getListingActivationError(listing, status)
  const canChange = isPrestaShop
    ? active || status === LISTING_PUBLICATION_STATUSES.INACTIVE || status === LISTING_PUBLICATION_STATUSES.ENDED
    : active ? listing.integration.isEnabled && listing.syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING : !activationError

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm"
        disabled={pending || publication.isFetching || needsRefresh || !data?.publicationStatus || !canChange}
        aria-label={`${active ? 'Dezaktywuj' : 'Aktywuj'} ofertę ${listing.externalId} na koncie ${listing.integration.name}`}
        onClick={() => { if (!pending) mutation.mutate(active ? LISTING_PUBLICATION_STATUSES.ENDED : LISTING_PUBLICATION_STATUSES.ACTIVE) }}>
        {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Power aria-hidden="true" />}
        {pending ? 'Zmiana statusu…' : active ? 'Dezaktywuj' : 'Aktywuj'}
      </Button>
      {needsRefresh && <Button type="button" variant="ghost" size="sm" disabled={pending || publication.isFetching}
        onClick={() => { mutation.reset(); void publication.refetch() }}>
        Sprawdź status
      </Button>}
    </div>
    {data?.operationId && !publication.error && <p role="status" className="text-xs text-muted-foreground">Integracja przetwarza zmianę. Czekamy na potwierdzenie.</p>}
    {error && <p role="alert" className="whitespace-pre-wrap text-xs text-destructive">{error}</p>}
    {!error && !pending && !publication.isFetching && data && activationError && (
      <p className="text-xs text-muted-foreground">{activationError}</p>
    )}
  </div>
}
