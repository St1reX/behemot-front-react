import { ChevronRight, CircleCheck, CircleDashed, Clock3, ExternalLink, Eye, Merge, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import type { MarketplaceListingsMergeGroup, Product, ProductExternalListing, ProductListingErrors } from '@/types/products/product.types'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { MarketplaceLogo } from '@/pages/integrations/marketplace/components/MarketplaceLogo'
import type { useProductListingDetails } from '../../hooks/useProductListingDetails'
import { useProductIntegrations } from '../../hooks/useProductIntegrations'
import { formatFitment, groupListingsByFitment } from '../../product.utils'
import { MarketplaceListingCreateDialog } from './management/MarketplaceListingCreateDialog'
import { MarketplaceListingDetailsDialog } from './details/MarketplaceListingDetailsDialog'
import { MarketplaceListingsMergeDialog } from './management/MarketplaceListingsMergeDialog'
import { ProductIntegrationError } from './ProductIntegrationError'
import { MarketplaceListingStatus } from './publication/MarketplaceListingStatus'

const offerCountPluralRules = new Intl.PluralRules('pl')

export function ProductIntegrations({ listings, compact = false, product, listingDetails, listingErrors }: {
  listings: ProductExternalListing[]
  compact?: boolean
  product?: Product
  listingDetails?: ReturnType<typeof useProductListingDetails>
  listingErrors?: ProductListingErrors
}) {
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null)
  const selectedListing = listings.find(({ id }) => id === selectedListingId)
  const {
    accountsQuery, accountsWithoutOffers, channels, canPrepareOffer, canManageListings,
    mergeGroups, mergeGroup, setMergeGroup, openMerge, showMergeNotice, setShowMergeNotice, completeMerge,
    getListingState, retryListing, syncing, correctionBlocked,
  } = useProductIntegrations(listings, compact, product, listingDetails)

  const grouped = !compact && product && product.productFitments.length > 1 && listings.length > 0
  const sections = grouped ? groupListingsByFitment(product, listings) : []

  function renderMergeButton(group: MarketplaceListingsMergeGroup) {
    return (
      <Button key={group.integrationId} type="button" variant="outline" size="sm"
        className={cn('h-auto min-h-7 whitespace-normal', !grouped && 'w-full justify-start')} onClick={() => openMerge(group)}>
        <Merge aria-hidden="true" /> Scal oferty na koncie {group.accountName}
        {grouped && ` · ${MARKETPLACE_INTEGRATION_CHANNEL_LABELS[group.channel]}`}
      </Button>
    )
  }

  function renderChannels(rows: ProductExternalListing[], includeAccounts = false) {
    return channels.map((channel) => {
      const offers = rows.filter((listing) => listing.channel === channel)
      const accounts = includeAccounts ? accountsWithoutOffers.filter((account) => account.channel === channel) : []
      if (!offers.length && !accounts.length) return null
      const active = offers.filter((listing) => listing.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE).length
      const checking = offers.some(({ id }) => listingDetails?.get(id)?.isFetching)
      const failed = offers.some((listing) => listing.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)
      const synced = offers.length > 0 && offers.every((listing) => Boolean(listing.externalId) && listing.syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED)
      const imported = synced && offers.every((listing) => listing.lastSyncedAt === null && listing.lastImportedAt !== null)
      const pending = offers.some((listing) => listing.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
      const Icon = failed ? TriangleAlert : pending ? Clock3 : synced ? CircleCheck : CircleDashed
      const label = failed && offers.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED)
        ? 'Częściowa synchronizacja. Sprawdź błędy ofert.' : failed ? 'Błąd synchronizacji' : pending ? 'Synchronizacja w toku' : imported ? 'Pobrano / powiązano' : synced ? 'Synchronizacja zakończona' : offers.length ? 'Powiązane oferty' : 'Brak ofert'
      const channelName = MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]

      if (compact) {
        return (
          <div
            key={channel}
            title={`${channelName} · ${label} · aktywne oferty ${active}/${offers.length}`}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border bg-muted/30 px-2 py-0.5 text-xs',
              failed && 'border-destructive/25 text-destructive',
            )}
          >
            <Icon aria-hidden="true" className="size-3 shrink-0" />
            <span className="font-medium">{channelName}</span>
            <span className="tabular-nums" aria-hidden="true">{active}/{offers.length}</span>
            <span className="sr-only">{label}. Aktywne oferty: {active} z {offers.length} powiązań.</span>
          </div>
        )
      }

      return (
        <div key={channel} className={cn('min-w-0 overflow-hidden rounded-lg border', failed && 'border-destructive/25')}>
          <div className="space-y-2 bg-muted/40 px-3 py-3 sm:px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-md bg-card">
                  <MarketplaceLogo channel={channel} className="size-4 object-contain" />
                </span>
                {channelName}
              </h3>
              {checking ? (
                <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Spinner aria-hidden="true" className="size-3.5" /> Sprawdzanie ofert…
                </span>
              ) : offers.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{active} z {offers.length} aktywnych</span>}
            </div>
            <p className={cn('flex items-center gap-1.5 text-xs', failed ? 'text-destructive' : 'text-muted-foreground')}>
              <Icon aria-hidden="true" className="size-3.5 shrink-0" />
              {label}
            </p>
            {failed && <p className="text-xs text-muted-foreground">Tłumaczenie automatyczne komunikatów może być niedokładne.</p>}
            {!grouped && mergeGroups.filter((group) => group.channel === channel).map(renderMergeButton)}
          </div>
          {offers.length > 0 && (
            <ul className="divide-y border-t">
              {offers.map((listing) => {
                const {
                  details, canOpenDetails, failed, verifyDraft, canRetry, canResolve, messages, status, syncLabel, statusLabel,
                } = getListingState(listing)
                const fitments = (!grouped || listing.fitmentIds.length > 1) && product?.productFitments.filter(({ id }) => listing.fitmentIds.includes(id)).map(formatFitment).join(' · ')

                return (
                  <li key={listing.id} className="space-y-2.5 px-3 py-3 sm:px-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium wrap-anywhere">{listing.integration.name}</p>
                        {fitments && <p className="text-sm text-muted-foreground wrap-anywhere">{fitments}</p>}
                        <p className="text-xs text-muted-foreground wrap-anywhere">ID: {listing.externalId ?? 'Jeszcze nie nadano'}</p>
                      </div>
                      {listing.externalId && <MarketplaceListingStatus publicationStatus={status}
                        emagSaleStatus={details?.data?.emagSaleStatus} statusLabel={statusLabel} />}
                    </div>
                    <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                      <p>Ostatni import: {listing.lastImportedAt ? new Date(listing.lastImportedAt).toLocaleString('pl-PL') : 'Brak danych'}</p>
                      {listing.lastSyncedAt && <p>Synchronizacja treści: {new Date(listing.lastSyncedAt).toLocaleString('pl-PL')}</p>}
                    </div>
                    {syncLabel && <p className={cn('text-sm font-medium', failed ? 'text-destructive' : 'text-muted-foreground')}>{syncLabel}</p>}
                    {listing.lastError && <ProductIntegrationError message={listing.lastError} translation={listingErrors?.[listing.id]} />}
                    {details?.error && !details.isFetching && (
                      <div className="space-y-2">
                        <p role="alert" className="text-sm text-destructive wrap-anywhere">
                          Nie udało się odświeżyć oferty. {details.error.message}
                        </p>
                        <Button type="button" variant="outline" size="sm" onClick={() => { void details.refetch() }}>Ponów sprawdzenie</Button>
                      </div>
                    )}
                    {messages.length > 0 && (
                      <ul className="space-y-1.5">
                        {messages.map(({ type, message }) => (
                          <li key={message} className={cn('text-sm wrap-anywhere',
                            type === 'error' ? 'text-destructive' : 'text-amber-700 dark:text-amber-400')}>
                            {message}
                          </li>
                        ))}
                      </ul>
                    )}
                    {product && canRetry && (
                      <Button type="button" variant="outline" size="sm" disabled={retryListing.isPending || (syncing && !listing.canRetryPending)}
                        onClick={() => retryListing.mutate({ productId: product.id, listingId: listing.id, action: verifyDraft ? 'verify' : listing.externalId ? 'update' : 'draft' })}>
                        {retryListing.isPending && retryListing.variables.listingId === listing.id && <Spinner aria-hidden="true" />}
                        {listing.canRetryPending ? 'Sprawdź i ponów przerwane zadanie' : verifyDraft ? 'Sprawdź szkic ponownie' : 'Ponów aktualizację oferty'}
                      </Button>
                    )}
                    {!product?.deletionStatus && (failed || listing.lastError) && <p className="text-sm text-muted-foreground">
                      {!listing.integration.isEnabled ? 'Włącz konto integracji, aby ponowić operację.' : canResolve && correctionBlocked ? correctionBlocked : product && canResolve ? (
                        <Link className="font-medium text-primary underline underline-offset-2" to={`/products/${product.id}/edit`}
                          state={{ retryListingId: listing.id }}>{listing.externalId ? 'Popraw ustawienia oferty' : 'Popraw ustawienia szkicu'}</Link>
                      ) : 'Poproś administratora o poprawienie danych produktu lub ustawień integracji.'}
                    </p>}
                    {(canOpenDetails || listing.externalUrl) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        {canOpenDetails && <Button type="button" variant="outline" size="sm" onClick={() => setSelectedListingId(listing.id)}>
                          <Eye aria-hidden="true" /> Szczegóły oferty
                        </Button>}
                        {listing.externalUrl && <Button nativeButton={false} variant="link" size="sm" className="px-0" render={<a href={listing.externalUrl} target="_blank" rel="noopener noreferrer" />}>
                          <ExternalLink aria-hidden="true" /> Otwórz ofertę
                        </Button>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {product && accounts.map((account) => (
            <div key={account.id} className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-3 sm:px-4">
              <p className="min-w-0 text-sm font-medium wrap-anywhere">{account.name}</p>
              <MarketplaceListingCreateDialog account={account} product={product} />
            </div>
          ))}
        </div>
      )
    })
  }

  return <><div className={compact ? 'flex flex-wrap gap-1.5' : 'grid items-start gap-3 @2xl:grid-cols-2'}>
    {channels.length === 0 && (!canPrepareOffer || accountsQuery.isSuccess) && (
      <p className={compact ? 'text-xs text-muted-foreground' : 'col-span-full rounded-lg border border-dashed px-4 py-5 text-sm text-muted-foreground'}>
        {compact ? 'Brak ofert' : 'Ten produkt nie ma powiązanych ofert.'}
      </p>
    )}
    {canPrepareOffer && accountsQuery.isPending && (
      <p role="status" className="col-span-full text-sm text-muted-foreground">Wczytywanie kont integracji…</p>
    )}
    {canPrepareOffer && accountsQuery.isError && (
      <div className="col-span-full flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-destructive">Nie udało się wczytać kont integracji.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { void accountsQuery.refetch() }}>Ponów</Button>
      </div>
    )}
    {grouped ? <>
      {mergeGroups.length > 0 && (
        <div className="col-span-full flex flex-wrap gap-2">
          {mergeGroups.map(renderMergeButton)}
        </div>
      )}
      {sections.filter(({ offers }) => offers.length).map(({ id, label, primary, offers }, index) => {
        const active = offers.filter((offer) => offer.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE).length
        const pending = offers.filter((offer) => offer.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING).length
        const problems = offers.filter((offer) => {
          const details = listingDetails?.get(offer.id)
          return offer.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED || offer.lastError || details?.isError || details?.data?.messages.length
        }).length
        return (
          <Collapsible key={id} defaultOpen={index === 0} className="col-span-full min-w-0 overflow-hidden rounded-xl border">
            <CollapsibleTrigger render={<Button type="button" variant="ghost"
              className="group/fitment h-auto min-h-14 w-full justify-start gap-3 rounded-none whitespace-normal px-3 py-3 text-left sm:px-4" />}>
              <ChevronRight aria-hidden="true" className="shrink-0 text-muted-foreground group-aria-expanded/fitment:rotate-90" />
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <span className="font-semibold wrap-anywhere">{label}
                  {primary && <span className="ml-2 text-xs font-normal text-muted-foreground">Główne dopasowanie</span>}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
                  <span>Aktywne: {active}/{offers.length}</span>
                  {pending > 0 && <span className="flex items-center gap-1"><Clock3 aria-hidden="true" /> W toku: {pending}</span>}
                  {problems > 0 && <span className="flex items-center gap-1 text-destructive">
                    <TriangleAlert aria-hidden="true" /> Wymaga uwagi: {problems}
                  </span>}
                </span>
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent className="grid items-start gap-3 border-t p-3 @2xl:grid-cols-2">
              {renderChannels(offers)}
            </CollapsibleContent>
          </Collapsible>
        )
      })}
      {accountsWithoutOffers.length > 0 && <>
        <h3 className="col-span-full font-semibold">Konta bez ofert</h3>
        {renderChannels([], true)}
      </>}
    </> : renderChannels(listings, true)}
  </div>
    {showMergeNotice && mergeGroups.length > 0 && (
      <Dialog open onOpenChange={setShowMergeNotice}>
        <DialogContent showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-2xl p-0 shadow-xl sm:max-w-lg">
          <DialogHeader className="flex-row items-start gap-3.5 px-5 pt-5 pb-4 sm:px-6 sm:pt-6 sm:pb-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
              <Merge className="size-5" />
            </span>
            <div className="min-w-0 space-y-1.5">
              <DialogTitle className="text-xl leading-tight font-semibold tracking-tight">Oferty do scalenia</DialogTitle>
              <DialogDescription className="leading-relaxed">Wybierz konto, aby zostawić na nim jedną aktywną ofertę tego produktu.</DialogDescription>
            </div>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto px-5 pb-5 sm:px-6">
            <ul className="divide-y rounded-xl border">
              {mergeGroups.map((group) => (
                <li key={group.integrationId} className="p-1">
                  <Button type="button" variant="ghost" onClick={() => openMerge(group)}
                    className="h-auto min-h-14 w-full justify-start gap-3 px-2.5 py-2 text-left whitespace-normal sm:px-3">
                    <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md bg-white px-1.5" aria-hidden="true">
                      <MarketplaceLogo channel={group.channel} className="h-6 w-full object-contain" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug font-semibold wrap-anywhere">{group.accountName}</span>
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[group.channel]} · {group.listings.length} {offerCountPluralRules.select(group.listings.length) === 'few' ? 'aktywne oferty' : 'aktywnych ofert'}
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground group-hover/button:text-foreground" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter className="m-0 flex-row justify-end rounded-none bg-muted/25 px-5 py-3 sm:px-6">
            <Button type="button" variant="ghost" onClick={() => setShowMergeNotice(false)}>Może później</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}
    {canManageListings && product && mergeGroup && (
      <MarketplaceListingsMergeDialog group={mergeGroup} productId={product.id} onClose={() => setMergeGroup(null)}
        onCompleted={completeMerge} />
    )}
    {selectedListing && <MarketplaceListingDetailsDialog key={selectedListing.id} listing={selectedListing}
      allowPublication={!product?.deletionStatus && (product?.isLegacy !== false || !PRODUCT_PUBLICATION_CHANNELS.has(selectedListing.channel))}
      allowEdit={!product?.deletionStatus && (product?.isLegacy !== false)}
      onClose={() => setSelectedListingId(null)} />}
  </>
}
