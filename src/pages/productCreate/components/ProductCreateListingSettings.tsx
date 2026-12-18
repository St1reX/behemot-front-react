import { useId, useState } from 'react'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { matchesAllegroParameterCondition } from '@/pages/productDetails/components/offers/editing/allegro/allegroListingParameter.utils'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingCategory } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductCreateOfferSettings } from '@/types/products/product.types'
import { useProductCreateListingParameters } from '../hooks/useProductCreateListingParameters'
import { ProductCreateCategoryPicker } from './ProductCreateCategoryPicker'
import { ProductCreateShippingRates } from './ProductCreateShippingRates'

export function ProductCreateListingSettings({ integrations, active, settings, onChange, shippingRates, onShippingRateChange }: {
  integrations: MarketplaceIntegrationListItem[]
  active: boolean
  settings: ProductCreateOfferSettings
  onChange: (value: ProductCreateOfferSettings) => void
  shippingRates: ReadonlyMap<string, string>
  onShippingRateChange: (integrationId: string, value: string) => void
}) {
  const fieldId = useId()
  const [parameterSearch, setParameterSearch] = useState('')
  const [translateParameters, setTranslateParameters] = useState(false)
  const { category, parameterValues } = settings
  const [firstAccount] = integrations
  const shared = integrations.length > 1
  const isEmag = firstAccount.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG
  const accountsRequiringShippingRates = integrations.filter(({ requiresListingShippingRate }) => requiresListingShippingRate)
  const parameters = useProductCreateListingParameters(integrations, category?.id, active, translateParameters)

  const getParameterValue = (id: string) => parameterValues.get(id) ?? null
  const parameterPhrase = parameterSearch.trim().toLocaleLowerCase('pl-PL')
  const visibleParameters = parameters.data?.parameters.filter((field) =>
    (!field.displayedIf || matchesAllegroParameterCondition(field.displayedIf, getParameterValue))
    && field.name.toLocaleLowerCase('pl-PL').includes(parameterPhrase),
  ) ?? []
  if (isEmag) visibleParameters.sort((a, b) => Number(b.required) - Number(a.required))

  function chooseCategory(option: MarketplaceListingCategory) {
    if (category?.id === option.id) return
    onChange({ category: option, parameterValues: new Map() })
    setParameterSearch('')
  }

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b bg-muted/40 py-3">
        <CardTitle>
          {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[firstAccount.channel]}
          {isEmag && firstAccount.market && ` · ${firstAccount.market}`}
          {!shared && ` · ${firstAccount.name}`}
        </CardTitle>
        {shared && <p className="text-sm text-muted-foreground wrap-anywhere">
          Wybrana kategoria i parametry będą takie same na kontach {integrations.map(({ name }) => name).join(', ')}.
        </p>}
      </CardHeader>
      <CardContent className="space-y-5 py-4">
        <div className={accountsRequiringShippingRates.length > 0 ? 'grid items-start gap-4 md:grid-cols-2' : undefined}>
          <ProductCreateCategoryPicker active={active} integrations={integrations} selected={category} onSelect={chooseCategory} />
          {accountsRequiringShippingRates.length > 0 && (
            <div className="min-w-0 space-y-4">
              {accountsRequiringShippingRates.map((integration) => (
                <ProductCreateShippingRates key={integration.id} integration={integration} active={active} showAccount={shared}
                  value={shippingRates.get(integration.id) ?? ''} onChange={(value) => onShippingRateChange(integration.id, value)} />
              ))}
            </div>
          )}
        </div>
        {category && (
          <section className="space-y-3 border-t pt-4" aria-labelledby={`${fieldId}-parameters`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`${fieldId}-parameters`} className="text-sm font-medium">Parametry kategorii</h3>
              {Boolean(parameters.data?.parameters.length) && (
                <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="sm:w-56"
                  value={parameterSearch} onChange={(event) => setParameterSearch(event.target.value)} />
              )}
            </div>
            {isEmag && (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Switch id={`${fieldId}-translate`} checked={translateParameters} onCheckedChange={setTranslateParameters}
                    aria-describedby={`${fieldId}-translation-warning`} />
                  <label htmlFor={`${fieldId}-translate`} className="text-sm font-medium">Tłumacz parametry na polski</label>
                </div>
                <p id={`${fieldId}-translation-warning`} className="text-sm text-muted-foreground">
                  Automatyczne tłumaczenia nazw i wartości mogą być niedokładne.
                </p>
                {parameters.translatingNames && <p role="status" className="text-sm text-muted-foreground">Tłumaczenie nazw parametrów…</p>}
                {parameters.translatingValues && <p role="status" className="text-sm text-muted-foreground">Tłumaczenie wartości…</p>}
              </div>
            )}
            {parameters.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie parametrów…</p>}
            {parameters.isError && !parameters.data && (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">{parameters.error.message}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => { void parameters.refetch() }}>Ponów pobieranie parametrów</Button>
              </div>
            )}
            {parameters.data?.warnings.map((warning) => <p role="status" key={warning} className="text-sm text-muted-foreground">{warning}</p>)}
            {parameters.data && visibleParameters.length === 0 && (
              <p role="status" className="text-sm text-muted-foreground">
                {parameterPhrase ? 'Brak parametrów pasujących do wyszukiwania.' : 'Brak parametrów do uzupełnienia w tej kategorii.'}
              </p>
            )}
            <ul className="divide-y">
              {visibleParameters.map((field) => (
                <li key={field.id} className="py-2.5">
                  {field.editable ? (
                    <MarketplaceListingParameterField field={field} disabled={false}
                      required={field.required || Boolean(field.requiredIf && matchesAllegroParameterCondition(field.requiredIf, getParameterValue))}
                      dependencyValues={field.dependsOnParameterId ? getParameterValue(field.dependsOnParameterId)?.valuesIds : undefined}
                      value={getParameterValue(field.id)}
                      loadMore={field.hasMoreValues && parameters.hasNextPage ? {
                        loading: parameters.isFetchingNextPage,
                        failed: parameters.isFetchNextPageError,
                        onClick: () => { void parameters.fetchNextPage({ cancelRefetch: false }) },
                      } : undefined}
                      onChange={(value) => {
                        const next = new Map(parameterValues)
                        if (value) next.set(field.id, value)
                        else next.delete(field.id)
                        onChange({ category, parameterValues: next })
                      }} />
                  ) : <p className="text-sm">{field.name} <span className="text-muted-foreground">· niedostępny w kreatorze</span></p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  )
}
