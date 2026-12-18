import { Eye, TriangleAlert } from 'lucide-react'
import { useId, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES as STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS as CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import type { Product, ProductListingErrors } from '@/types/products/product.types'
import { useProductListingPublication } from '../../../hooks/useProductListingPublication'
import { formatFitment, supportsProductPublication } from '../../../product.utils'
import { ProductIntegrationError } from '../ProductIntegrationError'

export function ProductPublication({ product, canPublish, reviewDrafts, onDismissReview, offersRef, listingErrors: translations }: {
  product: Product
  canPublish: boolean
  reviewDrafts: boolean
  onDismissReview: () => void
  offersRef: RefObject<HTMLDivElement | null>
  listingErrors?: ProductListingErrors
}) {
  const switchId = useId()
  const [dismissedErrors, setDismissedErrors] = useState(new Set<string>())
  const publication = useProductListingPublication(product.id)
  const listings = product.externalListings.filter(({ channel }) => supportsProductPublication(channel))
  const pendingDrafts = listings.filter(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
  const listingErrors = listings.flatMap((listing) => {
    if (!listing.lastError && listing.syncStatus !== INTEGRATION_SYNC_STATUSES.FAILED) return []
    const message = listing.lastError ?? 'Sprawdź dane oferty i ustawienia integracji.'
    return [{ listing, message, key: JSON.stringify([listing.id, message]) }]
  })
  const readyDrafts = listings.filter(({ externalId, syncStatus, publicationStatus, lastError }) =>
    externalId && syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED && publicationStatus === STATUSES.INACTIVE && !lastError)
  const candidates = listings.filter(({ integration, externalId, syncStatus, publicationStatus, channel, lastError }) =>
    integration.isEnabled && externalId && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING
    && (publicationStatus === STATUSES.ACTIVE || (!lastError && syncStatus !== INTEGRATION_SYNC_STATUSES.FAILED
      && !(channel === CHANNELS.ERLI && publicationStatus === STATUSES.ENDED))))
  const visibleCount = candidates.filter(({ publicationStatus }) => publicationStatus === STATUSES.ACTIVE).length
  const visible = candidates.length > 0 && visibleCount === candidates.length
  const blockingDrafts = pendingDrafts.length > 0 && !visible
  const issues = new Map((reviewDrafts ? listingErrors : listingErrors.filter(({ key }) => !dismissedErrors.has(key)))
    .map(({ listing, message, key }) => [key, { listing, message }]))
  for (const { listing, message } of publication.data ?? []) {
    issues.set(JSON.stringify([listing.id, message]), { listing, message })
  }
  const issueRows = [...issues.entries()]
  const contentError = product.listingContentError
  const contentErrorKey = JSON.stringify(['content', contentError])
  const showContentError = Boolean(contentError && (reviewDrafts || !dismissedErrors.has(contentErrorKey)))
  const hasIssues = showContentError || issueRows.length > 0
  const showDialog = (reviewDrafts && listings.length > 0) || hasIssues

  function dismiss() {
    setDismissedErrors((current) => new Set([...current, contentErrorKey, ...listingErrors.map(({ key }) => key)]))
    if (reviewDrafts) onDismissReview()
    if (!publication.isPending) publication.reset()
  }

  if (!listings.length && !contentError) return null

  return (
    <>
      {canPublish && listings.length > 0 && <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3 sm:p-4">
        <Eye className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={switchId} className="font-semibold">Widoczność ofert</label>
          <p id={`${switchId}-status`} role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            {publication.isPending ? <><Spinner className="shrink-0 text-primary" aria-hidden="true" /> Sprawdzanie i zmiana widoczności…</>
              : visible ? 'Wszystkie dostępne oferty są widoczne.'
                : visibleCount ? `Widoczność mieszana. Aktywne oferty: ${visibleCount} z ${candidates.length}. Włączenie aktywuje pozostałe.`
                  : blockingDrafts ? 'Gdy szkice będą gotowe, sprawdź je przed publikacją.'
                    : candidates.length ? 'Oferty są ukryte. Włącz widoczność, aby je opublikować.'
                      : 'Brak ofert gotowych do zmiany widoczności.'}
          </p>
        </div>
        <Switch id={switchId} checked={visible} aria-describedby={`${switchId}-status`}
          disabled={!candidates.length || publication.isPending || blockingDrafts}
          onCheckedChange={(checked) => publication.mutate({ listings, status: checked ? STATUSES.ACTIVE : STATUSES.ENDED })} />
      </div>}
      <Dialog open={showDialog} onOpenChange={(open) => { if (!open) dismiss() }}>
        <DialogContent finalFocus={offersRef} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pr-8">
            <DialogTitle>{hasIssues ? 'Oferty wymagają uwagi'
              : pendingDrafts.length ? 'Przygotowujemy szkice ofert' : 'Sprawdź szkice przed publikacją'}</DialogTitle>
            <DialogDescription>
              {reviewDrafts
                ? canPublish ? 'Sprawdź utworzone szkice w sekcji ofert poniżej. Jeśli dane są poprawne, włącz ich widoczność, aby je opublikować.'
                  : 'Sprawdź utworzone szkice w sekcji ofert poniżej. Do włączenia ich widoczności potrzebne są uprawnienia do edycji produktu i integracji.'
                : 'Sprawdź komunikaty poszczególnych kont i popraw dane produktu, oferty lub ustawienia integracji przed ponowieniem.'}
            </DialogDescription>
          </DialogHeader>
          {reviewDrafts && pendingDrafts.length > 0 && <p role="status" className="flex items-center gap-2 rounded-lg bg-muted/50 p-3 font-medium">
            <Spinner className="shrink-0 text-primary" aria-hidden="true" /> Liczba szkiców w przygotowaniu: {pendingDrafts.length}
          </p>}
          {reviewDrafts && readyDrafts.length > 0 && <p className="rounded-lg border bg-muted/30 p-3">
            <span className="font-semibold">Szkice gotowe do sprawdzenia:</span> {readyDrafts.length}
          </p>}
          {showContentError && <div role="alert" className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="font-semibold text-destructive">Popraw dane używane w szablonie ogłoszenia</p>
            <p className="whitespace-pre-line wrap-anywhere">{contentError}</p>
          </div>}
          {issueRows.length > 0 && <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="flex items-center gap-2 font-semibold text-destructive">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" /> Sprawdź i popraw poniższe oferty
            </p>
            <ul className="divide-y divide-destructive/15">
              {issueRows.map(([key, { listing, message }]) => {
                const fitments = product.productFitments.filter(({ id }) => listing.fitmentIds.includes(id)).map(formatFitment).filter(Boolean).join(' · ')
                return (
                  <li key={key} className="space-y-1 py-2">
                    <p className="font-semibold wrap-anywhere">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · {listing.integration.name}</p>
                    {(fitments || listing.externalId) && <p className="text-sm text-muted-foreground wrap-anywhere">
                      {[fitments, listing.externalId && `ID ${listing.externalId}`].filter(Boolean).join(' · ')}
                    </p>}
                    <ProductIntegrationError message={message} translation={translations?.[listing.id]} />
                  </li>
                )
              })}
            </ul>
          </div>}
          <DialogFooter>
            <Button type="button" onClick={dismiss}>Przejdź do ofert</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
