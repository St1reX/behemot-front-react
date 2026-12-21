import { useQueryClient } from '@tanstack/react-query'
import { Eye, TriangleAlert } from 'lucide-react'
import { useId, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES as STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { Product, ProductExternalListing, ProductListingErrors } from '@/types/products/product.types'
import { useProductListingPublication } from '../../../hooks/useProductListingPublication'
import { formatFitment, getListingActivationError } from '../../../product.utils'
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
  const queryClient = useQueryClient()
  const publication = useProductListingPublication(product.id)
  const listings = externalListings.filter(({ channel }) => PRODUCT_PUBLICATION_CHANNELS.has(channel))
  const linked = listings.filter(({ externalId }) => externalId)
  const activeCount = linked.filter(({ publicationStatus }) => publicationStatus === STATUSES.ACTIVE).length
  const allActive = activeCount > 0 && activeCount === listings.length
  const canDeactivate = linked.some(({ integration, syncStatus, publicationStatus }) =>
    integration.isEnabled && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING && publicationStatus === STATUSES.ACTIVE)
  const canActivate = linked.some((listing) => !getListingActivationError(listing))
  const syncPending = listings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
  const busy = publication.isPending || checkingListings
  const activationHint = syncPending ? 'Trwa synchronizacja ofert.'
    : canActivate ? 'Włącz, aby aktywować pozostałe dostępne oferty.' : 'Brak ofert gotowych do aktywacji.'
  const issues = publication.data?.issues ?? []
  const publishing = publication.variables?.status === STATUSES.ACTIVE
  const pending = listings.filter(({ id, publicationStatus }) => publication.data?.pending.includes(id)
    && (publishing ? publicationStatus !== STATUSES.ACTIVE : publicationStatus !== STATUSES.INACTIVE && publicationStatus !== STATUSES.ENDED))
  const showDialog = issues.length > 0 || publication.isError

  if (!listings.length && !showDialog) return null

  return (
    <>
      {canPublish && listings.length > 0 && <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3 sm:p-4">
        <Eye className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={switchId} className="font-semibold">Aktywność ofert</label>
          <p id={`${switchId}-status`} role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            {publication.isPending ? <><Spinner className="shrink-0 text-primary" aria-hidden="true" /> {publishing ? 'Aktywowanie ofert…' : 'Dezaktywowanie ofert…'}</>
              : checkingListings ? 'Sprawdzanie statusów ofert…'
                : allActive ? 'Wszystkie oferty są aktywne.'
                  : `Aktywne oferty: ${activeCount} z ${listings.length}. ${activationHint}`}
          </p>
          {pending.length > 0 && <div className="space-y-2">
            <p role="status" className="text-sm wrap-anywhere text-muted-foreground">
              Oczekiwanie na potwierdzenie zmiany: {pending.map(({ integration, externalId }) => `${integration.name} (${externalId})`).join(', ')}.
            </p>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
              for (const { integrationId, id } of pending) {
                void queryClient.invalidateQueries({ queryKey: ['marketplace-listing-details', integrationId, id] })
              }
            }}>Sprawdź status</Button>
          </div>}
          {!allActive && canDeactivate && <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => publication.mutate({ listings: linked, status: STATUSES.ENDED })}>
            Dezaktywuj wszystkie
          </Button>}
        </div>
        <Switch id={switchId} checked={allActive} aria-describedby={`${switchId}-status`}
          disabled={busy || (allActive ? !canDeactivate : !canActivate || syncPending)}
          onCheckedChange={(checked) => publication.mutate({ listings: checked ? listings : linked, status: checked ? STATUSES.ACTIVE : STATUSES.ENDED })} />
      </div>}
      <Dialog open={showDialog} onOpenChange={(open) => { if (!open) publication.reset() }}>
        <DialogContent finalFocus={offersRef} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pr-8">
            <DialogTitle>{publishing ? 'Nie udało się opublikować wszystkich ofert' : 'Nie udało się wyłączyć wszystkich ofert'}</DialogTitle>
            <DialogDescription>
              {issues.length > 0 && publication.variables && `Oferty w oczekiwanym stanie: ${publication.variables.listings.length - issues.length - pending.length} z ${publication.variables.listings.length}. Wymagają uwagi: ${issues.length}. `}
              {pending.length > 0 && `Czekają na potwierdzenie: ${pending.length}. `}
              Sprawdź komunikaty przy kontach przed ponowieniem.
            </DialogDescription>
          </DialogHeader>
          {publication.error && <p role="alert" className="text-sm text-destructive">{publication.error.message}</p>}
          {publishing && product.listingContentError && <div role="alert" className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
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
            {canPublish && issues.length > 0 && publication.variables && <Button type="button" variant="outline"
              disabled={checkingListings || (publishing && syncPending)}
              onClick={() => {
                const remaining = listings.filter(({ id }) => issues.some(({ listing }) => listing.id === id))
                if (remaining.length && publication.variables) publication.mutate({ listings: remaining, status: publication.variables.status })
                else publication.reset()
              }}>
              {publishing ? 'Ponów publikację' : 'Ponów wyłączenie'}
            </Button>}
            <Button type="button" onClick={() => publication.reset()}>Przejdź do ofert</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
