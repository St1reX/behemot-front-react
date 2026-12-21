import { useQuery } from '@tanstack/react-query'
import { productListingTemplateApiClient } from '@/api/product-listing-templates/ProductListingTemplateApiClient'
import { ListingPreviewFrame } from '@/components/shared/ListingPreviewFrame'
import { Button } from '@/components/ui/button'
import type { ListingTemplateContent } from '@/types/product-listing-templates/productListingTemplate.types'

export function TemplatePreview({ content }: { content: ListingTemplateContent }) {
  const query = useQuery({
    queryKey: ['listing-template-preview', content],
    queryFn: ({ signal }) => productListingTemplateApiClient.preview(content, signal),
    retry: false,
    gcTime: 0,
    staleTime: 30_000,
  })

  return (
    <div className="space-y-3">
      <p role="status" className="text-xs text-muted-foreground">{query.isFetching ? 'Wczytywanie podglądu…' : query.error ? 'Nie udało się wygenerować podglądu.' : 'Podgląd na przykładowych danych.'}</p>
      {query.error ? (
        <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 p-3 text-sm text-destructive">
          <p className="whitespace-pre-wrap">{query.error.message}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => { void query.refetch() }}>Ponów podgląd</Button>
        </div>
      ) : query.data ? (
        <ListingPreviewFrame data={query.data} title="Podgląd ogłoszenia na przykładowych danych" />
      ) : null}
    </div>
  )
}
