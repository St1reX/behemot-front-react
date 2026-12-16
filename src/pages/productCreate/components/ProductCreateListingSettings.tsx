import { useId, useState } from 'react'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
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
  const { category, parameterValues } = settings
  const [firstAccount] = integrations
  const shared = integrations.length > 1
  const hasShippingRates = firstAccount.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO
    || firstAccount.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI
  const parameters = useProductCreateListingParameters(integrations, category?.id, active)

  const getParameterValue = (id: string) => parameterValues.get(id) ?? null
  const parameterPhrase = parameterSearch.trim().toLocaleLowerCase('pl-PL')
  const visibleParameters = parameters.data?.parameters.filter((field) =>
    (!field.displayedIf || matchesAllegroParameterCondition(field.displayedIf, getParameterValue))
    && field.name.toLocaleLowerCase('pl-PL').includes(parameterPhrase),
  ) ?? []

  function chooseCategory(option: MarketplaceListingCategory) {
    if (category?.id === option.id) return
    onChange({ category: option, parameterValues: new Map() })
    setParameterSearch('')
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[firstAccount.channel]}{!shared && ` · ${firstAccount.name}`}</CardTitle>
        {shared && <p className="text-sm text-muted-foreground wrap-anywhere">
          Wybrana kategoria i parametry będą takie same na kontach {integrations.map(({ name }) => name).join(', ')}.
        </p>}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className={hasShippingRates ? 'grid items-start gap-4 md:grid-cols-2' : undefined}>
          <ProductCreateCategoryPicker active={active} integrations={integrations} selected={category} onSelect={chooseCategory} />
          {hasShippingRates && (
            <div className="min-w-0 space-y-4">
              {integrations.map((integration) => (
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
            {parameters.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie parametrów…</p>}
            {parameters.isError && (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">{parameters.error.message}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => { void parameters.refetch() }}>Ponów pobieranie parametrów</Button>
              </div>
            )}
            {parameters.data?.warnings.map((warning) => <p role="status" key={warning} className="text-sm text-muted-foreground">{warning}</p>)}
            {parameters.isSuccess && visibleParameters.length === 0 && (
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
