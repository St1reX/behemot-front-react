import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS, type MarketplaceIntegrationChannel } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { ProductCreateOfferSettings } from '@/types/products/product.types'
import { ProductCreateListingSettings } from './ProductCreateListingSettings'

const availableChannels = new Set<MarketplaceIntegrationChannel>([
  MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO,
  MARKETPLACE_INTEGRATION_CHANNELS.ERLI,
  MARKETPLACE_INTEGRATION_CHANNELS.EMAG,
])
const emptySettings: ProductCreateOfferSettings = { parameterValues: new Map() }

export function ProductCreateListingsStep({ active, includePhotosInDescription, onPhotosSettingChange, onBack }: {
  active: boolean
  includePhotosInDescription: boolean
  onPhotosSettingChange: (value: boolean) => void
  onBack: () => void
}) {
  const { requirePrivilege } = useAccess()
  const [shareWithinChannel, setShareWithinChannel] = useState(true)
  const [drafts, setDrafts] = useState(new Map<string, ProductCreateOfferSettings>())
  const [shippingRates, setShippingRates] = useState(new Map<string, string>())
  const canRead = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`)
  const accounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: active && canRead,
    retry: false,
  })
  const integrations = canRead ? (accounts.data ?? []).filter(({ isEnabled, channel }) =>
    isEnabled && availableChannels.has(channel),
  ) : []
  const byChannel = new Map<MarketplaceIntegrationChannel, MarketplaceIntegrationListItem[]>()
  for (const integration of integrations) {
    const channelAccounts = byChannel.get(integration.channel)
    if (channelAccounts) channelAccounts.push(integration)
    else byChannel.set(integration.channel, [integration])
  }
  const groups = [...byChannel].flatMap(([channel, channelAccounts]) =>
    shareWithinChannel && channelAccounts.length > 1
      ? [{ key: `channel:${channel}`, integrations: channelAccounts }]
      : channelAccounts.map((integration) => ({ key: `account:${integration.id}`, integrations: [integration] })),
  )

  function changeSharing(checked: boolean) {
    if (!checked) {
      setDrafts((current) => {
        const next = new Map(current)
        for (const [channel, channelAccounts] of byChannel) {
          const shared = current.get(`channel:${channel}`)
          if (!shared || channelAccounts.length < 2) continue
          for (const { id } of channelAccounts) {
            const key = `account:${id}`
            if (!next.has(key)) next.set(key, shared)
          }
        }
        return next
      })
    }
    setShareWithinChannel(checked)
  }

  return (
    <div hidden={!active} className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Krok 3. Ustawienia ofert</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start gap-2">
            <Checkbox id="share-offer-settings" checked={shareWithinChannel} onCheckedChange={changeSharing}
              aria-describedby="share-offer-settings-hint" className="mt-0.5" />
            <div className="space-y-1">
              <label htmlFor="share-offer-settings" className="text-sm font-medium">Ustaw kategorię i parametry tylko raz</label>
              <p id="share-offer-settings-hint" className="text-sm text-muted-foreground">
                Masz dwa konta eMAG? Wybierz kategorię i parametry raz dla obu. Cennik dostawy wybierasz osobno dla każdego konta.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="include-photos-in-description" checked={includePhotosInDescription} onCheckedChange={onPhotosSettingChange}
              aria-describedby="include-photos-in-description-hint" className="mt-0.5" />
            <div className="space-y-1">
              <label htmlFor="include-photos-in-description" className="text-sm font-medium">Dołącz wszystkie zdjęcia do opisu</label>
              <p id="include-photos-in-description-hint" className="text-sm text-muted-foreground">
                Na Allegro i ERLI zdjęcia pojawią się pod opisem, jedno po drugim.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
      {!canRead && <p role="alert" className="text-sm text-destructive">Brak uprawnienia do odczytu integracji.</p>}
      {canRead && accounts.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie kont integracji…</p>}
      {canRead && accounts.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{accounts.error.message}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => { void accounts.refetch() }}>Ponów pobieranie</Button>
        </div>
      )}
      {canRead && accounts.isSuccess && integrations.length === 0 && (
        <p className="text-sm text-muted-foreground">Brak włączonych kont Allegro, ERLI lub eMAG.</p>
      )}
      {groups.map((group) => (
        <ProductCreateListingSettings key={group.key} integrations={group.integrations} active={active}
          settings={drafts.get(group.key) ?? emptySettings} onChange={(value) => setDrafts((current) => new Map(current).set(group.key, value))}
          shippingRates={shippingRates} onShippingRateChange={(id, value) => setShippingRates((current) => new Map(current).set(id, value))} />
      ))}
      <Button type="button" variant="outline" onClick={onBack}><ArrowLeft aria-hidden="true" /> Wróć do danych produktu</Button>
    </div>
  )
}
