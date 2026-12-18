import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { EmagListingParameter } from '@/types/marketplaceIntegrations/offers/offers.types'
import { MarketplaceListingParameterField } from '@/components/shared/MarketplaceListingParameterField'

function getParameterKey({ id, tag }: EmagListingParameter) {
  return `${id}:${tag ?? ''}`
}

export function getEmagParameterChanges(fields: EmagListingParameter[], drafts: Record<string, string[]>) {
  let error: string | undefined
  const changes = fields.flatMap((field) => {
    const draft = drafts[getParameterKey(field)]
    if (!draft) return []
    const values = field.allowCustomValues ? draft.map((value) => value.trim()).filter(Boolean) : draft
    if (JSON.stringify([...values].sort()) === JSON.stringify([...field.values].sort())) return []
    if (values.length === 0 || values.length > 100 || new Set(values).size !== values.length) {
      error ??= `Podaj różne, niepuste wartości parametru „${field.name}”.`
    }
    return [{ id: field.id, tag: field.tag ?? undefined, values }]
  })
  return { changes, error }
}

export function EmagListingParametersEditor({ fields, category, drafts, disabled, onChange }: {
  fields: EmagListingParameter[]
  category: string | null
  drafts: Record<string, string[]>
  disabled: boolean
  onChange: (key: string, values?: string[]) => void
}) {
  const [search, setSearch] = useState('')
  const searchTerm = search.trim().toLocaleLowerCase('pl-PL')
  const matchingFields = fields.filter(({ name, tag }) =>
    name.toLocaleLowerCase('pl-PL').includes(searchTerm) || tag?.toLocaleLowerCase('pl-PL').includes(searchTerm))

  return (
    <section className="min-w-0 space-y-3 border-t pt-4" aria-labelledby="emag-parameters-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="emag-parameters-heading" className="font-semibold">Parametry produktu</h3>
          {category && <p className="text-sm text-muted-foreground">{category}</p>}
        </div>
        <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="sm:w-64"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {matchingFields.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">Brak parametrów pasujących do wyszukiwania.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {matchingFields.map((field) => {
            const key = getParameterKey(field)
            const name = field.tag ? `${field.name} (${field.tag})` : field.name
            const draft = drafts[key]
            const values = draft ?? field.values
            const translatedValues = field.values.map((value) => field.valueLabels?.[value] ?? value).join(', ')
            return (
              <li key={key} className={cn('min-w-0 px-3 py-2.5 sm:px-4', draft && 'bg-primary/5')}>
                {field.editable ? (
                  <>
                    <MarketplaceListingParameterField
                      field={{
                        name,
                        unit: null,
                        type: field.allowCustomValues ? field.numeric ? 'float' : 'string' : 'dictionary',
                        dictionary: [...new Set([...field.dictionary, ...field.values])].map((value) =>
                          ({ id: value, value: field.valueLabels?.[value] ?? value }),
                        ),
                        displayValue: translatedValues,
                        restrictions: {
                          multipleChoices: field.multiple,
                          allowedNumberOfValues: field.multiple ? 100 : 1,
                          maxLength: 255,
                        },
                      }}
                      value={field.allowCustomValues ? { values } : { valuesIds: values }}
                      disabled={disabled} required={field.required} clearable={false}
                      onChange={(value) => onChange(key, value?.values ?? value?.valuesIds ?? [])}
                    />
                    {field.allowCustomValues && translatedValues !== field.values.join(', ') && (
                      <p className="text-sm text-muted-foreground">Aktualna wartość po polsku: {translatedValues}</p>
                    )}
                    {draft && <Button type="button" size="sm" variant="ghost"
                      aria-label={`Cofnij zmianę parametru „${name}”`} onClick={() => onChange(key)}>Cofnij zmianę</Button>}
                  </>
                ) : (
                  <div className="grid gap-1 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:gap-4">
                    <span className="wrap-anywhere">{name}</span>
                    <span className="wrap-anywhere text-muted-foreground">{translatedValues || '—'} <span className="text-xs">(tylko odczyt)</span></span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
