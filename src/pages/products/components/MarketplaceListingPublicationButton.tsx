import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Power } from 'lucide-react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { Button } from '@/components/ui/button'
import type { ProductExternalListing } from '@/types/products/product.types'
import type { MarketplaceListingPublication } from '@/types/marketplaceIntegrations/offers/offers.types'

export function MarketplaceListingPublicationButton({ listing }: { listing: ProductExternalListing }) {
  const queryClient = useQueryClient()
  const queryKey = ['marketplace-listing-publication', listing.integrationId, listing.id]
  const publication = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingPublication(listing.integrationId, listing.id, signal,
      queryClient.getQueryData<MarketplaceListingPublication>(queryKey)?.operationId ?? undefined),
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (query) => query.state.error || !query.state.data?.operationId ? false : query.state.data.retryAfterMs,
  })
  const mutation = useMutation({
    mutationFn: (status: 'ACTIVE' | 'ENDED') => marketplaceOffersApiClient.setListingPublication(listing.integrationId, listing.id, status),
    retry: false,
    onSuccess: (result) => {
      queryClient.setQueryData(queryKey, result)
    },
  })
  const data = publication.data
  useEffect(() => {
    if (!data || data.operationId || data.publicationStatus === null) return
    if (data.publicationStatus !== listing.publicationStatus) {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    }
    if (data.publicationStatus !== listing.publicationStatus || data.error) {
      void queryClient.invalidateQueries({ queryKey: ['marketplace-listing-details', listing.integrationId, listing.id] })
    }
  }, [data, queryClient, listing.integrationId, listing.id, listing.publicationStatus])

  const status = data?.publicationStatus ?? listing.publicationStatus
  const pending = mutation.isPending || Boolean(data?.operationId)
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
      {(publication.error || mutation.error) && <Button type="button" variant="ghost" size="sm" disabled={publication.isFetching || mutation.isPending}
        onClick={() => { mutation.reset(); void publication.refetch() }}>
        Sprawdź status
      </Button>}
    </div>
    {data?.operationId && !publication.error && <p role="status" className="text-xs text-muted-foreground">Integracja przetwarza zmianę. Czekamy na potwierdzenie.</p>}
    {error && <p role="alert" className="whitespace-pre-wrap text-xs text-destructive">{error}</p>}
  </div>
}
