import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { PRODUCT_SIDE_LABELS } from '@/constants/productSides'
import { escapeHtml } from '@/pages/product-listing-templates/listingTemplate.utils'
import { ProductImage } from './components/ProductImage'
import { ProductIntegrations } from './components/ProductIntegrations'
import { formatFitment, formatPrice } from './product.utils'

export function ProductDetailsPage() {
  const { id } = useParams()
  const validId = z.uuid().safeParse(id).success
  const query = useQuery({ queryKey: ['products', id], queryFn: ({ signal }) => productApiClient.get(id!, signal), enabled: validId, retry: false })
  if (!validId) return <p role="alert">Niepoprawny identyfikator produktu.</p>
  if (query.error) return <div className="space-y-3">
    <p role="alert" className="text-destructive">
      {query.error.message}
    </p>
    <Button onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
    <Button nativeButton={false} variant="outline" render={<Link to="/products" />}>Wróć do produktów</Button>
  </div>
  if (!query.data) return <ListSkeleton message="Wczytywanie produktu…" />

  const product = query.data
  const productName = product.customName ?? product.title ?? product.sku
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
  const listingDocument = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{font:14px/1.7 system-ui;color:#1e293b;background:white;padding:20px;margin:0;overflow-wrap:anywhere}h1{font-size:23px;line-height:1.3}section{margin-top:24px;border-top:1px solid #e2e8f0;padding-top:16px}</style></head><body><h1>${escapeHtml(product.title ?? '')}</h1>${product.summary ?? ''}<section>${product.description ?? ''}</section></body></html>`

  return (
    <div className="space-y-6">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to="/products" />}>
        <ArrowLeft aria-hidden="true" /> Wróć do produktów
      </Button>

      <Card className="[--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
        <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
          {product.imagesUrls[0] && <ProductImage src={product.imagesUrls[0]} alt={productName} className="aspect-square w-36 shrink-0 sm:w-44" />}
          <div className="min-w-0 flex-1 space-y-5">
            <PageHeader title={productName} description={productSubtitle} />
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
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <CardTitle>Edycja ofert</CardTitle>
              <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
                {product.isManagedByBehemot ? 'Wybrano edycję w Behemocie' : 'Osobno w każdym serwisie'}
              </span>
            </div>
            <p className="text-muted-foreground">
              Na razie każdą ofertę zmieniasz tam, gdzie jest wystawiona, np. na Allegro lub w sklepie.
            </p>
            <p className="text-xs text-muted-foreground">
              {product.isLegacy ? 'Dane produktu przeniesiono z innego systemu.' : 'Produkt dodano w Behemocie.'}
            </p>
          </div>
          <div className="flex items-center justify-between gap-4 border-t pt-4 sm:max-w-sm sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
            <div className="min-w-0 space-y-1">
              <p id="product-management-label" className="font-medium">Edytuj oferty z jednego miejsca</p>
              <p id="product-management-hint" className="text-xs text-muted-foreground">
                W przyszłości wystarczy zmienić dane produktu w Behemocie, a zmiany trafią do wszystkich jego ofert.
              </p>
            </div>
            <Switch
              checked={product.isManagedByBehemot}
              disabled
              aria-labelledby="product-management-label"
              aria-describedby="product-management-hint"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,0.44fr)] xl:grid-rows-[auto_1fr]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Oferty w integracjach</CardTitle>
          </CardHeader>
          <CardContent className="@container">
            <ProductIntegrations key={product.id} productId={product.id} listings={product.externalListings} />
          </CardContent>
        </Card>

        <aside className="min-w-0 space-y-6 xl:col-start-2 xl:row-span-2 xl:row-start-1" aria-label="Dane katalogowe produktu">
          <Card>
            <CardHeader>
              <CardTitle>Dane produktu</CardTitle>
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

        <Card className="min-w-0 xl:col-start-1 xl:row-start-2">
          <CardHeader>
            <CardTitle>Treść ogłoszenia</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {product.listingContentError ? (
              <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
                Szablon „{product.listingTemplate?.name ?? 'Nie podano'}” nie może wygenerować pełnej treści dla tych danych. {product.listingContentError}
              </p>
            ) : (
              <iframe title="Podgląd treści ogłoszenia produktu" sandbox="" referrerPolicy="no-referrer" srcDoc={listingDocument} className="block h-128 w-full rounded-lg border bg-white" />
            )}
            {product.descriptionImagesUrls.length > 0 && (
              <section className="space-y-3">
                <h3 className="font-medium">Zdjęcia do opisu</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {product.descriptionImagesUrls.map((url, index) => (
                    <ProductImage key={`${url}-${index}`} src={url} alt={`Zdjęcie do opisu ${index + 1}`} className="aspect-square" lazy />
                  ))}
                </div>
              </section>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
