import { Eye, TriangleAlert } from 'lucide-react'
import { useId, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES as STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS as CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import type { Product, ProductExternalListing, ProductListingErrors } from '@/types/products/product.types'
import { useProductListingPublication } from '../../../hooks/useProductListingPublication'
import { formatFitment, supportsProductPublication } from '../../../product.utils'
import { ProductIntegrationError } from '../ProductIntegrationError'

export function ProductPublication({ product, listings: externalListings, canPublish, checkingListings, offersRef, listingErrors }: {
  product: Product
  listings: ProductExternalListing[]
  canPublish: boolean
  checkingListings: boolean
  offersRef: RefObject<HTMLDivElement | null>
  listingErrors?: ProductListingErrors
}) {
  const switchId = useId()
  const publication = useProductListingPublication(product.id)
  const listings = externalListings.filter(({ channel }) => supportsProductPublication(channel))
  const candidates = listings.filter(({ integration, externalId, syncStatus, publicationStatus, channel, lastError }) =>
    integration.isEnabled && externalId && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING
    && (publicationStatus === STATUSES.ACTIVE || (!lastError && syncStatus !== INTEGRATION_SYNC_STATUSES.FAILED
      && !(channel === CHANNELS.ERLI && publicationStatus === STATUSES.ENDED))))
  const visibleCount = candidates.filter(({ publicationStatus }) => publicationStatus === STATUSES.ACTIVE).length
  const visible = candidates.length > 0 && visibleCount === candidates.length
  const blockingDrafts = !visible && listings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
  const issues = publication.data ?? []
  const showDialog = issues.length > 0 || publication.isError

  if (!listings.length && !showDialog) return null

  return (
    <>
      {canPublish && listings.length > 0 && <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3 sm:p-4">
        <Eye className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={switchId} className="font-semibold">Widoczność ofert</label>
          <p id={`${switchId}-status`} role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            {publication.isPending ? <><Spinner className="shrink-0 text-primary" aria-hidden="true" /> Sprawdzanie i zmiana widoczności…</>
              : checkingListings ? 'Sprawdzanie bieżącej widoczności…'
                : visible ? 'Wszystkie dostępne oferty są widoczne.'
                  : visibleCount ? `Widoczność mieszana. Aktywne oferty: ${visibleCount} z ${candidates.length}. Włączenie aktywuje pozostałe.`
                    : blockingDrafts ? 'Gdy szkice będą gotowe, sprawdź je przed publikacją.'
                      : candidates.length ? 'Oferty są ukryte. Włącz widoczność, aby je opublikować.'
                        : 'Brak ofert gotowych do zmiany widoczności.'}
          </p>
        </div>
        <Switch id={switchId} checked={visible} aria-describedby={`${switchId}-status`}
          disabled={!candidates.length || publication.isPending || checkingListings || blockingDrafts}
          onCheckedChange={(checked) => publication.mutate({ listings, status: checked ? STATUSES.ACTIVE : STATUSES.ENDED })} />
      </div>}
      <Dialog open={showDialog} onOpenChange={(open) => { if (!open) publication.reset() }}>
        <DialogContent finalFocus={offersRef} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pr-8">
            <DialogTitle>Problemy przy zmianie widoczności ofert</DialogTitle>
            <DialogDescription>
              Sprawdź komunikaty poszczególnych kont przed ponowieniem.
            </DialogDescription>
          </DialogHeader>
          {publication.error && <p role="alert" className="text-sm text-destructive">{publication.error.message}</p>}
          {product.listingContentError && <div role="alert" className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="font-semibold text-destructive">Popraw dane używane w szablonie ogłoszenia</p>
            <p className="whitespace-pre-line wrap-anywhere">{product.listingContentError}</p>
          </div>}
          {issues.length > 0 && <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="flex items-center gap-2 font-semibold text-destructive">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" /> Sprawdź i popraw poniższe oferty
            </p>
            <ul className="divide-y divide-destructive/15">
              {issues.map(({ listing, message }) => {
                const fitments = product.productFitments.filter(({ id }) => listing.fitmentIds.includes(id)).map(formatFitment).filter(Boolean).join(' · ')
                return (
                  <li key={listing.id} className="space-y-1 py-2">
                    <p className="font-semibold wrap-anywhere">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · {listing.integration.name}</p>
                    {(fitments || listing.externalId) && <p className="text-sm text-muted-foreground wrap-anywhere">
                      {[fitments, listing.externalId && `ID ${listing.externalId}`].filter(Boolean).join(' · ')}
                    </p>}
                    <ProductIntegrationError message={message} translation={listingErrors?.[listing.id]} />
                  </li>
                )
              })}
            </ul>
          </div>}
          <DialogFooter>
            <Button type="button" onClick={() => publication.reset()}>Przejdź do ofert</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
