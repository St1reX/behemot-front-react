import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { ProductFormFields } from '@/types/products/product.schema'

function Photo({ photo, ...props }: { photo: File | string; alt: string; className: string; loading?: 'lazy' }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (typeof photo === 'string' || !image.current) return
    const url = URL.createObjectURL(photo)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [photo])

  return <img ref={image} src={typeof photo === 'string' ? photo : undefined} referrerPolicy="no-referrer" {...props} />
}

export function ProductFormPhotos({ photos, onRemove }: {
  photos: ProductFormFields['photos']
  onRemove?: (index: number) => void
}) {
  const [previewIndex, setPreviewIndex] = useState<number>()
  const images = photos.map((photo, index) => ({
    photo, name: typeof photo === 'string' ? 'Zdjęcie ' + (index + 1) : photo.name,
  }))
  const preview = previewIndex === undefined ? undefined : images[previewIndex]
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-5 @4xl:grid-cols-6" aria-label="Zdjęcia produktu">
        {images.map(({ photo, name }, index) => (
          <li key={`${name}-${index}`} className="relative min-w-0">
            <Button type="button" variant="outline" aria-label={`Powiększ: ${name}`}
              onClick={() => setPreviewIndex(index)} className="aspect-square size-full overflow-hidden p-1.5">
              <Photo photo={photo} alt={name} loading="lazy" className="size-full rounded-md object-contain" />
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
            <Photo photo={preview.photo} alt={preview.name}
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
