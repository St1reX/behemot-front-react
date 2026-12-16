import { useQuery, useQueryClient } from '@tanstack/react-query'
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
import type { ProductCreateListingInput, ProductCreateOfferSettings } from '@/types/products/product.types'
import type { MarketplaceListingSetupParameters } from '@/types/marketplaceIntegrations/offers/offers.types'
import { matchesAllegroParameterCondition, normalizeAllegroParameter } from '@/pages/productDetails/components/offers/editing/allegro/allegroListingParameter.utils'
import { productCreateListingParametersKey } from '../hooks/useProductCreateListingParameters'
import { ProductCreateListingSettings } from './ProductCreateListingSettings'

const availableChannels = new Set<MarketplaceIntegrationChannel>([
  MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO,
  MARKETPLACE_INTEGRATION_CHANNELS.ERLI,
  MARKETPLACE_INTEGRATION_CHANNELS.EMAG,
])
const emptySettings: ProductCreateOfferSettings = { parameterValues: new Map() }

export function ProductCreateListingsStep({ active, includePhotosInDescription, onPhotosSettingChange, onBack, onSave, saving, saveError }: {
  active: boolean
  includePhotosInDescription: boolean
  onPhotosSettingChange: (value: boolean) => void
  onBack: () => void
  onSave: (integrations: ProductCreateListingInput[]) => void
  saving: boolean
  saveError?: string
}) {
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const [shareWithinChannel, setShareWithinChannel] = useState(true)
  const [drafts, setDrafts] = useState(new Map<string, ProductCreateOfferSettings>())
  const [shippingRates, setShippingRates] = useState(new Map<string, string>())
  const [settingsError, setSettingsError] = useState<string>()
  const canRead = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`)
  const canCreateDrafts = canRead && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const accounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: active && canRead,
    retry: false,
  })
  const integrations = canCreateDrafts ? (accounts.data ?? []).filter(({ isEnabled, channel }) =>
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

  function save() {
    setSettingsError(undefined)
    const offers: ProductCreateListingInput[] = []
    for (const group of groups) {
      const { category, parameterValues } = drafts.get(group.key) ?? emptySettings
      const accountNames = group.integrations.map(({ name }) => name).join(', ')
      if (!category) {
        setSettingsError(`Wybierz kategorię oferty dla konta: ${accountNames}.`)
        return
      }
      const missingShippingRate = group.integrations.find(({ channel, id }) =>
        (channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO || channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI)
        && !shippingRates.get(id),
      )
      if (missingShippingRate) {
        setSettingsError(`Wybierz cennik dostawy dla konta „${missingShippingRate.name}”.`)
        return
      }
      const integrationIds = group.integrations.map(({ id }) => id)
      const options = queryClient.getQueryData<MarketplaceListingSetupParameters>(productCreateListingParametersKey(integrationIds, category.id))
      if (!options) {
        setSettingsError(`Przed zapisaniem wczytaj parametry kategorii dla konta: ${accountNames}.`)
        return
      }
      const getValue = (id: string) => parameterValues.get(id) ?? null
      const fields = options.parameters.filter((field) =>
        !field.displayedIf || matchesAllegroParameterCondition(field.displayedIf, getValue),
      )
      const missing = fields.find((field) => field.editable
        && (field.required || (field.requiredIf && matchesAllegroParameterCondition(field.requiredIf, getValue)))
        && !normalizeAllegroParameter(getValue(field.id)))
      if (missing) {
        setSettingsError(`Uzupełnij wymagany parametr „${missing.name}” dla konta: ${accountNames}.`)
        return
      }
      const parameters = fields.flatMap(({ id, editable }) => {
        const value = editable ? normalizeAllegroParameter(getValue(id)) : null
        return value ? [{ id, value }] : []
      })
      const incompleteRange = parameters.find(({ value: { rangeValue } }) => rangeValue && (!rangeValue.from || !rangeValue.to))
      if (incompleteRange) {
        const parameter = fields.find(({ id }) => id === incompleteRange.id)
        setSettingsError(`Uzupełnij obie granice parametru „${parameter?.name ?? incompleteRange.id}” dla konta: ${accountNames}.`)
        return
      }
      offers.push(...integrationIds.map((integrationId) => ({
        integrationId, categoryId: category.id, parameters, shippingRateId: shippingRates.get(integrationId) || undefined,
      })))
    }
    onSave(offers)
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
      {!canCreateDrafts && <p className="text-sm text-muted-foreground">Masz możliwość zapisania produktu w Behemocie. Tworzenie szkiców wymaga uprawnień do integracji.</p>}
      {canCreateDrafts && accounts.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie kont integracji…</p>}
      {canCreateDrafts && accounts.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{accounts.error.message}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => { void accounts.refetch() }}>Ponów pobieranie</Button>
        </div>
      )}
      {canCreateDrafts && accounts.isSuccess && integrations.length === 0 && (
        <p className="text-sm text-muted-foreground">Brak włączonych kont Allegro, ERLI lub eMAG.</p>
      )}
      {groups.map((group) => (
        <ProductCreateListingSettings key={group.key} integrations={group.integrations} active={active}
          settings={drafts.get(group.key) ?? emptySettings} onChange={(value) => setDrafts((current) => new Map(current).set(group.key, value))}
          shippingRates={shippingRates} onShippingRateChange={(id, value) => setShippingRates((current) => new Map(current).set(id, value))} />
      ))}
      {(settingsError || saveError) && <p role="alert" className="text-sm text-destructive">{settingsError ?? saveError}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={saving}><ArrowLeft aria-hidden="true" /> Wróć do danych produktu</Button>
        <Button type="button" onClick={save} disabled={saving || (canCreateDrafts && !accounts.isSuccess)}>
          {saving ? 'Zapisywanie produktu…' : integrations.length ? 'Zapisz produkt i przygotuj szkice' : 'Zapisz produkt'}
        </Button>
      </div>
    </div>
  )
}
