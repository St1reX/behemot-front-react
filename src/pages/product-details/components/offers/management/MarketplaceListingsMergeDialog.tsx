import { useState } from 'react'
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LISTING_PUBLICATION_STATUS_CLASSES, LISTING_PUBLICATION_STATUS_LABELS } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { cn } from '@/lib/utils'
import type { MarketplaceListingMergeOutcome } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { MarketplaceListingsMergeGroup } from '@/types/products/product.types'
import { formatMarketplaceListingPrice } from '../../../product.utils'
import { ProductImage } from '../../product/ProductImage'

const outcomeLabels = {
  deactivated: 'Dezaktywowana',
  accepted: 'Przyjęta do dezaktywacji',
  failed: 'Nie potwierdzono dezaktywacji',
} satisfies Record<MarketplaceListingMergeOutcome['status'], string>

export function MarketplaceListingsMergeDialog({ group, productId, syncing, onClose, onCompleted }: {
  group: MarketplaceListingsMergeGroup
  productId: string
  syncing: boolean
  onClose: () => void
  onCompleted: (outcomes: MarketplaceListingMergeOutcome[]) => void
}) {
  const [keepListingId, setKeepListingId] = useState('')
  const [confirming, setConfirming] = useState(false)
  const queryClient = useQueryClient()
  const previewQueries = useQueries({
    queries: group.listings.map(({ id }) => ({
      queryKey: ['marketplace-listing-preview', group.integrationId, id],
      queryFn: ({ signal }) => marketplaceOffersApiClient.getListingPreview(group.integrationId, id, signal),
      staleTime: 30_000,
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    })),
  })
  const previews = new Map(group.listings.map(({ id }, index) => [id, previewQueries[index]]))
  const keptListing = group.listings.find(({ id }) => id === keepListingId)
  const keptTitle = previews.get(keepListingId)?.data?.title
  const listingsToDeactivate = group.listings.filter(({ id }) => id !== keepListingId)
  const mutation = useMutation({
    mutationFn: () => marketplaceOffersApiClient.mergeListings(
      group.integrationId, productId, keepListingId, listingsToDeactivate.map(({ id }) => id),
    ),
    retry: false,
    onSuccess: ({ outcomes }) => onCompleted(outcomes),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      for (const { id } of group.listings) {
        void queryClient.invalidateQueries({ queryKey: ['marketplace-listing-details', group.integrationId, id] })
      }
    },
  })
  const outcomes = mutation.data?.outcomes
  const accepted = outcomes?.some(({ status }) => status === 'accepted')
  const failed = outcomes?.some(({ status }) => status === 'failed')

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose() }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl lg:max-w-3xl" showCloseButton={!mutation.isPending}>
        <DialogHeader className="pr-8">
          <DialogTitle>{outcomes ? 'Wynik scalania ofert' : confirming ? 'Potwierdź scalenie ofert' : 'Wybierz ofertę, która ma zostać aktywna'}</DialogTitle>
          <DialogDescription>{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[group.channel]} · {group.accountName}</DialogDescription>
        </DialogHeader>

        {outcomes ? (
          <div className="space-y-3">
            <p>Oferta {keptListing?.externalId} została zachowana.</p>
            <ul className="divide-y rounded-lg border">
              {outcomes.map(({ listingId, status, error }) => (
                <li key={listingId} className="space-y-1 px-3 py-2 wrap-anywhere">
                  <p>Oferta {group.listings.find(({ id }) => id === listingId)?.externalId} · {outcomeLabels[status]}</p>
                  {error && <p className="whitespace-pre-wrap text-xs text-destructive">{error}</p>}
                </li>
              ))}
            </ul>
            {accepted && <p className="text-muted-foreground">Allegro przetwarza zleconą zmianę. Aktualny status możesz później sprawdzić w szczegółach oferty.</p>}
            {failed && <p className="text-muted-foreground">Przed ponowieniem sprawdź status ofert, których dezaktywacji nie potwierdzono.</p>}
          </div>
        ) : confirming ? (
          <div className="space-y-2">
            <p>Oferta <strong>{keptTitle ? `${keptTitle} (${keptListing?.externalId})` : keptListing?.externalId}</strong> pozostanie aktywna. Pozostałe wskazane oferty zostaną {group.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ? 'zakończone' : 'dezaktywowane'} na tym koncie. Powiązania w Behemocie zostaną zachowane.</p>
            <ul className="list-inside list-disc wrap-anywhere">
              {listingsToDeactivate.map(({ id, externalId }) => {
                const title = previews.get(id)?.data?.title
                return <li key={id}>{title ? `${title} (${externalId})` : `Oferta ${externalId}`}</li>
              })}
            </ul>
          </div>
        ) : (
          <fieldset className="min-w-0 space-y-3">
            <legend className="sr-only">Oferta do zachowania</legend>
            {group.listings.map(({ id, externalId, externalUrl, publicationStatus }) => {
              const query = previews.get(id)
              const preview = query?.data
              const status = preview?.publicationStatus ?? publicationStatus
              const selected = id === keepListingId
              return (
                <div key={id} className={cn('flex flex-col rounded-xl border transition-colors sm:flex-row sm:items-start',
                  selected ? 'border-primary/50 bg-primary/5' : 'hover:bg-muted/30')}>
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 p-3 sm:gap-4 sm:p-4">
                    <input type="radio" name="listing-to-keep" value={id} checked={selected}
                      aria-label={preview?.title ? `Zachowaj ofertę ${preview.title}, ID ${externalId}` : `Zachowaj ofertę ${externalId}`}
                      onChange={() => setKeepListingId(id)} className="mt-1 size-4 shrink-0 accent-primary" />
                    <span className="shrink-0" aria-hidden="true">
                      {query?.isPending ? (
                        <span className="block size-14 rounded-lg bg-muted motion-safe:animate-pulse sm:size-16" />
                      ) : <ProductImage as="span" src={preview?.images[0]} alt="" className="size-14 sm:size-16" lazy />}
                    </span>
                    <span className="block min-w-0 flex-1 space-y-1.5">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="font-medium text-muted-foreground wrap-anywhere">ID {externalId}</span>
                        <span className={cn('rounded px-1.5 py-0.5 font-medium', LISTING_PUBLICATION_STATUS_CLASSES[status])}>
                          {LISTING_PUBLICATION_STATUS_LABELS[status]}
                        </span>
                      </span>
                      {preview ? (
                        <>
                          <span className="block font-semibold wrap-anywhere">{preview.title || 'Brak tytułu w integracji'}</span>
                          <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {preview.price && <span>{preview.price.label ?? 'Cena'} · {formatMarketplaceListingPrice(preview.price)}</span>}
                            {preview.stock && <span>Stan · {preview.stock.available} {preview.stock.unit === 'UNIT' ? 'szt.' : preview.stock.unit}</span>}
                            {preview.externalReference && <span className="wrap-anywhere">SKU · {preview.externalReference}</span>}
                          </span>
                        </>
                      ) : (
                        <span className="block text-sm text-muted-foreground">
                          {query?.isError ? 'Nie udało się pobrać podglądu.' : 'Wczytywanie danych oferty…'}
                        </span>
                      )}
                    </span>
                  </label>
                  {externalUrl && <Button nativeButton={false} variant="ghost" size="sm" className="mr-3 mb-2 self-end sm:mt-3 sm:self-start"
                    render={<a href={externalUrl} target="_blank" rel="noopener noreferrer" aria-label={`Otwórz ofertę ${externalId}`} />}>
                    <ExternalLink aria-hidden="true" /> Otwórz
                  </Button>}
                </div>
              )
            })}
          </fieldset>
        )}

        {syncing && !outcomes && !mutation.error && !mutation.isPending && (
          <p role="status">Poczekaj na zakończenie synchronizacji produktu przed scaleniem ofert.</p>
        )}
        {mutation.error && <p role="alert" className="text-destructive">{mutation.error.message} Sprawdź aktualne dane przed ponowieniem.</p>}
        <DialogFooter>
          {outcomes || mutation.error ? (
            <Button type="button" onClick={onClose}>Zamknij</Button>
          ) : confirming ? (
            <>
              <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setConfirming(false)}>Wróć</Button>
              <Button type="button" variant="destructive" disabled={mutation.isPending || syncing || !keptListing} onClick={() => mutation.mutate()}>
                {mutation.isPending ? 'Scalanie ofert…' : 'Potwierdź i scal oferty'}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={onClose}>Anuluj</Button>
              <Button type="button" disabled={syncing || !keptListing} onClick={() => setConfirming(true)}>Dalej</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
