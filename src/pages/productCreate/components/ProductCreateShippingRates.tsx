import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { Button } from '@/components/ui/button'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'

export function ProductCreateShippingRates({ integration, active, showAccount, value, onChange }: {
  integration: MarketplaceIntegrationListItem
  active: boolean
  showAccount: boolean
  value: string
  onChange: (value: string) => void
}) {
  const fieldId = useId()
  const isAllegro = integration.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO
  const label = isAllegro ? 'Niestandardowy cennik dostawy' : 'Cennik dostawy'
  const shippingRates = useQuery({
    queryKey: ['marketplace-listing-creation', integration.id, 'shipping-rates'],
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingShippingRates(integration.id, signal),
    enabled: active,
    staleTime: 5 * 60_000,
    retry: false,
  })

  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={fieldId} className="text-sm font-medium">{showAccount ? `${label} · ${integration.name}` : label} <span className="text-muted-foreground">(wymagany)</span></label>
      <SearchableSelect id={fieldId} value={value} clearable
        placeholder={shippingRates.isPending ? 'Wczytywanie cenników…' : 'Wybierz cennik'}
        disabled={!shippingRates.data?.length} onChange={onChange}
        options={(shippingRates.data ?? []).map(({ id, name }) => ({ id, label: name }))} />
      {shippingRates.isSuccess && shippingRates.data.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {isAllegro ? 'Na tym koncie nie ma niestandardowych cenników dostawy.' : 'Na tym koncie nie ma cenników dostawy.'}
        </p>
      )}
      {shippingRates.isError && (
        <div className="space-y-2">
          <p role="alert" className="text-xs text-destructive">{shippingRates.error.message}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => { void shippingRates.refetch() }}>Ponów pobieranie cenników</Button>
        </div>
      )}
    </div>
  )
}
