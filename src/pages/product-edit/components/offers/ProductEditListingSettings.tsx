import { AlertTriangle, ChevronDown, LockKeyhole, Search, SlidersHorizontal, Undo2 } from 'lucide-react'
import { useId, useState } from 'react'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { cn } from '@/lib/utils'
import { matchesAllegroParameterCondition, normalizeAllegroParameter } from '@/pages/product-details/components/offers/editing/allegro/allegroListingParameter.utils'
import type { MarketplaceListingParameterValue } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductEditListingChange, ProductEditListingOptions } from '../../types/productEditListings.types'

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
  const searchTerm = search.trim().toLocaleLowerCase('pl-PL')
  const visibleFields = commonFields.flatMap((field) => {
    const getValue = (id: string) => {
      const dependency = first.parameters.find((entry) => entry.id === id && entry.key.split(':')[0] === field.key.split(':')[0])
      return dependency && changes.has(dependency.key) ? changes.get(dependency.key) ?? null : dependency?.value ?? null
    }
    if (field.displayedIf && !matchesAllegroParameterCondition(field.displayedIf, getValue)) return []
    return [{
      field,
      required: field.required || Boolean(field.requiredIf && matchesAllegroParameterCondition(field.requiredIf, getValue)),
      dependencyValues: field.dependsOnParameterId ? getValue(field.dependsOnParameterId)?.valuesIds : undefined,
    }]
  })
  const filteredFields = visibleFields.filter(({ field }) => field.name.toLocaleLowerCase('pl-PL').includes(searchTerm))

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
    <section aria-labelledby={`${fieldId}-category`} className="space-y-3 rounded-lg border p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`${fieldId}-category`} className="min-w-0 wrap-anywhere text-base font-semibold">{category?.name ?? category?.id ?? 'Kategoria niedostępna'}</h3>
        <p className="text-sm text-muted-foreground">{offers.length === 1 ? `Oferta ${listing.externalId}` : `Wspólne ustawienia dla ${offers.length} ofert`}</p>
      </div>
      {warnings.length > 0 && <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <ul className="min-w-0 space-y-1 wrap-anywhere text-sm">
          {warnings.map((warning) => <li key={warning}>{warning}</li>)}
        </ul>
      </div>}
      <fieldset disabled={saving} className="min-w-0 space-y-3">
        {categories.length > 0 ? <div className="space-y-2">
          <label htmlFor={fieldId} className="text-sm font-medium">Zmień kategorię</label>
          <NativeSelect id={fieldId} className="w-full sm:max-w-md" value={categoryId}
            disabled={changesCategorySeparately && changes.size > 0}
            onChange={(event) => apply(event.currentTarget.value, changes)}>
            <option value="">Zachowaj bieżącą kategorię</option>
            {categories.map(({ id, name }) => <option key={id} value={id}>{name ?? id}</option>)}
          </NativeSelect>
          {changesCategorySeparately && categoryId && <p className="text-sm text-muted-foreground">Zapisz nową kategorię, aby móc edytować jej parametry.</p>}
          {changesCategorySeparately && changes.size > 0 && <p className="text-sm text-muted-foreground">Zapisz lub cofnij zmiany parametrów, aby zmienić kategorię.</p>}
        </div> : <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {first.categoryRestriction ?? 'Brak innej kategorii dostępnej dla wszystkich ofert w tej grupie.'}
        </p>}
        {visibleFields.length > 0 && !(changesCategorySeparately && categoryId) && (
          <Collapsible className="min-w-0 overflow-hidden rounded-lg border bg-card">
            <CollapsibleTrigger render={<Button type="button" variant="ghost"
              className="group/parameters h-auto min-h-11 w-full justify-start gap-2 rounded-none px-3 py-2 text-left whitespace-normal" />}>
              <SlidersHorizontal className="shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-anywhere">Parametry do edycji ({visibleFields.length})</span>
              {changes.size > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Zmieniono {changes.size}</span>}
              <ChevronDown className="shrink-0 text-muted-foreground group-aria-expanded/parameters:rotate-180" aria-hidden="true" />
            </CollapsibleTrigger>
            <CollapsibleContent className="border-t">
              <div className="border-b bg-muted/25 p-3">
                <div className="relative sm:max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="pl-9"
                    value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
                </div>
              </div>
              <ul className="divide-y">
                {filteredFields.map(({ field, required, dependencyValues }) => {
                  const changed = changes.has(field.key)
                  return (
                    <li key={field.key} className={cn('min-w-0 space-y-2 p-3', changed && 'bg-primary/5')}>
                      <MarketplaceListingParameterField field={field} disabled={saving} required={required} clearable={field.clearable && !required}
                        dependencyValues={dependencyValues} value={changed ? changes.get(field.key) ?? null : field.mixed ? null : field.value}
                        onChange={(value) => apply(categoryId, new Map(changes).set(field.key, value))} />
                      {field.mixed && !changed && <p className="text-sm text-muted-foreground">Oferty mają różne wartości.</p>}
                      {changed && <Button type="button" size="sm" variant="ghost" aria-label={`Cofnij zmianę parametru ${field.name}`}
                        onClick={() => { const next = new Map(changes); next.delete(field.key); apply(categoryId, next) }}>
                        <Undo2 aria-hidden="true" /> Cofnij zmianę
                      </Button>}
                    </li>
                  )
                })}
              </ul>
              {filteredFields.length === 0 && <p role="status" className="p-3 text-sm text-muted-foreground">Brak parametrów pasujących do wyszukiwania.</p>}
            </CollapsibleContent>
          </Collapsible>
        )}
        {visibleFields.length === 0 && !categoryId && <p className="text-sm text-muted-foreground">Brak parametrów dostępnych do edycji w tej grupie.</p>}
      </fieldset>
      {readonlyFields.length > 0 && <Collapsible className="min-w-0 overflow-hidden rounded-lg border bg-muted/25">
        <CollapsibleTrigger render={<Button type="button" variant="ghost"
          className="group/readonly h-auto min-h-11 w-full justify-start gap-2 rounded-none px-3 py-2 text-left whitespace-normal" />}>
          <LockKeyhole className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 wrap-anywhere">{offers.length === 1 ? 'Parametry tylko do odczytu' : 'Tylko do odczytu w części lub we wszystkich ofertach'} ({readonlyFields.length})</span>
          <ChevronDown className="shrink-0 text-muted-foreground group-aria-expanded/readonly:rotate-180" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t">
          <ul className="grid gap-2 p-3 text-sm sm:grid-cols-2">
            {readonlyFields.map((name) => <li key={name}>{name}</li>)}
          </ul>
        </CollapsibleContent>
      </Collapsible>}
    </section>
  )
}
