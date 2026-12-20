import { skipToken, useQuery } from '@tanstack/react-query'
import { BookOpen } from 'lucide-react'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useAccess } from '@/hooks/useAccess'
import type { Product } from '@/types/products/product.types'
import { formatFitment } from '../../product.utils'

export function ProductBolmaListings({ product }: { product: Product }) {
  const { requirePrivilege } = useAccess()
  const canLoadCategories = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.CREATE}`)
    && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  // The endpoint returns the entire catalogue for any one model.
  const vehicle = product.productFitments.find(({ carModel }) => carModel)
  const modelId = vehicle?.carModel?.id
  const generationId = vehicle?.carGeneration?.id
  const catalogue = useQuery({
    queryKey: ['bolma-categories', modelId, generationId],
    queryFn: canLoadCategories && modelId
      ? ({ signal }) => productApiClient.getBolmaCategories(modelId, generationId, signal)
      : skipToken,
    retry: false,
  })
  const labels = new Map(canLoadCategories ? catalogue.data?.categories.map(({ id, label }) => [id, label]) : [])
  return (
    <Card className="min-w-0 gap-0 py-0">
      <CardHeader className="border-b bg-muted/40 py-3">
        <CardTitle className="flex items-center gap-2">
          <BookOpen aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          Katalog Bolmy
          <span className="ml-auto text-xs font-medium text-muted-foreground">Liczba wpisów: {product.bolmaListings.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {canLoadCategories && catalogue.isError && (
          <div className="flex flex-wrap items-center gap-2 border-b py-2">
            <p role="alert" className="text-sm text-destructive">Nie udało się pobrać nazw kategorii.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => { void catalogue.refetch() }}>Ponów</Button>
          </div>
        )}
        <ul className="divide-y">
          {product.bolmaListings.map(({ id, externalId, categoryId, fitmentIds }) => {
            const fitments = product.productFitments.filter((item) => fitmentIds.includes(item.id))
            const label = labels.get(categoryId)
            return (
              <li key={id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold wrap-anywhere">{label ?? `Kategoria ${categoryId}`}</h3>
                  <span className="text-xs text-muted-foreground tabular-nums">ID produktu w Bolmie: {externalId}</span>
                </div>
                {label && <p className="text-xs text-muted-foreground tabular-nums">ID kategorii: {categoryId}</p>}
                {fitments.length > 0 ? (
                  <ul aria-label="Powiązane dopasowania" className="flex flex-wrap gap-1.5">
                    {fitments.map((fitment) => (
                      <li key={fitment.id} className="rounded-md bg-muted px-2 py-1 text-xs wrap-anywhere">{formatFitment(fitment)}</li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">Brak przypisanego dopasowania w Behemocie.</p>}
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
