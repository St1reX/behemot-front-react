import { AlertCircle, AlertTriangle, ChevronDown, Clock3, Languages, Store } from 'lucide-react'
import { useId, useState } from 'react'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { cn } from '@/lib/utils'
import { matchesAllegroParameterCondition } from '@/pages/product-details/components/offers/editing/allegro/allegroListingParameter.utils'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingCategory } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductCreateOfferSettings } from '@/types/products/product.types'
import { useProductCreateListingParameters } from '../../hooks/useProductCreateListingParameters'
import { ProductCreateCategoryPicker } from './ProductCreateCategoryPicker'
import { ProductCreateShippingRates } from './ProductCreateShippingRates'

export function ProductCreateListingSettings({ integration, active, open, onOpenChange, settings, onChange, shippingRate, onShippingRateChange }: {
  integration: MarketplaceIntegrationListItem
  active: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: ProductCreateOfferSettings
  onChange: (value: ProductCreateOfferSettings) => void
  shippingRate: string
  onShippingRateChange: (value: string) => void
}) {
  const fieldId = useId()
  const [parameterSearch, setParameterSearch] = useState('')
  const [translateParameters, setTranslateParameters] = useState(false)
  const { category, parameterValues } = settings
  const isEmag = integration.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG
  const parameters = useProductCreateListingParameters(integration, category?.id, active, translateParameters)

  const getParameterValue = (id: string) => parameterValues.get(id) ?? null
  const parameterPhrase = parameterSearch.trim().toLocaleLowerCase('pl-PL')
  const visibleParameters = parameters.data?.parameters.filter((field) =>
    (!field.displayedIf || matchesAllegroParameterCondition(field.displayedIf, getParameterValue))
    && field.name.toLocaleLowerCase('pl-PL').includes(parameterPhrase),
  ).map((field) => ({
    field, required: field.required || Boolean(field.requiredIf && matchesAllegroParameterCondition(field.requiredIf, getParameterValue)),
  })) ?? []
  const parameterSections = [
    { id: 'required', title: 'Pola obowiązkowe', fields: visibleParameters.filter(({ required }) => required) },
    { id: 'optional', title: 'Pola opcjonalne', fields: visibleParameters.filter(({ required }) => !required) },
  ]

  function chooseCategory(option: MarketplaceListingCategory) {
    if (category?.id === option.id) return
    onChange({ category: option, parameterValues: new Map() })
    setParameterSearch('')
  }

  return (
    <Card className="gap-0 py-0">
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <CardTitle>
          <CollapsibleTrigger render={<Button type="button" variant="ghost"
            className="group/account h-auto min-h-12 w-full justify-start gap-3 rounded-none px-4 py-3 text-left whitespace-normal" />}>
            <Store className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block wrap-anywhere text-base font-semibold">
                {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[integration.channel]}
                {isEmag && integration.market && ` · ${integration.market}`}
                {` · ${integration.name}`}
              </span>
              {category && <span className="block wrap-anywhere text-sm text-muted-foreground group-aria-expanded/account:hidden">
                {category.name}
              </span>}
            </span>
            <ChevronDown aria-hidden="true" className="shrink-0 text-muted-foreground group-aria-expanded/account:rotate-180" />
          </CollapsibleTrigger>
        </CardTitle>
        <CollapsibleContent keepMounted className="border-t">
          <CardContent className="space-y-5 py-4">
            <div className={integration.requiresListingShippingRate ? 'grid items-start gap-4 md:grid-cols-2' : undefined}>
              <ProductCreateCategoryPicker active={active} integrationId={integration.id} selected={category} onSelect={chooseCategory} />
              {integration.requiresListingShippingRate && <ProductCreateShippingRates integration={integration} active={active}
                value={shippingRate} onChange={onShippingRateChange} />}
            </div>
            {category && (
              <section className="space-y-3 border-t pt-4" aria-labelledby={`${fieldId}-parameters`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id={`${fieldId}-parameters`} className="text-base font-semibold">Parametry kategorii</h3>
                  {Boolean(parameters.data?.parameters.length) && (
                    <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="sm:w-56"
                      value={parameterSearch} onChange={(event) => setParameterSearch(event.target.value)} />
                  )}
                </div>
                {isEmag && (
                  <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                    <div className="flex items-start gap-3">
                      <Languages className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <label htmlFor={`${fieldId}-translate`} className="font-semibold">Parametry po polsku</label>
                        <p id={`${fieldId}-translation-warning`} className="text-sm text-muted-foreground">
                          Tłumaczymy nazwy oraz kolejno wartości list, zaczynając od pól obowiązkowych. Tłumaczenie automatyczne może być niedokładne.
                        </p>
                      </div>
                      <Switch id={`${fieldId}-translate`} checked={translateParameters} onCheckedChange={setTranslateParameters}
                        className="shrink-0" aria-describedby={`${fieldId}-translation-warning`} />
                    </div>
                    {parameters.translatingNames && <p role="status" className="flex items-center gap-2 text-sm font-medium">
                      <Spinner className="shrink-0 text-primary" aria-hidden="true" />
                      Tłumaczenie nazw…
                    </p>}
                    {parameters.translationFailed && <div className="flex flex-wrap items-center gap-2">
                      <p role="status" className="text-sm">Część parametrów jest widoczna w oryginale.</p>
                      <Button type="button" size="sm" variant="outline" onClick={parameters.retryTranslations}>Ponów tłumaczenie</Button>
                    </div>}
                  </div>
                )}
                {parameters.isPending && <p role="status" className="flex items-center gap-2 rounded-lg bg-muted/40 p-3 font-medium">
                  <Spinner className="text-primary" aria-hidden="true" /> Wczytywanie parametrów…
                </p>}
                {parameters.isError && !parameters.data && (
                  <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                    <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{parameters.error.message}</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => { void parameters.refetch() }}>Ponów pobieranie parametrów</Button>
                  </div>
                )}
                {Boolean(parameters.data?.warnings.length) && <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <ul className="space-y-1">{parameters.data?.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </div>}
                {parameters.data && visibleParameters.length === 0 && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {parameterPhrase ? 'Brak parametrów pasujących do wyszukiwania.' : 'Brak parametrów do uzupełnienia w tej kategorii.'}
                  </p>
                )}
                {parameterSections.filter(({ fields }) => fields.length > 0).map(({ id, title, fields }) => (
                  <section key={id} aria-labelledby={`${fieldId}-${id}`} className="overflow-hidden rounded-lg border">
                    <h4 id={`${fieldId}-${id}`} className={cn('border-b px-3 py-2.5 text-sm font-semibold sm:px-4',
                      id === 'required' ? 'bg-primary/10' : 'bg-muted/40')}>
                      {title} <span className="ml-1 font-normal text-muted-foreground">({fields.length})</span>
                    </h4>
                    <ul className="divide-y">
                      {fields.map(({ field, required }) => {
                        const translating = parameters.translatingDictionaries.has(field.id)
                        const waiting = parameters.waitingDictionaries.has(field.id)
                        return (
                          <li key={field.id} className={cn('space-y-2 px-3 py-2.5 sm:px-4', waiting && 'bg-muted/40', translating && 'bg-primary/5')}>
                            {field.editable ? (
                              <MarketplaceListingParameterField field={field} disabled={false} required={required}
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
                            {translating && <p role="status" className="flex items-center gap-2 text-sm text-primary">
                              <Spinner className="shrink-0" aria-hidden="true" /> Tłumaczenie wartości…
                            </p>}
                            {waiting && <p className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Clock3 className="size-4 shrink-0" aria-hidden="true" /> Oczekuje na tłumaczenie
                            </p>}
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
              </section>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}
