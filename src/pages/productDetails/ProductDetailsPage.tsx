import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { PRODUCT_SIDE_LABELS } from '@/constants/productSides'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { ProductDetailsEditorDialog } from './components/ProductDetailsEditorDialog'
import { ProductImage } from './components/ProductImage'
import { ProductIntegrations } from './components/offers/ProductIntegrations'
import { formatFitment, formatPrice } from './product.utils'

export function ProductDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editingProductId, setEditingProductId] = useState<string | null>(null)
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null)
  const { requirePrivilege } = useAccess()
  const canEdit = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const validId = z.uuid().safeParse(id).success
  const query = useQuery({
    queryKey: ['products', id],
    queryFn: ({ signal }) => productApiClient.get(id!, signal),
    enabled: validId,
    retry: false,
    refetchInterval: ({ state }) => state.data?.externalListings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING) ? 3000 : false,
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
  if (query.error && !(query.data && deletingProductId === id)) return <div className="space-y-3">
    <p role="alert" className="text-destructive">
      {query.error.message}
    </p>
    <Button onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
    <Button nativeButton={false} variant="outline" render={<Link to="/products" />}>Wróć do produktów</Button>
  </div>
  if (!query.data) return <ListSkeleton message="Wczytywanie produktu…" />

  const product = query.data
  const managed = product.isManagedByBehemot && !product.isLegacy
  const canDelete = !product.isLegacy && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.DELETE}`)
  const productName = product.customName ?? product.title ?? product.sku
  const listingChannels = new Set(product.externalListings.map(({ channel }) => channel))
  const permanentDeletionChannels = [MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO, MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP]
    .filter((channel) => listingChannels.has(channel))
    .map((channel) => MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel])
  const deleteDescription = listingChannels.size > 0
    ? [
      'Behemot najpierw sprawdzi powiązane oferty we wszystkich integracjach.',
      listingChannels.has(MARKETPLACE_INTEGRATION_CHANNELS.ERLI) && 'Oferty ERLI trwale zarchiwizuje.',
      listingChannels.has(MARKETPLACE_INTEGRATION_CHANNELS.EMAG) && 'Aktywne oferty eMAG wyłączy.',
      permanentDeletionChannels.length > 0 && `Oferty ${permanentDeletionChannels.join(' i ')} usunie.`,
      'Produkt zostanie usunięty po potwierdzeniu operacji przez integracje.',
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
    <div className="space-y-6">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to="/products" />}>
        <ArrowLeft aria-hidden="true" /> Wróć do produktów
      </Button>

      <Card className="[--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
        <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
          {product.imagesUrls[0] && <ProductImage src={product.imagesUrls[0]} alt={productName} className="aspect-square w-36 shrink-0 sm:w-44" />}
          <div className="min-w-0 flex-1 space-y-5">
            <PageHeader title={productName} description={productSubtitle} actions={<div className="flex flex-wrap gap-2">
              {managed && canEdit && <Button nativeButton={false} size="sm" render={<Link to={`/products/${product.id}/edit`} />}>
                <Pencil aria-hidden="true" /> Edytuj produkt i oferty
              </Button>}
              {canDelete && (
                <Button type="button" variant="destructive" size="sm" onClick={() => {
                  deletion.reset()
                  setDeletingProductId(product.id)
                }}>
                  <Trash2 aria-hidden="true" /> Usuń produkt
                </Button>
              )}
            </div>} />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 md:grid-cols-4">
              {overviewFields.map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-semibold tabular-nums wrap-anywhere">{value ?? 'Nie podano'}</dd>
                </div>
              ))}
            </dl>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <CardTitle>Edycja ofert</CardTitle>
          {managed ? (
            <div className="space-y-1">
              <p className="font-medium">Produkt zarządzany przez Behemota</p>
              <p className="text-sm text-muted-foreground">W tym trybie powiązanymi ofertami zarządzasz z poziomu produktu w Behemocie. Pojedyncza edycja ofert jest niedostępna.</p>
            </div>
          ) : product.isLegacy ? (
            <div className="relative flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-amber-400/40 motion-safe:animate-[pulse_2s_ease-in-out_3]" />
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-medium">Produkt zaimportowany z innego systemu</p>
                <p className="text-sm text-muted-foreground">Każdą powiązaną ofertę edytujesz osobno w jej szczegółach. Uzupełnienie danych katalogowych w Behemocie nie zmienia wystawionych ofert.</p>
              </div>
            </div>
          ) : <p className="text-muted-foreground">Każdą powiązaną ofertę edytujesz osobno w jej szczegółach.</p>}
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,0.44fr)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Oferty w integracjach</CardTitle>
          </CardHeader>
          <CardContent className="@container">
            <ProductIntegrations key={product.id} product={product} listings={product.externalListings} />
          </CardContent>
        </Card>

        <aside className="min-w-0 space-y-6" aria-label="Dane katalogowe produktu">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>Dane produktu</CardTitle>
              {canEdit && !managed && <Button type="button" variant="outline" size="sm" onClick={() => setEditingProductId(product.id)}>
                <Pencil aria-hidden="true" /> Edytuj dane
              </Button>}
            </CardHeader>
            <CardContent>
              <dl className="divide-y border-t">
                {detailFields.map(({ label, value }) => (
                  <div key={label} className="grid grid-cols-2 items-baseline gap-3 py-2.5 last:pb-0">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium wrap-anywhere">{value ?? 'Nie podano'}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Dopasowania katalogowe</CardTitle>
            </CardHeader>
            <CardContent>
              {product.productFitments.length > 0 ? (
                <ul className="divide-y border-t">
                  {product.productFitments.map((fitment) => (
                    <li key={fitment.id} className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
                      <div className="min-w-0 wrap-anywhere">
                        <p>{formatFitment(fitment)}</p>
                        {!fitment.carGeneration && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {fitment.carModel ? 'Bez określonych lat produkcji' : 'Dopasowanie na poziomie marki'}
                          </p>
                        )}
                      </div>
                      {fitment.isPrimary && <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-medium">Główne</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-muted-foreground">Nie przypisano pojazdów.</p>}
            </CardContent>
          </Card>

          {product.internalNote && (
            <Card>
              <CardHeader>
                <CardTitle>Notatka wewnętrzna</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap wrap-anywhere">{product.internalNote}</p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
      {canEdit && editingProductId === product.id && (
        <ProductDetailsEditorDialog key={product.id} product={product} onClose={() => setEditingProductId(null)} />
      )}
      {canDelete && deletingProductId === product.id && (
        <ConfirmDialog
          open
          variant="destructive"
          title={`Usunąć produkt „${productName}”?`}
          description={product.bolmaProductId ? `${deleteDescription} Powiązany produkt zostanie też usunięty z katalogu Bolmy.` : deleteDescription}
          confirmLabel={deletion.isError ? 'Ponów usuwanie' : 'Usuń produkt'}
          pendingLabel="Usuwanie…"
          isPending={deletion.isPending}
          error={deletion.error?.message}
          onOpenChange={(open) => { if (!open) setDeletingProductId(null) }}
          onConfirm={() => { if (!deletion.isPending) deletion.mutate(product.id) }}
        />
      )}
    </div>
  )
}
