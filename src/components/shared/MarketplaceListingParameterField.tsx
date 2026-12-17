import { X } from 'lucide-react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'
import type { AllegroListingParameter, MarketplaceListingParameterValue } from '@/types/marketplaceIntegrations/offers/offers.types'

export function MarketplaceListingParameterField({ field, value, disabled, required, clearable = true, dependencyValues = [], loadMore, onChange }: {
  field: Pick<AllegroListingParameter, 'name' | 'unit' | 'type' | 'dictionary' | 'restrictions'> & {
    displayValue?: string
    customValueId?: string | null
  }
  value: MarketplaceListingParameterValue | null
  disabled: boolean
  required: boolean
  clearable?: boolean
  dependencyValues?: string[]
  loadMore?: ComponentProps<typeof SearchableSelect>['loadMore']
  onChange: (value: MarketplaceListingParameterValue | null) => void
}) {
  const id = useId()
  const label = field.name + (field.unit ? ' (' + field.unit + ')' : '')
  const { restrictions } = field
  if (field.type === 'dictionary') {
    const selected = value?.valuesIds ?? []
    const options = field.dictionary.filter(({ id, dependsOnValueIds }) => selected.includes(id)
      || !dependsOnValueIds?.length || dependsOnValueIds.some((id) => dependencyValues.includes(id)))
      .map((choice) => ({ id: choice.id, label: choice.value }))
    const multiple = restrictions.multipleChoices === true
    const hasCustomValue = Boolean(field.customValueId && selected.includes(field.customValueId))
    const select = (ids: string[]) => onChange(ids.length ? {
      valuesIds: ids,
      ...(field.customValueId && ids.includes(field.customValueId) ? { values: hasCustomValue ? value?.values : [''] } : {}),
    } : null)
    return (
      <ParameterRow id={id} label={label} required={required}>
        {multiple && selected.length > 0 && (
          <ul className="flex flex-wrap gap-1">
            {selected.map((choice) => (
              <li key={choice} className="min-w-0 max-w-full">
                <Button type="button" variant="secondary" size="sm" disabled={disabled || (!clearable && selected.length === 1)}
                  className="h-auto min-h-7 max-w-full gap-1.5 whitespace-normal text-left"
                  aria-label={'Usuń wartość ' + (options.find((option) => option.id === choice)?.label ?? choice)}
                  onClick={() => select(selected.filter((id) => id !== choice))}>
                  <span className="min-w-0 wrap-anywhere">{options.find((option) => option.id === choice)?.label ?? choice}</span>
                  <X aria-hidden="true" className="size-3!" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <SearchableSelect
          id={id} label={label} placeholder={multiple ? 'Dodaj wartość' : 'Wybierz wartość'}
          options={multiple ? options.filter(({ id }) => !selected.includes(id)) : options}
          value={multiple ? '' : selected[0] ?? ''}
          disabled={disabled} clearable={clearable && !multiple && selected.length > 0} loadMore={loadMore}
          onChange={(choice) => {
            if (!multiple && choice === selected[0]) return
            select(multiple ? [...selected, choice] : choice ? [choice] : [])
          }}
        />
        {!multiple && selected.length > 0 && !options.some((option) => option.id === selected[0]) && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="min-w-0 wrap-anywhere">{field.displayValue || selected[0]}</span>
            {clearable && <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => select([])}>Usuń wartość</Button>}
          </div>
        )}
        {hasCustomValue && (
          <Input aria-label={label + ' – własna wartość'} placeholder="Własna wartość" value={value?.values?.[0] ?? ''}
            required maxLength={restrictions.maxLength} onChange={(event) => onChange({ valuesIds: selected, values: [event.target.value] })} />
        )}
      </ParameterRow>
    )
  }

  const inputMode = field.type === 'string' ? undefined : field.type === 'integer' ? 'numeric' : 'decimal'
  if (restrictions.range || value?.rangeValue) {
    const range = value?.rangeValue ?? { from: '', to: '' }
    return (
      <ParameterRow id={id} label={label} required={required} grouped>
        <div className="grid grid-cols-2 gap-2">
          {(['from', 'to'] as const).map((key) => (
            <Input key={key} aria-label={label + (key === 'from' ? ' od' : ' do')} placeholder={key === 'from' ? 'Od' : 'Do'}
              inputMode={inputMode} value={range[key]} required={Boolean(range[key === 'from' ? 'to' : 'from'])}
              onChange={(event) => {
                const next = { ...range, [key]: event.target.value }
                onChange(next.from || next.to ? { rangeValue: next } : null)
              }} />
          ))}
        </div>
      </ParameterRow>
    )
  }

  const values = value?.values?.length ? value.values : ['']
  const limit = restrictions.allowedNumberOfValues ?? Math.max(1, values.length)
  return (
    <ParameterRow id={id} label={label} required={required}>
      {values.map((entry, index) => (
        <div key={index} className="flex gap-2">
          <Input id={index === 0 ? id : undefined} aria-label={index ? label + ' ' + (index + 1) : undefined}
            inputMode={inputMode} maxLength={restrictions.maxLength} value={entry}
            onChange={(event) => onChange({ values: values.map((value, row) => row === index ? event.target.value : value) })} />
          {values.length > 1 && <Button type="button" variant="outline" onClick={() => onChange({ values: values.filter((_, row) => row !== index) })}>Usuń</Button>}
        </div>
      ))}
      {values.length < limit && <Button type="button" size="sm" variant="outline" onClick={() => onChange({ values: [...values, ''] })}>Dodaj wartość</Button>}
    </ParameterRow>
  )
}

function ParameterRow({ id, label, required, grouped, children }: {
  id: string
  label: string
  required: boolean
  grouped?: boolean
  children: ReactNode
}) {
  const caption = <>{label}{required && <span className="ml-1 text-primary" aria-label="Wymagany">*</span>}</>
  const labelClass = 'min-w-0 wrap-anywhere text-sm font-medium sm:pt-1.5'
  return (
    <div className="grid min-w-0 items-start gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:gap-4"
      role={grouped ? 'group' : undefined} aria-labelledby={grouped ? id : undefined}>
      {grouped ? <span id={id} className={labelClass}>{caption}</span>
        : <label htmlFor={id} className={labelClass}>{caption}</label>}
      <div className="min-w-0 space-y-2">{children}</div>
    </div>
  )
}
