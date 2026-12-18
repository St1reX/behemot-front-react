import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProductImage } from '@/pages/product-details/components/product/ProductImage'

export function EmagListingGalleryEditor({ images, onChange }: {
  images: string[]
  onChange: (images: string[]) => void
}) {
  const [imageUrl, setImageUrl] = useState('')
  const [imageError, setImageError] = useState<string>()

  function addImage() {
    const url = imageUrl.trim()
    if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) {
      setImageError('Podaj publiczny adres zdjęcia zaczynający się od https:// lub http://.')
      return
    }
    if (images.includes(url)) {
      setImageError('Zdjęcie jest już w galerii.')
      return
    }
    onChange([...images, url])
    setImageUrl('')
    setImageError(undefined)
  }

  return (
    <section className="space-y-3 border-t pt-4" aria-labelledby="emag-gallery-heading">
      <h3 id="emag-gallery-heading" className="font-semibold">Zdjęcia produktu</h3>
      {images.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((url, index) => (
            <li key={url} className="space-y-2 rounded-lg border p-2">
              <ProductImage src={url} alt={`Zdjęcie produktu ${index + 1}`} className="aspect-square" lazy />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant={index === 0 ? 'secondary' : 'outline'} disabled={index === 0}
                  onClick={() => onChange([url, ...images.filter((image) => image !== url)])}>
                  {index === 0 ? 'Główne' : 'Ustaw jako główne'}
                </Button>
                <Button type="button" size="sm" variant="ghost" aria-label={`Usuń zdjęcie ${index + 1}`}
                  onClick={() => onChange(images.filter((image) => image !== url))}>Usuń</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1.5">
        <label htmlFor="emag-listing-image" className="font-medium">Publiczny adres zdjęcia</label>
        <div className="flex flex-wrap gap-2">
          <Input id="emag-listing-image" inputMode="url" maxLength={1024} value={imageUrl} className="min-w-40 flex-1"
            aria-invalid={Boolean(imageError)} aria-describedby={imageError ? 'emag-listing-image-error' : undefined}
            onChange={(event) => { setImageUrl(event.target.value); setImageError(undefined) }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              if (imageUrl.trim() && images.length < 100) addImage()
            }} />
          <Button type="button" variant="outline" disabled={!imageUrl.trim() || images.length >= 100} onClick={addImage}>Dodaj zdjęcie</Button>
        </div>
        {imageError && <p role="alert" id="emag-listing-image-error" className="text-sm text-destructive">{imageError}</p>}
      </div>
    </section>
  )
}
