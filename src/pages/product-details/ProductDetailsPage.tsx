import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Store, Trash2, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { ApiError } from '@/api/errors'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { LISTING_PUBLICATION_STATUSES } from '@/constants/listingPublicationStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { PRODUCT_SIDE_LABELS } from '@/constants/productSides'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { ListingPreviewFrame } from '@/pages/product-listing-templates/components/TemplatePreview'
import { ProductBolmaListings } from './components/product/ProductBolmaListings'
import { ProductDetailsEditorDialog } from './components/product/ProductDetailsEditorDialog'
import { ProductImage } from './components/product/ProductImage'
import { ProductIntegrations } from './components/offers/ProductIntegrations'
import { ProductPublication } from './components/offers/publication/ProductPublication'
import { useProductListingDetails } from './hooks/useProductListingDetails'
import { formatFitment, formatPrice, hasPendingProductOperations, supportsProductPublication } from './product.utils'

export function ProductDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const offersRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const [editingProductId, setEditingProductId] = useState<string | null>(null)
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null)
  const { requirePrivilege } = useAccess()
  const canEdit = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const canReadListings = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`)
    && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`)
  const canPublish = canEdit && canReadListings && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const validId = z.uuid().safeParse(id).success
  const query = useQuery({
    queryKey: ['products', id],
    queryFn: ({ signal }) => productApiClient.get(id!, signal),
    enabled: validId,
    retry: false,
    refetchInterval: ({ state }) => !state.error && state.data && hasPendingProductOperations(state.data) ? 3000 : false,
  })
  const listingDetails = useProductListingDetails(query.data?.externalListings, validId && canReadListings && !query.data?.deletionStatus)
  const errors = query.data?.externalListings.flatMap(({ id, lastError }) => lastError ? [[id, lastError]] : []) ?? []
  const listingErrors = useQuery({
    queryKey: ['product-listing-errors', id, errors],
    queryFn: ({ signal }) => productApiClient.getListingErrors(id!, signal),
    enabled: validId && errors.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const deletion = useMutation({
    mutationFn: productApiClient.remove,
    retry: false,
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onSuccess: (_, productId) => {
      void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
      void queryClient.invalidateQueries({ queryKey: ['products', productId], exact: true, refetchType: 'none' })
      toast.add({ type: 'success', title: 'Usunięto produkt.' })
      void navigate('/products', { replace: true })
    },
  })
  if (!validId) return <p role="alert">Niepoprawny identyfikator produktu.</p>
  if (query.error && (!query.data || (query.error instanceof ApiError && query.error.status === 404))) return <div className="space-y-3">
    <p role="alert" className="text-destructive">
      {query.error.message}
    </p>
    <Button onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
    <Button nativeButton={false} variant="outline" render={<Link to="/products" />}>Wróć do produktów</Button>
  </div>
  if (!query.data) return <ListSkeleton message="Wczytywanie produktu…" />

  const product = query.data
  const listings = product.externalListings.map((listing) => {
    const details = listingDetails.get(listing.id)
    if (details?.isError) return { ...listing, publicationStatus: LISTING_PUBLICATION_STATUSES.UNKNOWN }
    return details?.data ? { ...listing, publicationStatus: details.data.publicationStatus } : listing
  })
  const checkingPublication = listings.some(({ id, channel }) =>
    supportsProductPublication(channel) && listingDetails.get(id)?.isFetching,
  )
  const managed = product.isManagedByBehemot && !product.isLegacy
  const deleting = Boolean(product.deletionStatus) || deletion.isPending
  const deletionPending = product.deletionStatus === 'PENDING' || deletion.isPending
  const failed = listings.filter(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.FAILED).length
  const pending = listings.filter(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING).length
  const synced = listings.filter(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.SYNCED).length
  const bolmaFailed = product.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED
  const syncing = hasPendingProductOperations(product)
  const conflicts = managed && (bolmaFailed || failed > 0)
  const canRetry = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const canDelete = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.DELETE}`)
    && (product.isLegacy || (!listings.length && !product.bolmaListings.length && !product.deletionStatus)
      || requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`))
  const productName = product.customName ?? product.title ?? product.sku
  const listingChannels = new Set(product.externalListings.map(({ channel }) => channel))
  const bolmaCount = product.bolmaListings.length
  const deleteDescription = listingChannels.size > 0 || bolmaCount > 0
    ? [
      listingChannels.size > 0 && 'Behemot najpierw sprawdzi powiązane oferty we wszystkich integracjach.',
      listingChannels.has(MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO) && 'W Allegro usunie szkice i zakończy wystawione oferty.',
      listingChannels.has(MARKETPLACE_INTEGRATION_CHANNELS.ERLI) && 'Oferty ERLI trwale zarchiwizuje.',
      listingChannels.has(MARKETPLACE_INTEGRATION_CHANNELS.EMAG) && 'W eMAG oznaczy oferty i szkice jako End of Life (EOL).',
      listingChannels.has(MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) && 'Oferty PrestaShop usunie.',
      bolmaCount > 0 && `Z katalogu Bolmy usunie powiązane wpisy (${bolmaCount}) wraz z parametrami. Kategorie pozostaną bez zmian.`,
      'Produkt zostanie usunięty z Behemota po potwierdzeniu operacji przez integracje.',
    ].filter(Boolean).join(' ')
    : 'Produkt zostanie usunięty z Behemota.'
  const productSubtitle = [product.producer?.name, product.department?.name].filter(Boolean).join(' · ')
  const dimensions = [product.length, product.width, product.height]
  const overviewFields = [
    { label: 'Cena', value: formatPrice(product.price) },
    { label: 'Stan magazynowy', value: product.quantity === null ? 'Nie podano' : `${product.quantity} szt.` },
    { label: 'SKU', value: product.sku },
    { label: 'EAN', value: product.ean },
  ]
  const detailFields = [
    { label: 'OEM', value: product.oem.join(', ') || null },
    { label: 'Strona', value: product.side === null ? null : PRODUCT_SIDE_LABELS[product.side] },
    { label: 'Magazyn', value: product.warehouse?.name },
    { label: 'Lokalizacja', value: product.warehouseLocation },
    { label: 'Waga', value: product.weight === null ? null : `${product.weight} kg` },
    { label: 'Długość × szerokość × wysokość', value: dimensions.some((value) => value !== null) ? `${dimensions.map((value) => value ?? '—').join(' × ')} cm` : null },
    { label: 'Szablon ogłoszenia', value: product.listingTemplate?.name },
    { label: 'Dodano', value: new Date(product.createdAt).toLocaleString('pl-PL') },
    { label: 'Zaktualizowano', value: new Date(product.updatedAt).toLocaleString('pl-PL') },
  ]

  return (
    <div className="@container space-y-5">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to="/products" />}>
        <ArrowLeft aria-hidden="true" /> Wróć do produktów
      </Button>
      {query.isRefetchError && deletingProductId !== id && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
          <p role="alert" className="text-sm text-destructive">Nie udało się odświeżyć produktu. {query.error.message}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
        </div>
      )}

      <Card className="gap-0 py-0">
        <CardContent className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 py-4 @3xl:grid-cols-[auto_minmax(0,1fr)_auto]">
          <ProductImage src={product.imagesUrls[0]} alt={productName} className="size-16 @3xl:size-24" />
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-semibold wrap-anywhere @3xl:text-2xl">{productName}</h1>
            {productSubtitle && <p className="mt-1 text-sm text-muted-foreground">{productSubtitle}</p>}
          </div>
          {(canEdit || canDelete) && (
            <div className="col-span-full flex flex-wrap gap-2 @3xl:col-span-1 @3xl:justify-end">
              {canEdit && !deleting && ((managed && syncing) || (conflicts && !canRetry)
                ? <Button size="sm" disabled>{syncing ? 'Trwa synchronizacja' : 'Edycja zablokowana'}</Button>
                : managed
                ? <Button nativeButton={false} size="sm" render={<Link to={`/products/${product.id}/edit`} />}>
                  <Pencil aria-hidden="true" /> Edytuj produkt i oferty
                </Button>
                : <Button type="button" size="sm" onClick={() => setEditingProductId(product.id)}>
                  <Pencil aria-hidden="true" /> Edytuj dane
                </Button>
              )}
              {canDelete && (
                <Button type="button" variant="destructive" size="sm" disabled={syncing || deletionPending} onClick={() => {
                  deletion.reset()
                  setDeletingProductId(product.id)
                }}>
                  <Trash2 aria-hidden="true" /> {deletionPending ? 'Usuwanie…' : deleting ? 'Ponów usuwanie' : 'Usuń produkt'}
                </Button>
              )}
            </div>
          )}
        </CardContent>
        {deleting ? (
          <div role={deletionPending ? 'status' : 'alert'} className="space-y-1 border-t px-4 py-3 text-sm">
            <p className="font-medium">{deletionPending ? 'Trwa usuwanie produktu.' : 'Nie zakończono usuwania produktu.'}</p>
            {!deletionPending && <p className="text-destructive wrap-anywhere">{product.deletionError}</p>}
            <p>Edycja i publikacja są zablokowane.{!deletionPending && (canDelete
              ? ' Ponów usuwanie, aby sprawdzić pozostałe powiązania i dokończyć operację.'
              : ' Poproś osobę z uprawnieniami do usuwania produktu i edycji integracji o dokończenie operacji.')}</p>
          </div>
        ) : managed && (syncing || conflicts) && (
          <div role={conflicts ? 'alert' : 'status'} className="space-y-1 border-t px-4 py-3 text-sm">
            {(pending > 0 || failed > 0) && <p className="font-medium">
              Synchronizacja ofert · Potwierdzone {synced} z {listings.length} · W toku {pending} · Błędy {failed}
            </p>}
            {product.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.PENDING && <p>Trwa aktualizacja Bolmy.</p>}
            {bolmaFailed && <p className="text-destructive">Aktualizacja Bolmy nie powiodła się.</p>}
            {conflicts && <p>{canRetry && canEdit
              ? 'Popraw dane w edycji produktu. Zapis ponowi nieudane operacje na włączonych kontach. Możesz też ponowić pojedynczą operację poniżej.'
              : 'Poproś osobę z uprawnieniami do edycji produktu i integracji o ponowienie synchronizacji.'}</p>}
          </div>
        )}
        <dl className="grid grid-cols-2 gap-3 border-t bg-muted/40 px-4 py-3 @2xl:grid-cols-4">
          {overviewFields.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 font-semibold tabular-nums wrap-anywhere">{value ?? 'Nie podano'}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(16rem,0.5fr)]">
        <div className="min-w-0 space-y-4">
          <Card className="min-w-0 gap-0 py-0">
            <CardHeader className="border-b bg-muted/40 py-3">
              <CardTitle className="flex items-center gap-2">
                <Store aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                Oferty w integracjach
              </CardTitle>
            </CardHeader>
            <CardContent ref={offersRef} tabIndex={-1} aria-label="Oferty w integracjach" className="@container space-y-4 py-4">
              {deleting ? null : managed ? (
                <ProductPublication key={product.id} product={product} listings={listings} canPublish={canPublish}
                  checkingListings={checkingPublication} listingErrors={listingErrors.data} offersRef={offersRef} />
              ) : product.isLegacy ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="font-medium">Produkt zaimportowany z innego systemu</p>
                    <p className="mt-1 text-xs text-muted-foreground">Oferty edytujesz osobno w ich szczegółach. Zmiany w katalogu Behemota nie trafiają do wystawionych ofert.</p>
                  </div>
                </div>
              ) : <p className="text-muted-foreground">Każdą powiązaną ofertę edytujesz w jej szczegółach.</p>}
              <ProductIntegrations key={product.id} product={product} listings={listings}
                listingDetails={listingDetails} listingErrors={listingErrors.data} />
            </CardContent>
          </Card>
          {product.bolmaListings.length > 0 && <ProductBolmaListings product={product} />}
          {(product.listingTemplate || product.description || product.listingContentError) && (
            <Card className="gap-0 py-0">
              <CardHeader className="border-b bg-muted/40 py-3">
                <CardTitle>Opis ogłoszenia</CardTitle>
              </CardHeader>
              <CardContent className="py-4">
                {product.listingContentError ? (
                  <div role="alert" className="space-y-1">
                    <p className="font-medium text-destructive">Nie udało się wygenerować opisu z szablonu.</p>
                    <p className="text-muted-foreground wrap-anywhere">{product.listingContentError}</p>
                  </div>
                ) : product.description ? (
                  <ListingPreviewFrame data={{ description: product.description }} title="Podgląd opisu ogłoszenia" />
                ) : (
                  <p className="text-muted-foreground">Brak opisu ogłoszenia.</p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="min-w-0 space-y-4" aria-label="Dane katalogowe produktu">
          <Card className="gap-0 py-0">
            <CardHeader className="border-b bg-muted/40 py-3">
              <CardTitle>Dane produktu</CardTitle>
            </CardHeader>
            <CardContent className="py-2">
              <dl className="divide-y">
                {detailFields.map(({ label, value }) => (
                  <div key={label} className="grid grid-cols-2 items-baseline gap-3 py-2">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium wrap-anywhere">{value ?? 'Nie podano'}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card className="gap-0 py-0">
            <CardHeader className="border-b bg-muted/40 py-3">
              <CardTitle>Dopasowania katalogowe</CardTitle>
            </CardHeader>
            <CardContent className="py-3">
              {product.productFitments.length > 0 ? (
                <ul className="divide-y">
                  {product.productFitments.map((fitment) => (
                    <li key={fitment.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                      <div className="min-w-0 wrap-anywhere">
                        <p>{formatFitment(fitment)}</p>
                        {!fitment.carGeneration && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {fitment.carModel ? 'Bez określonych lat produkcji' : 'Dopasowanie na poziomie marki'}
                          </p>
                        )}
                      </div>
                      {fitment.isPrimary && <span className="shrink-0 rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">Główne</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-muted-foreground">Nie przypisano pojazdów.</p>}
            </CardContent>
          </Card>

          {product.internalNote && (
            <Card className="gap-0 py-0">
              <CardHeader className="border-b bg-muted/40 py-3">
                <CardTitle>Notatka wewnętrzna</CardTitle>
              </CardHeader>
              <CardContent className="py-3">
                <p className="whitespace-pre-wrap wrap-anywhere">{product.internalNote}</p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
      {canEdit && !deleting && editingProductId === product.id && (
        <ProductDetailsEditorDialog key={product.id} product={product} onClose={() => setEditingProductId(null)} />
      )}
      {canDelete && deletingProductId === product.id && (!syncing || deletion.isPending) && (
        <ConfirmDialog
          open
          variant="destructive"
          title={`Usunąć produkt „${productName}”?`}
          description={product.isLegacy
            ? 'Produkt i jego powiązania zostaną usunięte tylko z Behemota. Oferty w integracjach i wpisy w Bolmie pozostaną bez zmian.'
            : deleteDescription}
          confirmLabel={deletion.isError || product.deletionStatus === 'FAILED' ? 'Ponów usuwanie' : 'Usuń produkt'}
          pendingLabel="Usuwanie…"
          isPending={deletion.isPending}
          error={deletion.error?.message}
          onOpenChange={(open) => { if (!open) setDeletingProductId(null) }}
          onConfirm={() => { if (!deletionPending && !syncing) deletion.mutate(product.id) }}
        />
      )}
    </div>
  )
}
