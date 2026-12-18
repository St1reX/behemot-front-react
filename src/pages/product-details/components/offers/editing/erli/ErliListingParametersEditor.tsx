import { Search } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { ErliListingEditOptions, ErliListingParameter, ErliParameterChange, MarketplaceListingParameterValue } from '@/types/marketplaceIntegrations/offers/offers.types'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'

function normalizeValue(value: MarketplaceListingParameterValue | null, type: ErliListingParameter['type']): ErliParameterChange['value'] {
  if (value?.rangeValue) {
    const from = value.rangeValue.from.trim().replace(',', '.')
    const to = value.rangeValue.to.trim().replace(',', '.')
    return from || to ? { rangeValue: { from, to } } : null
  }
  if (value?.valuesIds?.length) return { valuesIds: value.valuesIds }
  const values = value?.values?.map((entry) => type === 'number' ? entry.trim().replace(',', '.') : entry.trim()).filter(Boolean)
  return values?.length ? { values } : null
}

export function ErliListingParametersEditor({ options, changes, disabled, onChange }: {
  options: NonNullable<ErliListingEditOptions['categoryParameters']>
  changes: Record<string, MarketplaceListingParameterValue | null>
  disabled: boolean
  onChange: (id: string, value: MarketplaceListingParameterValue | null | undefined) => void
}) {
  const [searchValue, setSearchValue] = useState('')
  const search = searchValue.trim().toLocaleLowerCase('pl-PL')
  const fields = options.fields.filter(({ name }) => name.toLocaleLowerCase('pl-PL').includes(search))

  return (
    <section className="min-w-0 space-y-3 border-t pt-4" aria-labelledby="erli-parameters-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="erli-parameters-heading" className="font-semibold">Parametry kategorii</h3>
          <p className="text-sm text-muted-foreground">{options.category.name}</p>
        </div>
        {options.fields.length > 0 && (
          <div className="relative w-full min-w-0 sm:w-64">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="pl-8"
              value={searchValue} onChange={(event) => setSearchValue(event.target.value)} />
          </div>
        )}
      </div>
      {fields.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-card">
          {fields.map((field) => (
            <li key={field.id} className={cn('min-w-0 px-3 py-2.5 sm:px-4', Object.hasOwn(changes, field.id) && 'bg-primary/5')}>
              {field.editable ? (
                <div className="space-y-1">
                  <MarketplaceListingParameterField field={field} disabled={disabled} required={field.required} clearable={field.clearable || !field.value}
                    value={Object.hasOwn(changes, field.id) ? changes[field.id] : field.value} onChange={(value) => onChange(field.id, value)} />
                  {!field.value && field.displayValue && !Object.hasOwn(changes, field.id) && (
                    <p className="text-sm text-muted-foreground">Aktualna wartość: {field.displayValue}</p>
                  )}
                  {Object.hasOwn(changes, field.id) && (
                    <Button type="button" size="sm" variant="ghost" disabled={disabled}
                      aria-label={`Cofnij zmianę parametru „${field.name}”`} onClick={() => onChange(field.id, undefined)}>
                      Cofnij zmianę
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid gap-1 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:gap-4">
                  <span className="wrap-anywhere">{field.name}{field.unit && ' (' + field.unit + ')'}</span>
                  <span className="wrap-anywhere text-muted-foreground">{field.displayValue || '—'} <span className="text-xs">(tylko odczyt)</span></span>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {search ? 'Brak parametrów pasujących do wyszukiwania.' : 'ERLI nie udostępnia parametrów dla tej kategorii.'}
        </p>
      )}
    </section>
  )
}

export function getErliParameterChanges(fields: ErliListingParameter[], drafts: Record<string, MarketplaceListingParameterValue | null>) {
  return fields.flatMap((field) => {
    if (!Object.hasOwn(drafts, field.id)) return []
    const value = normalizeValue(drafts[field.id], field.type)
    if (JSON.stringify(value) === JSON.stringify(normalizeValue(field.value, field.type))) return []
    return [{ id: field.id, value }]
  })
}
