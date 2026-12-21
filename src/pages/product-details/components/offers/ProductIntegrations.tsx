import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, CircleCheck, CircleDashed, Clock3, ExternalLink, Eye, Merge, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES, LISTING_PUBLICATION_STATUS_CLASSES, LISTING_PUBLICATION_STATUS_LABELS } from '@/constants/listingPublicationStatuses'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import type { Product, ProductExternalListing, ProductListingErrors } from '@/types/products/product.types'
import type { MarketplaceListingMergeOutcome } from '@/types/marketplaceIntegrations/offers/offers.types'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS, PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MarketplaceLogo } from '@/pages/integrations/marketplace/components/MarketplaceLogo'
import type { useProductListingDetails } from '../../hooks/useProductListingDetails'
import { formatFitment } from '../../product.utils'
import { MarketplaceListingCreateDialog } from './management/MarketplaceListingCreateDialog'
import { MarketplaceListingDetailsDialog } from './details/MarketplaceListingDetailsDialog'
import { MarketplaceListingsMergeDialog, type MarketplaceListingsMergeGroup } from './management/MarketplaceListingsMergeDialog'
import { ProductIntegrationError } from './ProductIntegrationError'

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
  const [showMergeNotice, setShowMergeNotice] = useState(true)
  const [mergeGroup, setMergeGroup] = useState<MarketplaceListingsMergeGroup | null>(null)
  const [mergeOutcomes, setMergeOutcomes] = useState<Map<string, MarketplaceListingMergeOutcome['status']>>(new Map())
  const { requirePrivilege } = useAccess()
  const canReadDetails = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`)
  const canManageListings = !compact && Boolean(product) && !product?.deletionStatus && canReadDetails
    && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`) && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const canEditProduct = product?.isLegacy === false
    && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const canPrepareOffer = canManageListings && product?.isLegacy === true
  const syncing = product?.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.PENDING
    || product?.externalListings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
  const correctionBlocked = product?.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED
    ? 'Użyj edycji produktu, aby ponowić również aktualizację Bolmy.'
    : syncing ? 'Poczekaj na zakończenie synchronizacji, aby poprawić dane.' : null
  const queryClient = useQueryClient()
  const retryListing = useMutation({
    mutationFn: ({ productId, listingId, action }: { productId: string; listingId: string; action: 'draft' | 'verify' | 'update' }) =>
      action === 'update' ? productApiClient.retryListingUpdate(productId, listingId) : productApiClient.retryListingDraft(productId, listingId, {}),
    onSuccess: (updated, { listingId, action }) => {
      queryClient.setQueryData(['products', updated.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
      if (action === 'verify') {
        void listingDetails?.get(listingId)?.refetch()
        const listing = updated.externalListings.find(({ id }) => id === listingId)
        if (listing?.syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED) {
          toast.add({ type: 'success', title: 'Potwierdzono dane szkicu.' })
        } else {
          toast.add({ type: 'error', title: 'Nie potwierdzono danych szkicu.', description: listing?.lastError ?? undefined })
        }
      }
    },
    onError: (error, { action, productId }) => {
      void queryClient.invalidateQueries({ queryKey: ['products', productId] })
      toast.add({
        type: 'error', title: action === 'verify' ? 'Nie udało się sprawdzić szkicu.' : 'Nie udało się ponowić operacji.', description: error.message,
      })
    },
    retry: false,
  })
  const accountsQuery = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: canPrepareOffer,
    retry: false,
  })
  const linkedAccountIds = new Set(listings.map((listing) => listing.integrationId))
  const accountsWithoutOffers = canPrepareOffer
    ? accountsQuery.data?.filter((account) => account.isEnabled && !linkedAccountIds.has(account.id)) ?? []
    : []
  const groupsByAccount = new Map<string, MarketplaceListingsMergeGroup>()
  if (canManageListings) {
    for (const listing of listings) {
      const details = listingDetails?.get(listing.id)
      if (!listing.integration.isEnabled || !listing.externalId || listing.publicationStatus !== LISTING_PUBLICATION_STATUSES.ACTIVE
        || details?.isFetching || details?.isPaused || mergeOutcomes.has(listing.id)) continue

      const group = groupsByAccount.get(listing.integrationId)
      if (group) group.listings.push(listing)
      else groupsByAccount.set(listing.integrationId, {
        integrationId: listing.integrationId, accountName: listing.integration.name, channel: listing.channel, listings: [listing],
      })
    }
  }
  const mergeGroups = [...groupsByAccount.values()].filter((group) => group.listings.length > 1)
  const channels = Object.values(MARKETPLACE_INTEGRATION_CHANNELS).filter((channel) =>
    listings.some((listing) => listing.channel === channel) || accountsWithoutOffers.some((account) => account.channel === channel),
  )

  function openMerge(group: MarketplaceListingsMergeGroup) {
    setShowMergeNotice(false)
    setMergeGroup(group)
  }

  const grouped = !compact && product && product.productFitments.length > 1 && listings.length > 0
  const sections: { id: string; label: string; primary: boolean; offers: ProductExternalListing[] }[] = []
  if (grouped) {
    const byFitment = new Map<string, ProductExternalListing[]>()
    for (const fitment of product.productFitments) {
      const offers: ProductExternalListing[] = []
      byFitment.set(fitment.id, offers)
      sections.push({ id: fitment.id, label: formatFitment(fitment) || 'Dopasowanie bez nazwy', primary: fitment.isPrimary, offers })
    }
    sections.sort((a, b) => Number(b.primary) - Number(a.primary))
    const shared: ProductExternalListing[] = []
    const unassigned: ProductExternalListing[] = []
    for (const listing of listings) {
      const offers = listing.fitmentIds.length > 1 ? shared : byFitment.get(listing.fitmentIds[0]) ?? unassigned
      offers.push(listing)
    }
    sections.push(
      { id: 'shared', label: 'Oferty dla wielu dopasowań', primary: false, offers: shared },
      { id: 'unassigned', label: 'Oferty bez dopasowania', primary: false, offers: unassigned },
    )
  }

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
                const details = listingDetails?.get(listing.id)
                const canOpenDetails = canReadDetails && Boolean(listing.externalId)
                const failed = listing.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED
                const verifyDraft = listing.canVerifyDraft && PRODUCT_PUBLICATION_CHANNELS.has(listing.channel)
                const canResolve = canEditProduct && canManageListings && failed && listing.integration.isEnabled && PRODUCT_PUBLICATION_CHANNELS.has(listing.channel)
                const awaitingDeactivation = listing.publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE && mergeOutcomes.get(listing.id) === 'accepted'
                const fitments = (!grouped || listing.fitmentIds.length > 1) && product?.productFitments.filter(({ id }) => listing.fitmentIds.includes(id)).map(formatFitment).join(' · ')
                const savedError = listing.lastError?.trim()
                const shownMessages = new Set([savedError, ...(savedError?.split('\n').map((line) => line.trim()) ?? [])])
                const messages = details?.isSuccess && !details.isFetching ? details.data.messages.filter(({ message }) => {
                  const text = message.trim()
                  if (shownMessages.has(text)) return false
                  shownMessages.add(text)
                  return true
                }) : []
                const status = details?.isFetching || details?.isPaused ? LISTING_PUBLICATION_STATUSES.UNKNOWN : listing.publicationStatus
                const syncLabel = listing.syncStatus === INTEGRATION_SYNC_STATUSES.PENDING
                  ? listing.externalId ? 'Aktualizacja oferty w toku' : 'Szkic w przygotowaniu'
                  : !failed ? null : listing.canRetryUpdate ? 'Błąd aktualizacji oferty'
                    : verifyDraft ? 'Błąd potwierdzenia szkicu' : !listing.externalId ? 'Błąd utworzenia szkicu' : 'Błąd synchronizacji'
                let statusLabel = LISTING_PUBLICATION_STATUS_LABELS[status]
                if (details?.isFetching) statusLabel = 'Sprawdzanie…'
                else if (details?.isPaused) statusLabel = 'Oczekiwanie na połączenie'
                else if (details?.isError) statusLabel = 'Status niepotwierdzony'
                else if (awaitingDeactivation) statusLabel = 'Zlecono dezaktywację'

                return (
                  <li key={listing.id} className="space-y-2.5 px-3 py-3 sm:px-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium wrap-anywhere">{listing.integration.name}</p>
                        {fitments && <p className="text-sm text-muted-foreground wrap-anywhere">{fitments}</p>}
                        <p className="text-xs text-muted-foreground wrap-anywhere">ID: {listing.externalId ?? 'Jeszcze nie nadano'}</p>
                      </div>
                      {listing.externalId && <span className={cn('rounded-md px-2 py-1 text-xs font-medium', LISTING_PUBLICATION_STATUS_CLASSES[status])}>
                        {statusLabel}
                      </span>}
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
                    {product && canEditProduct && canManageListings && (listing.canRetryUpdate || verifyDraft || listing.canRetryPending) && listing.integration.isEnabled && (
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
        onCompleted={(outcomes) => setMergeOutcomes((previous) => {
          const next = new Map(previous)
          for (const { listingId, status } of outcomes) {
            if (status !== 'failed') next.set(listingId, status)
          }
          return next
        })} />
    )}
    {selectedListing && <MarketplaceListingDetailsDialog key={selectedListing.id} listing={selectedListing}
      allowPublication={!product?.deletionStatus && (product?.isLegacy !== false || !PRODUCT_PUBLICATION_CHANNELS.has(selectedListing.channel))}
      allowEdit={!product?.deletionStatus && (product?.isLegacy !== false)}
      onClose={() => setSelectedListingId(null)} />}
  </>
}
