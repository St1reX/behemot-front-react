import { ChevronDown, LockKeyhole, Package, Search, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { AllegroListingEditOptions, AllegroListingParameter, AllegroParameterChange, AllegroParameterCondition, AllegroParameterValue } from '@/types/marketplaceIntegrations/offers/offers.types'
import { normalizeAllegroParameter } from './allegroListingParameter.utils'
import { MarketplaceListingParameterField } from '../MarketplaceListingParameterField'

export function AllegroListingParametersEditor({ groups, changes, disabled, searchValue, onSearchChange, onChange }: {
  groups: AllegroListingEditOptions['parameterGroups']
  changes: Record<string, AllegroParameterChange>
  disabled: boolean
  searchValue: string
  onSearchChange: (value: string) => void
  onChange: (key: string, change: AllegroParameterChange | null) => void
}) {
  const search = searchValue.trim().toLocaleLowerCase('pl-PL')
  const visibleGroups = groups.map((group) => {
    const key = group.productIndex ?? 'offer'
    const getValue = (id: string) => {
      for (const candidate of [group, ...groups]) {
        const field = candidate.parameters.find((parameter) => parameter.id === id)
        if (!field) continue
        const change = changes[(candidate.productIndex ?? 'offer') + ':' + id]
        return change ? change.value : field.value
      }
      return null
    }
    const parameters = group.parameters.filter((parameter) =>
      parameter.name.toLocaleLowerCase('pl-PL').includes(search)
      && (!parameter.displayedIf || matchesCondition(parameter.displayedIf, getValue) || Boolean(getValue(parameter.id))))
    return {
      group, key, getValue,
      editable: parameters.filter((parameter) => parameter.editable),
      readOnly: parameters.filter((parameter) => !parameter.editable),
    }
  }).filter(({ editable, readOnly }) => editable.length || readOnly.length)

  return (
    <section className="min-w-0 space-y-3 border-t pt-4" aria-labelledby="allegro-parameters-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="allegro-parameters-heading" className="font-semibold">Parametry</h3>
        <div className="relative w-full min-w-0 sm:w-64">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Szukaj parametru" placeholder="Szukaj parametru" className="pl-8"
            value={searchValue} onChange={(event) => onSearchChange(event.target.value)} />
        </div>
      </div>
      {visibleGroups.length === 0 && (
        <p role="status" className="rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">
          {search ? 'Brak parametrów pasujących do wyszukiwania.' : 'Brak parametrów do wyświetlenia.'}
        </p>
      )}
      {visibleGroups.map(({ group, key, getValue, editable, readOnly }) => {
        const Icon = group.productIndex === null ? Tag : Package
        return (
          <Collapsible key={String(key) + (search ? ':search' : '')} defaultOpen={Boolean(search) || editable.length > 0}
            className="min-w-0 overflow-hidden rounded-xl border bg-card">
            <CollapsibleTrigger render={<Button type="button" variant="ghost"
              className="group/parameters h-auto min-h-14 w-full min-w-0 justify-start gap-3 rounded-none whitespace-normal px-3 py-2 text-left sm:px-4" />}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border bg-muted/50 text-muted-foreground">
                <Icon aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">{group.label}</span>
              <ChevronDown aria-hidden="true" className="text-muted-foreground group-aria-expanded/parameters:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent className="min-w-0 border-t">
              {editable.length > 0 && (
                <ul className="divide-y">
                  {editable.map((field) => {
                    const changeKey = key + ':' + field.id
                    const change = changes[changeKey]
                    return (
                      <li key={field.id} className={cn('min-w-0 px-3 py-2.5 sm:px-4', change && 'bg-primary/5')}>
                        <MarketplaceListingParameterField field={field} disabled={disabled}
                          required={field.required || Boolean(field.requiredIf && matchesCondition(field.requiredIf, getValue))}
                          dependencyValues={field.dependsOnParameterId ? getValue(field.dependsOnParameterId)?.valuesIds : undefined}
                          value={change ? change.value : field.value}
                          onChange={(value) => {
                            const unchanged = JSON.stringify(normalizeAllegroParameter(value)) === JSON.stringify(normalizeAllegroParameter(field.value))
                            onChange(changeKey, unchanged ? null : {
                              id: field.id, productIndex: group.productIndex ?? undefined, productId: group.productId ?? undefined, value,
                            })
                          }} />
                      </li>
                    )
                  })}
                </ul>
              )}
              {readOnly.length > 0 && (
                <Collapsible defaultOpen={Boolean(search) || editable.length === 0} className={cn('bg-muted/25', editable.length > 0 && 'border-t')}>
                  <CollapsibleTrigger render={<Button type="button" variant="ghost"
                    className="group/readonly h-10 w-full justify-start gap-2 rounded-none px-3 sm:px-4" />}>
                    <LockKeyhole aria-hidden="true" className="size-3.5 text-muted-foreground" />
                    <span className="flex-1 text-left text-xs">Tylko do odczytu</span>
                    <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground group-aria-expanded/readonly:rotate-180" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="border-t">
                    <ReadOnlyParameters parameters={readOnly} />
                  </CollapsibleContent>
                </Collapsible>
              )}
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </section>
  )
}

function ReadOnlyParameters({ parameters }: { parameters: AllegroListingParameter[] }) {
  return (
    <dl className="divide-y divide-border/60 px-3 text-sm sm:px-4">
      {parameters.map(({ id, name, unit, displayValue }) => (
        <div key={id} className="grid min-w-0 gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:gap-4">
          <dt className="wrap-anywhere text-muted-foreground">{name}{unit && ' (' + unit + ')'}</dt>
          <dd className="wrap-anywhere">{displayValue || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

function matchesCondition(condition: AllegroParameterCondition, getValue: (id: string) => AllegroParameterValue | null) {
  return (condition.parametersWithValue ?? []).every(({ id, oneOfValueIds }) =>
    getValue(id)?.valuesIds?.some((value) => oneOfValueIds.includes(value)))
    && (condition.parametersWithoutValue ?? []).every(({ id }) => !normalizeAllegroParameter(getValue(id)))
}
