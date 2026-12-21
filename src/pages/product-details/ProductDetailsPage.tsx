import { ArrowLeft, ChevronRight, EllipsisVertical, Pencil, Store, Trash2, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '@/api/errors'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Spinner } from '@/components/ui/spinner'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { PRODUCT_SIDE_LABELS } from '@/constants/productSides'
import { ListingPreviewFrame } from '@/components/shared/ListingPreviewFrame'
import { ProductBolmaListings } from './components/product/ProductBolmaListings'
import { ProductDetailsEditorDialog } from './components/product/ProductDetailsEditorDialog'
import { ProductImage } from './components/product/ProductImage'
import { ProductIntegrations } from './components/offers/ProductIntegrations'
import { ProductPublication } from './components/offers/publication/ProductPublication'
import { useProductDetails } from './hooks/useProductDetails'
import { formatFitment, formatPrice, hasPendingProductOperations } from './product.utils'

export function ProductDetailsPage() {
  const { id } = useParams()
  const offersRef = useRef<HTMLDivElement>(null)
  const [editingProductId, setEditingProductId] = useState<string | null>(null)
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null)
  const {
    validId, query, deletion, listings, listingDetails, listingErrors,
    checkingPublication, blockedSales, canEdit, canPublish, canRetry, canDelete,
  } = useProductDetails(id)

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
  const managed = !product.isLegacy
  const deleting = Boolean(product.deletionStatus) || deletion.isPending
  const deletionPending = product.deletionStatus === 'PENDING' || deletion.isPending
  const failed = listings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)
  const bolmaFailed = product.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED
  const syncing = hasPendingProductOperations(product)
  const conflicts = managed && (bolmaFailed || failed)
  const productName = product.customName ?? product.title ?? product.sku
  const bolmaCount = product.bolmaListings.length
  const deletionActions = {
    [MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO]: 'Usunięcie szkiców i zakończenie wystawionych ofert.',
    [MARKETPLACE_INTEGRATION_CHANNELS.ERLI]: 'Trwała archiwizacja ofert.',
    [MARKETPLACE_INTEGRATION_CHANNELS.EMAG]: 'Oznaczenie ofert i szkiców jako End of Life (EOL).',
    [MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP]: 'Usunięcie ofert ze sklepu.',
  }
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
        <CardContent className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 py-4 @3xl:grid-cols-[auto_minmax(0,1fr)_auto] @3xl:gap-x-6">
          <ProductImage src={product.imagesUrls[0]} alt={productName} zoomable
            className="size-24 [&>img]:object-cover @md:size-32 @3xl:row-span-2 @3xl:size-40 @5xl:h-44 @5xl:w-56" />
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-semibold wrap-anywhere @3xl:text-2xl">{productName}</h1>
            {productSubtitle && <p className="mt-1 text-sm text-muted-foreground">{productSubtitle}</p>}
          </div>
          <dl className="col-span-full grid grid-cols-2 gap-x-6 gap-y-2 border-t pt-3 @2xl:grid-cols-4 @3xl:col-start-2 @3xl:row-start-2">
            {overviewFields.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-semibold tabular-nums wrap-anywhere">{value ?? 'Nie podano'}</dd>
              </div>
            ))}
          </dl>
          {(canEdit || canDelete) && (
            <div className="col-span-full flex flex-wrap gap-2 @3xl:col-start-3 @3xl:row-start-1 @3xl:justify-end">
              {canEdit && !deleting && ((managed && syncing) || (conflicts && !canRetry)
                ? <Button size="sm" disabled>{syncing && <Spinner aria-hidden="true" />}{syncing ? 'Trwa synchronizacja' : 'Edycja zablokowana'}</Button>
                : managed
                ? <Button nativeButton={false} size="sm" render={<Link to={`/products/${product.id}/edit`} />}>
                  <Pencil aria-hidden="true" /> Edytuj produkt i oferty
                </Button>
                : <Button type="button" size="sm" onClick={() => setEditingProductId(product.id)}>
                  <Pencil aria-hidden="true" /> Edytuj dane
                </Button>
              )}
              {canDelete && (
                <DropdownMenu>
                  <DropdownMenuTrigger disabled={syncing || deletionPending} aria-label="Więcej akcji produktu"
                    render={<Button type="button" variant="outline" size="icon-sm" />}>
                    <EllipsisVertical aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 max-w-(--available-width)">
                    <DropdownMenuItem variant="destructive" onClick={() => {
                      deletion.reset()
                      setDeletingProductId(product.id)
                    }}>
                      <Trash2 aria-hidden="true" /> {deleting ? 'Ponów usuwanie' : 'Usuń produkt'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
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
        ) : managed && (
          <>
            {bolmaCount === 0 && product.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.PENDING && (
              <p role="status" className="border-t px-4 py-2 text-sm text-muted-foreground">Trwa aktualizacja Bolmy.</p>
            )}
            {conflicts && <p role="alert" className="flex items-center gap-2 border-t px-4 py-2 text-sm text-destructive">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              {bolmaFailed && failed ? 'Błąd synchronizacji ofert i Bolmy.' : bolmaFailed ? 'Błąd synchronizacji Bolmy.' : 'Błąd synchronizacji ofert.'}
              {canRetry && canEdit ? ' Zapis produktu ponowi nieudane operacje na włączonych kontach.' : ' Poproś o pomoc osobę z uprawnieniami do edycji produktu i integracji.'}
            </p>}
          </>
        )}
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
            <CardContent ref={offersRef} tabIndex={-1} aria-label="Oferty w integracjach" className="@container space-y-3 py-3">
              {deleting ? null : managed ? (
                <ProductPublication key={product.id} product={product} listings={listings} canPublish={canPublish}
                  checkingListings={checkingPublication} blockedSales={blockedSales} listingErrors={listingErrors} offersRef={offersRef} />
              ) : (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="font-medium">Produkt zaimportowany z innego systemu</p>
                    <p className="mt-1 text-xs text-muted-foreground">Oferty edytujesz osobno w ich szczegółach. Zmiany w katalogu Behemota nie trafiają do wystawionych ofert.</p>
                  </div>
                </div>
              )}
              <ProductIntegrations key={product.id} product={product} listings={listings}
                listingDetails={listingDetails} listingErrors={listingErrors} />
            </CardContent>
          </Card>
          {product.bolmaListings.length > 0 && <ProductBolmaListings product={product} />}
          {(product.listingTemplate || product.description || product.listingContentError) && (
            <Card className="gap-0 py-0">
              <Collapsible defaultOpen={Boolean(product.listingContentError)}>
                <CollapsibleTrigger render={<Button type="button" variant="ghost"
                  className="group h-auto w-full justify-between rounded-none px-4 py-3 font-semibold" />}>
                  Opis ogłoszenia
                  {product.listingContentError && <TriangleAlert className="ml-auto text-destructive" aria-label="Błąd opisu" />}
                  <ChevronRight className="group-aria-expanded:rotate-90" aria-hidden="true" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <CardContent className="border-t py-4">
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
                </CollapsibleContent>
              </Collapsible>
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
          title={deleting ? 'Ponowić usuwanie produktu?' : 'Usunąć produkt?'}
          description={
            <span className="flex items-center gap-3 pt-2 text-left">
              {product.imagesUrls[0] && <ProductImage as="span" src={product.imagesUrls[0]} alt="" className="size-14 shrink-0" />}
              <span className="min-w-0 space-y-1 wrap-anywhere">
                <span className="block text-base leading-snug font-semibold text-foreground">{productName}</span>
                {productName !== product.sku && <span className="block text-xs">SKU: {product.sku}</span>}
              </span>
            </span>
          }
          confirmLabel={deletion.isError || product.deletionStatus === 'FAILED' ? 'Ponów usuwanie' : 'Usuń produkt'}
          pendingLabel="Usuwanie…"
          isPending={deletion.isPending}
          error={deletion.error?.message}
          onOpenChange={(open) => { if (!open) setDeletingProductId(null) }}
          onConfirm={() => { if (!deletionPending && !syncing) deletion.mutate(product.id) }}
        >
          {managed && listings.length > 0 && (
            <p className="text-sm text-muted-foreground">Behemot najpierw sprawdzi powiązane oferty we wszystkich integracjach.</p>
          )}
          <ul className="divide-y rounded-lg border px-3 text-sm text-muted-foreground">
            {managed && Object.values(MARKETPLACE_INTEGRATION_CHANNELS).map((channel) => {
              const count = listings.filter((listing) => listing.channel === channel).length
              if (!count) return null
              return (
                <li key={channel} className="grid gap-1 py-2 sm:grid-cols-[8rem_1fr]">
                  <strong className="font-medium text-foreground">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]} ({count})</strong>
                  <span>{deletionActions[channel]}</span>
                </li>
              )
            })}
            {managed && bolmaCount > 0 && (
              <li className="grid gap-1 py-2 sm:grid-cols-[8rem_1fr]">
                <strong className="font-medium text-foreground">Bolma ({bolmaCount})</strong>
                <span>Usunięcie wpisów z parametrami. Kategorie pozostaną bez zmian.</span>
              </li>
            )}
            {product.isLegacy && (
              <li className="grid gap-1 py-2 sm:grid-cols-[8rem_1fr]">
                <strong className="font-medium text-foreground">Integracje</strong>
                <span>Oferty i wpisy w Bolmie pozostaną bez zmian.</span>
              </li>
            )}
            <li className="grid gap-1 py-2 sm:grid-cols-[8rem_1fr]">
              <strong className="font-medium text-foreground">Behemot</strong>
              <span>{product.isLegacy ? 'Usunięcie produktu i jego powiązań tylko z Behemota.'
                : listings.length || bolmaCount ? 'Usunięcie produktu po potwierdzeniu powyższych operacji.' : 'Usunięcie produktu z katalogu.'}</span>
            </li>
          </ul>
        </ConfirmDialog>
      )}
    </div>
  )
}
