import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { ListingPreviewFrame } from '@/pages/product-listing-templates/components/TemplatePreview'
import { getVehicleLabel } from '@/pages/vehicles/vehicle.utils'
import type { ProductCreateListingPreviewInput } from '@/types/products/product.schema'
import type { ProductCreateFitment } from '@/types/products/product.types'

export function ProductCreateListingPreview({ product, fitments, primaryId }: {
  product: Omit<ProductCreateListingPreviewInput, 'carModelId' | 'carGenerationId'> | null
  fitments: ProductCreateFitment[]
  primaryId?: string
}) {
  const fieldId = useId()
  const [fitmentId, setFitmentId] = useState(primaryId)
  const [settledProduct, setSettledProduct] = useState(product)
  const fitment = fitments.find(({ id }) => id === fitmentId) ?? fitments.find(({ id }) => id === primaryId) ?? fitments[0]
  const input = product && settledProduct && fitment ? {
    ...settledProduct,
    carModelId: fitment.model.id,
    carGenerationId: fitment.generation?.id ?? null,
  } : null
  const query = useQuery({
    queryKey: ['product-create', 'listing-preview', input],
    queryFn: ({ signal }) => {
      if (!input) throw new Error('Uzupełnij dane do podglądu.')
      return productApiClient.previewListing(input, signal)
    },
    enabled: Boolean(input),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  })

  useEffect(() => {
    const timeout = window.setTimeout(() => setSettledProduct(product), 500)
    return () => window.clearTimeout(timeout)
  }, [product])

  if (!fitment || !product) {
    return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
      {fitment ? 'Uzupełnij dane używane w ogłoszeniu, aby zobaczyć podgląd.' : 'Dodaj dopasowanie z modelem pojazdu, aby zobaczyć podgląd.'}
    </p>
  }

  return (
    <div className="space-y-3">
      {fitments.length > 1 && <div className="space-y-1.5 sm:max-w-md">
        <label htmlFor={fieldId} className="font-medium">Dopasowanie w podglądzie</label>
        <NativeSelect id={fieldId} value={fitment.id} onChange={(event) => setFitmentId(event.target.value)} className="w-full">
          {fitments.map(({ id, model, generation }) => (
            <NativeSelectOption key={id} value={id}>
              {model.carBrand.name} {model.name} · {generation ? getVehicleLabel({ type: 'generation', item: generation }) : 'Wszystkie roczniki'}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>}
      {(product !== settledProduct || query.isFetching) && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="text-primary" aria-hidden="true" /> Aktualizowanie podglądu…
      </p>}
      {query.isError && product === settledProduct && <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
        <p role="alert" className="text-destructive">{query.error.message}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { void query.refetch() }}>Ponów podgląd</Button>
      </div>}
      {query.data && <ListingPreviewFrame data={query.data} title="Podgląd treści oferty w PrestaShop" />}
    </div>
  )
}
