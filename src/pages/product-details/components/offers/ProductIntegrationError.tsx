import type { ProductListingErrors } from '@/types/products/product.types'

export function ProductIntegrationError({ message, translation }: {
  message: string
  translation?: ProductListingErrors[string]
}) {
  const polish = translation?.original === message ? translation.polish : null
  return (
    <div className="space-y-1">
      <p className="whitespace-pre-wrap wrap-anywhere text-sm text-destructive">{polish || message}</p>
      {polish && polish !== message && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Tłumaczenie automatyczne · pokaż oryginał</summary>
          <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{message}</p>
        </details>
      )}
    </div>
  )
}
