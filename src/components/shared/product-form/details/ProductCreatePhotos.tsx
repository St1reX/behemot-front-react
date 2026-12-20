import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { ProductCreateDetailsForm } from '@/types/products/product.schema'

export function ProductCreatePhotos({ photos, onRemove }: {
  photos: ProductCreateDetailsForm['photos']
  onRemove?: (index: number) => void
}) {
  const [images, setImages] = useState<{ url: string; name: string }[]>([])
  const [previewIndex, setPreviewIndex] = useState<number>()

  useEffect(() => {
    const images = photos.map((photo, index) => typeof photo === 'string'
      ? { url: photo, name: `Zdjęcie ${index + 1}` }
      : { url: URL.createObjectURL(photo), name: photo.name })
    setImages(images)
    return () => {
      for (const [index, photo] of photos.entries()) {
        if (typeof photo !== 'string') URL.revokeObjectURL(images[index].url)
      }
    }
  }, [photos])

  const preview = previewIndex === undefined ? undefined : images[previewIndex]
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-5 @4xl:grid-cols-6" aria-label="Zdjęcia produktu">
        {images.map(({ url, name }, index) => (
          <li key={`${url}-${index}`} className="relative min-w-0">
            <Button type="button" variant="outline" aria-label={`Powiększ: ${name}`}
              onClick={() => setPreviewIndex(index)} className="aspect-square size-full overflow-hidden p-1.5">
              <img src={url} alt={name} loading="lazy" referrerPolicy="no-referrer" className="size-full rounded-md object-contain" />
            </Button>
            {onRemove && <Button type="button" variant="outline" size="icon-sm" className="absolute top-1 right-1 bg-card"
              aria-label={`Usuń: ${name}`} onClick={() => onRemove(index)}>
              <X aria-hidden="true" />
            </Button>}
          </li>
        ))}
      </ul>
      {preview && previewIndex !== undefined && (
        <Dialog open onOpenChange={(open) => { if (!open) setPreviewIndex(undefined) }}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
            <DialogHeader className="min-w-0 pr-8">
              <DialogTitle>Zdjęcie {previewIndex + 1} z {images.length}</DialogTitle>
              <DialogDescription className="wrap-anywhere">{preview.name}</DialogDescription>
            </DialogHeader>
            <img src={preview.url} alt={preview.name} referrerPolicy="no-referrer"
              className="mx-auto max-h-[65dvh] w-full rounded-lg border bg-muted/25 object-contain" />
            {images.length > 1 && <div className="flex flex-wrap justify-between gap-2">
              <Button type="button" variant="outline" disabled={previewIndex === 0} onClick={() => setPreviewIndex(previewIndex - 1)}>
                <ChevronLeft aria-hidden="true" /> Poprzednie
              </Button>
              <Button type="button" variant="outline" disabled={previewIndex === images.length - 1} onClick={() => setPreviewIndex(previewIndex + 1)}>
                Następne <ChevronRight aria-hidden="true" />
              </Button>
            </div>}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
