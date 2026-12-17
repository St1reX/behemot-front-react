import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ListingPreviewFrame } from '@/pages/product-listing-templates/components/TemplatePreview'
import { getVehicleLabel } from '@/pages/vehicles/vehicle.utils'
import type { ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductCreateFitment } from '@/types/products/product.types'

export function ProductCreateListingPreview({ product, fitments, primaryId, includePhotosInDescription, onClose }: {
  product: ProductCreateDetails
  fitments: ProductCreateFitment[]
  primaryId?: string
  includePhotosInDescription: boolean
  onClose: () => void
}) {
  const [fitmentId, setFitmentId] = useState(primaryId ?? fitments[0].id)
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([])
  const fitment = fitments.find(({ id }) => id === fitmentId) ?? fitments[0]
  const { photos: productPhotos, internalNote: _note, warehouseId: _warehouse, ...details } = product
  const input = {
    ...details,
    carModelId: fitment.model.id,
    carGenerationId: fitment.generation?.id ?? null,
  }
  const query = useQuery({
    queryKey: ['product-create', 'listing-preview', input],
    queryFn: ({ signal }) => productApiClient.previewListing(input, signal),
    retry: false,
    gcTime: 0,
    staleTime: 30_000,
  })

  useEffect(() => {
    const images = productPhotos.map((photo, index) => typeof photo === 'string'
      ? { url: photo, name: `Zdjęcie ${index + 1}` }
      : { url: URL.createObjectURL(photo), name: photo.name })
    setPhotos(images)
    return () => {
      for (const { url } of images) if (url.startsWith('blob:')) URL.revokeObjectURL(url)
    }
  }, [productPhotos])

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Podgląd ogłoszenia</DialogTitle>
          <DialogDescription>Treść z wybranego szablonu i danych produktu. Układ na platformie może się różnić.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label htmlFor="preview-fitment" className="font-medium">Samochód w podglądzie</label>
          <NativeSelect id="preview-fitment" value={fitmentId} onChange={(event) => setFitmentId(event.target.value)} className="w-full">
            {fitments.map(({ id, model, generation }) => (
              <NativeSelectOption key={id} value={id}>
                {model.carBrand.name} {model.name} · {generation ? getVehicleLabel({ type: 'generation', item: generation }) : 'Wszystkie roczniki'}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        {query.isPending && <p role="status" className="text-muted-foreground">Przygotowujemy podgląd…</p>}
        {query.isError && (
          <div className="space-y-2 rounded-lg border border-destructive/30 p-3">
            <p role="alert" className="text-destructive">{query.error.message}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => { void query.refetch() }}>Ponów podgląd</Button>
          </div>
        )}
        {query.data && !query.isError && (
          <>
            <div className="flex flex-wrap gap-2">
              {photos.map(({ url, name }, index) => (
                <img key={url} src={url} alt={`Zdjęcie produktu ${index + 1}: ${name}`} className="size-24 rounded-lg border object-contain" />
              ))}
            </div>
            <ListingPreviewFrame data={query.data} title="Treść ogłoszenia produktu" />
            {includePhotosInDescription && photos.length > 0 && (
              <section className="space-y-3 rounded-lg border p-3" aria-labelledby="preview-description-photos">
                <h3 id="preview-description-photos" className="text-sm font-medium">Zdjęcia pod opisem na Allegro i ERLI</h3>
                <ul className="space-y-3">
                  {photos.map(({ url, name }, index) => (
                    <li key={url}>
                      <img src={url} alt={`Zdjęcie produktu ${index + 1} — ${name}`} loading="lazy"
                        className="mx-auto max-h-96 max-w-full rounded-lg object-contain" />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
