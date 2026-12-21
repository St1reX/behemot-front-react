import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useQuery } from '@tanstack/react-query'
import { Plus, SearchX } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { ListToolbar } from '@/components/common/ListToolbar'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useAccess } from '@/hooks/useAccess'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProductImage } from '@/pages/product-details/components/product/ProductImage'
import { ProductIntegrations } from '@/pages/product-details/components/offers/ProductIntegrations'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { formatFitment, formatPrice, getFitmentLabels, hasPendingProductOperations } from '@/pages/product-details/product.utils'

export function ProductsPage() {
  const navigate = useNavigate()
  const { requirePrivilege } = useAccess()
  const canCreate = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.CREATE}`)
  const [search, setSearch] = useState('')
  const [channel, setChannel] = useState('')
  const [stock, setStock] = useState('')
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ['products'],
    queryFn: ({ signal }) => productApiClient.list(signal),
    retry: false,
    refetchInterval: ({ state }) => !state.error && state.data?.some(hasPendingProductOperations) ? 5000 : false,
  })
  const products = query.data ?? []
  const phrase = search.trim().toLocaleLowerCase('pl-PL')
  const filtered = products.filter((product) => {
    const matchesSearch = [product.sku, product.ean, product.customName, product.title, product.producer?.name, ...product.oem, ...product.productFitments.map(formatFitment)]
      .some((value) => value?.toLocaleLowerCase('pl-PL').includes(phrase))
    return matchesSearch && (!channel || product.externalListings.some((listing) => listing.channel === channel))
      && (!stock || (stock === 'available' ? product.quantity !== null && product.quantity > 0 : stock === 'unknown' ? product.quantity === null : product.quantity === 0))
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / DEFAULT_PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  return <div className="space-y-5">
    <PageHeader title="Produkty"
      actions={canCreate && <Button nativeButton={false} render={<Link to="/products/new" />}><Plus aria-hidden="true" /> Dodaj produkt</Button>} />
    <dl className="grid grid-cols-3 divide-x rounded-xl border bg-card">
      {[
        { label: 'W katalogu', count: products.length },
        { label: 'Na stanie', count: products.filter((product) => product.quantity !== null && product.quantity > 0).length },
        { label: 'Z ofertami', count: products.filter((product) => product.externalListings.some((listing) => listing.externalId)).length },
      ].map(({ label, count }) => (
        <div key={label} className="flex flex-col gap-0.5 px-3 py-2.5 sm:px-4">
          <dt className="text-xs leading-tight text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{query.isPending || query.error ? '—' : count}</dd>
        </div>
      ))}
    </dl>
    <Card className="gap-0 py-0">
      <CardContent className="p-0">
        <ListToolbar className="bg-muted/25" search={{ value: search, onChange: (value) => { setSearch(value); setPage(1) }, label: 'Szukaj produktów', placeholder: 'SKU, nazwa, EAN, OEM, pojazd…' }} isFetching={query.isFetching} onRefresh={() => { void query.refetch() }} summary={!query.isPending && !query.error && `${filtered.length} z ${products.length} produktów`}>
          <NativeSelect aria-label="Kanał sprzedaży" value={channel} onChange={(event) => { setChannel(event.target.value); setPage(1) }}>
            <NativeSelectOption value="">Wszystkie integracje</NativeSelectOption>
            {Object.values(MARKETPLACE_INTEGRATION_CHANNELS).map((key) => <NativeSelectOption key={key} value={key}>
              {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[key]}
            </NativeSelectOption>)}
          </NativeSelect>
          <NativeSelect aria-label="Stan magazynowy" value={stock} onChange={(event) => { setStock(event.target.value); setPage(1) }}>
            <NativeSelectOption value="">Każdy stan</NativeSelectOption>
            <NativeSelectOption value="available">Dostępne</NativeSelectOption>
            <NativeSelectOption value="empty">Brak na stanie</NativeSelectOption>
            <NativeSelectOption value="unknown">Nie podano</NativeSelectOption>
          </NativeSelect>
        </ListToolbar>
        {query.error ? <p role="alert" className="p-6 text-sm text-destructive">
          {query.error.message} Ponów odczyt przyciskiem „Odśwież”.</p> : query.isPending ? <ListSkeleton message="Wczytywanie produktów…" /> : filtered.length === 0 ? <div role="status" className="flex flex-col items-center gap-3 p-12 text-center">
            <SearchX aria-hidden="true" className="size-9 text-muted-foreground" />
            <p className="font-medium">
              {products.length ? 'Brak pasujących produktów' : 'Brak produktów w katalogu'}
            </p>
            {products.length > 0 && <p className="text-sm text-muted-foreground">Zmień frazę lub wybrane filtry.</p>}
          </div> : <>
            <Table>
              <TableHeader className="bg-muted/60">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Produkt</TableHead>
                  <TableHead>Główne dopasowanie</TableHead>
                  <TableHead className="text-right">Cena i stan</TableHead>
                  <TableHead className="pl-4">Oferty w integracjach</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.slice((currentPage - 1) * DEFAULT_PAGE_SIZE, currentPage * DEFAULT_PAGE_SIZE).map((product) => {
                  const name = product.customName ?? product.title ?? product.sku
                  const path = `/products/${product.id}`
                  const fitment = product.primaryFitment && getFitmentLabels(product.primaryFitment)
                  const additional = product.productFitments.length - (fitment ? 1 : 0)

                  return (
                    <TableRow key={product.id} className="cursor-pointer" onClick={(event) => {
                      if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)
                        || event.target.closest('a, button') || window.getSelection()?.toString()) return
                      void navigate(path)
                    }}>
                      <TableCell className="min-w-64 max-w-96 py-2 pl-4">
                        <div className="flex items-center gap-3">
                          <ProductImage src={product.imagesUrls[0]} alt="" lazy className="size-14 shrink-0 [&>img]:object-cover" />
                          <div className="min-w-0">
                            <Link to={path} title={name} className="line-clamp-2 rounded-sm font-semibold whitespace-normal wrap-anywhere hover:text-primary hover:underline focus-visible:focus-outline">
                              {name}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs whitespace-normal text-muted-foreground">
                              {name !== product.sku && <span className="rounded bg-muted px-1.5 py-0.5 font-mono wrap-anywhere">{product.sku}</span>}
                              {[product.producer?.name, product.department?.name].filter(Boolean).join(' · ')}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="min-w-44 max-w-72 whitespace-normal">
                        <div className="flex items-center gap-2">
                          {fitment ? <span className="font-semibold wrap-anywhere">{fitment.vehicle}</span>
                            : <span className="text-muted-foreground">Nie przypisano pojazdu</span>}
                          {additional > 0 && <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">
                            +{additional}<span className="sr-only"> dodatkowych dopasowań</span>
                          </span>}
                        </div>
                        {fitment?.years && <p className="mt-1 text-xs text-muted-foreground">{fitment.years}</p>}
                      </TableCell>
                      <TableCell className="text-right">
                        <p className="font-semibold tabular-nums">{formatPrice(product.price)}</p>
                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                          {product.quantity === null ? 'Stan nieznany' : product.quantity === 0
                            ? <span className="text-destructive">Brak na stanie</span> : `${product.quantity} szt.`}
                        </p>
                      </TableCell>
                      <TableCell className="min-w-52 px-4">
                        {product.deletionStatus === 'PENDING' ? <p role="status">Usuwanie…</p>
                          : product.deletionStatus === 'FAILED' ? <p className="text-destructive">Usuwanie do ponowienia</p>
                            : <>
                              <ProductIntegrations listings={product.externalListings} compact />
                              {product.bolmaSyncStatus === 'FAILED' && <p className="text-xs text-destructive">Błąd aktualizacji Bolmy</p>}
                              {product.bolmaSyncStatus === 'PENDING' && <p className="text-xs text-muted-foreground">Aktualizacja Bolmy…</p>}
                            </>}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
              <span>Strona {currentPage} z {pageCount}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Poprzednia</Button>
                <Button variant="outline" size="sm" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Następna</Button>
              </div>
            </div>
          </>}
      </CardContent>
    </Card>
  </div>
}
