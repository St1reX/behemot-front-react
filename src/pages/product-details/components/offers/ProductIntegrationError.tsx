import type { ProductListingErrors } from '@/types/products/product.types'

export function ProductIntegrationError({ message, translation }: {
  message: string
  translation?: ProductListingErrors[string]
}) {
  const polish = translation?.original === message ? translation.polish : null
  if (polish) return <p className="whitespace-pre-wrap wrap-anywhere text-sm text-destructive">{polish}</p>
  return (
    <details className="text-sm text-destructive">
      <summary className="cursor-pointer">Integracja zgłosiła błąd. Pokaż komunikat źródłowy</summary>
      <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{message}</p>
    </details>
  )
}
