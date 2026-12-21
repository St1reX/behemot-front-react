import { Package, ZoomIn } from 'lucide-react'
import { useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export function ProductImage({ src, alt, className, lazy = false, zoomable = false, as: Wrapper = 'div' }: {
  src?: string
  alt: string
  className?: string
  lazy?: boolean
  zoomable?: boolean
  as?: 'div' | 'span'
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const available = src && /^https?:\/\//i.test(src) && failedUrl !== src
  const image = available && <img src={src} alt={alt} loading={lazy ? 'lazy' : undefined} referrerPolicy="no-referrer"
    className="size-full object-contain" onError={() => setFailedUrl(src)} />
  const frame = cn('flex items-center justify-center overflow-hidden rounded-lg border bg-muted/20', className)

  if (zoomable && available) {
    return (
      <Dialog>
        <DialogTrigger aria-label={`Powiększ zdjęcie produktu: ${alt}`}
          className={cn(frame, 'group relative cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring')}>
          {image}
          <span className="absolute right-2 bottom-2 rounded-md border bg-background/90 p-1.5 shadow-sm group-hover:bg-background">
            <ZoomIn aria-hidden="true" className="size-4" />
          </span>
        </DialogTrigger>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">
          <DialogTitle className="pr-8 wrap-anywhere">{alt}</DialogTitle>
          <img src={src} alt={alt} referrerPolicy="no-referrer" className="max-h-[80dvh] w-full object-contain" />
        </DialogContent>
      </Dialog>
    )
  }

  return <Wrapper className={frame}>
    {image || (
      <span className="p-2 text-center text-muted-foreground">
        <Package aria-hidden="true" className="mx-auto size-5" />
        <span className="sr-only">
          {src ? 'Nie udało się wczytać zdjęcia.' : 'Brak zdjęcia.'}
        </span>
      </span>
    )}
  </Wrapper>
}
