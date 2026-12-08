import { LoaderCircle, Power } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ProductExternalListing } from '@/types/products/product.types'
import type { useMarketplaceListingPublication } from '../composables/useMarketplaceListingPublication'

export function MarketplaceListingPublicationButton({ listing, publicationChange }: {
  listing: ProductExternalListing
  publicationChange: ReturnType<typeof useMarketplaceListingPublication>
}) {
  const { publication, mutation, pending } = publicationChange
  const data = publication.data
  const status = data?.publicationStatus ?? listing.publicationStatus
  const error = mutation.error?.message ?? publication.error?.message ?? data?.error
  const active = status === 'ACTIVE'
  const canChange = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ENDED'

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm"
        disabled={pending || publication.isFetching || Boolean(publication.error || mutation.error) || !publication.data || !canChange}
        aria-label={`${active ? 'Dezaktywuj' : 'Aktywuj'} ofertę ${listing.externalId} na koncie ${listing.integration.name}`}
        onClick={() => { if (!pending) mutation.mutate(active ? 'ENDED' : 'ACTIVE') }}>
        {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Power aria-hidden="true" />}
        {pending ? 'Zmiana statusu…' : active ? 'Dezaktywuj' : 'Aktywuj'}
      </Button>
      {(publication.error || mutation.error) && <Button type="button" variant="ghost" size="sm" disabled={pending || publication.isFetching}
        onClick={() => { mutation.reset(); void publication.refetch() }}>
        Sprawdź status
      </Button>}
    </div>
    {data?.operationId && !publication.error && <p role="status" className="text-xs text-muted-foreground">Integracja przetwarza zmianę. Czekamy na potwierdzenie.</p>}
    {error && <p role="alert" className="whitespace-pre-wrap text-xs text-destructive">{error}</p>}
  </div>
}
