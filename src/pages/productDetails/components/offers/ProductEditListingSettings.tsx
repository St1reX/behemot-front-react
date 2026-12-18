import { useId, useState } from 'react'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceListingParameterValue } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductEditListingChange, ProductEditListingOptions } from '../../types/productEditListings.types'
import { matchesAllegroParameterCondition, normalizeAllegroParameter } from './editing/allegro/allegroListingParameter.utils'

export function ProductEditListingSettings({ offers, saving, onChange }: {
  offers: ProductEditListingOptions[]
  saving: boolean
  onChange: (changes: ProductEditListingChange[], invalid: boolean) => void
}) {
  const fieldId = useId()
  const [categoryId, setCategoryId] = useState('')
  const [search, setSearch] = useState('')
  const [changes, setChanges] = useState(new Map<string, MarketplaceListingParameterValue | null>())
  const [first, ...others] = offers
  const { listing, category } = first
  const changesCategorySeparately = listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO
  const categories = first.categories.filter(({ id }) => id !== category?.id
    && others.every((offer) => offer.categories.some((option) => option.id === id)))
  const commonFields = first.parameters.flatMap((field) => {
    const peers = others.map((offer) => offer.parameters.find(({ key }) => key === field.key))
    if (!field.editable || peers.some((peer) => !peer?.editable || peer.type !== field.type)) return []
    return [{
      ...field,
      dictionary: field.dictionary.filter(({ id }) => peers.every((peer) => peer?.dictionary.some((choice) => choice.id === id))),
      required: field.required || peers.some((peer) => peer?.required),
      clearable: field.clearable && peers.every((peer) => peer?.clearable),
      mixed: peers.some((peer) => JSON.stringify(peer?.value) !== JSON.stringify(field.value)),
    }]
  })
  const readonlyFields = [...new Set(offers.flatMap(({ parameters }) =>
    parameters.filter(({ editable }) => !editable).map(({ name }) => name)))]
  const warnings = [...new Set(offers.flatMap((offer) => offer.warnings))]

  function apply(nextCategory: string, nextChanges: typeof changes) {
    setCategoryId(nextCategory)
    setChanges(nextChanges)
    const normalized = new Map([...nextChanges].map(([key, value]) => [key, normalizeAllegroParameter(value)]))
    const invalid = commonFields.some(({ key, required, clearable }) => {
      if (!normalized.has(key)) return false
      const value = normalized.get(key)
      return (!value && (required || !clearable)) || Boolean(value?.rangeValue && (!value.rangeValue.from || !value.rangeValue.to))
    })
    const updates = offers.flatMap((offer) => {
      const changed = new Map([...normalized].filter(([key, value]) => {
        const existing = offer.parameters.find((field) => field.key === key)
        return JSON.stringify(normalizeAllegroParameter(existing?.value ?? null)) !== JSON.stringify(value)
      }))
      if (!nextCategory && !changed.size) return []
      return [{ listing: offer.listing, input: offer.buildUpdate(nextCategory || undefined, changed) }]
    })
    onChange(updates, invalid)
  }

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b bg-muted/40 py-3">
        <CardTitle>{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · {listing.integration.name}</CardTitle>
        {others.length > 0 && <p className="text-sm text-muted-foreground">Zmienione wartości trafią do {offers.length} ofert z tej kategorii.</p>}
      </CardHeader>
      <CardContent className="py-4">
        {warnings.length > 0 && <ul className="mb-4 space-y-1 text-sm text-muted-foreground">
          {warnings.map((warning) => <li key={warning}>{warning}</li>)}
        </ul>}
        <fieldset disabled={saving} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor={fieldId} className="text-sm font-medium">Kategoria</label>
            <NativeSelect id={fieldId} className="w-full" value={categoryId}
              disabled={!categories.length || (changesCategorySeparately && changes.size > 0)}
              onChange={(event) => apply(event.currentTarget.value, changes)}>
              <option value="">{category?.name ?? category?.id ?? 'Brak kategorii'}</option>
              {categories.map(({ id, name }) => <option key={id} value={id}>{name ?? id}</option>)}
            </NativeSelect>
            {categories.length === 0 && <p className="text-sm text-muted-foreground">
              {first.categoryRestriction ?? 'Brak innej kategorii dostępnej dla wszystkich ofert w tej grupie.'}
            </p>}
            {changesCategorySeparately && categoryId && <p className="text-sm text-muted-foreground">Zapisz kategorię, a potem otwórz edycję parametrów nowej kategorii.</p>}
          </div>
          {commonFields.length > 0 && !(changesCategorySeparately && categoryId) && (
            <section className="space-y-2 border-t pt-4" aria-labelledby={`${fieldId}-parameters`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id={`${fieldId}-parameters`} className="text-sm font-medium">Parametry kategorii</h3>
                <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="sm:w-56"
                  value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
              </div>
              <ul className="divide-y">
                {commonFields.filter(({ name }) => name.toLocaleLowerCase('pl-PL').includes(search.trim().toLocaleLowerCase('pl-PL'))).map((field) => {
                  const getValue = (id: string) => {
                    const dependency = first.parameters.find((entry) =>
                      entry.id === id && entry.key.split(':')[0] === field.key.split(':')[0],
                    )
                    return dependency && changes.has(dependency.key) ? changes.get(dependency.key) ?? null : dependency?.value ?? null
                  }
                  if (field.displayedIf && !matchesAllegroParameterCondition(field.displayedIf, getValue)) return null
                  const required = field.required || Boolean(field.requiredIf && matchesAllegroParameterCondition(field.requiredIf, getValue))
                  return (
                    <li key={field.key} className="space-y-2 py-2.5">
                      {field.mixed && !changes.has(field.key) && <p className="text-xs text-muted-foreground">Oferty mają różne wartości.</p>}
                      <MarketplaceListingParameterField field={field} disabled={saving} required={required} clearable={field.clearable && !required}
                        dependencyValues={field.dependsOnParameterId ? getValue(field.dependsOnParameterId)?.valuesIds : undefined}
                        value={changes.has(field.key) ? changes.get(field.key) ?? null : field.mixed ? null : field.value}
                        onChange={(value) => apply(categoryId, new Map(changes).set(field.key, value))} />
                      {changes.has(field.key) && <Button type="button" size="sm" variant="link" className="h-auto px-0"
                        onClick={() => { const next = new Map(changes); next.delete(field.key); apply(categoryId, next) }}>Cofnij zmianę</Button>}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </fieldset>
        {readonlyFields.length > 0 && <details className="mt-4 border-t pt-3">
          <summary className="cursor-pointer text-sm font-medium">Parametry tylko do odczytu w co najmniej jednej ofercie</summary>
          <ul className="mt-2 list-inside list-disc text-sm text-muted-foreground">
            {readonlyFields.map((name) => <li key={name}>{name}</li>)}
          </ul>
        </details>}
      </CardContent>
    </Card>
  )
}
