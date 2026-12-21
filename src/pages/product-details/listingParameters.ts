import type {
  EmagListingParameter,
  ErliListingParameter,
  ErliParameterChange,
  MarketplaceListingParameterValue,
} from '@/types/marketplaceIntegrations/offers/offers.types'

function normalizeErliValue(value: MarketplaceListingParameterValue | null, type: ErliListingParameter['type']): ErliParameterChange['value'] {
  if (value?.rangeValue) {
    const from = value.rangeValue.from.trim().replace(',', '.')
    const to = value.rangeValue.to.trim().replace(',', '.')
    return from || to ? { rangeValue: { from, to } } : null
  }
  if (value?.valuesIds?.length) return { valuesIds: value.valuesIds }
  const values = value?.values?.map((entry) => type === 'number' ? entry.trim().replace(',', '.') : entry.trim()).filter(Boolean)
  return values?.length ? { values } : null
}

export function getErliParameterChanges(fields: ErliListingParameter[], drafts: Record<string, MarketplaceListingParameterValue | null>) {
  let error: string | undefined
  const changes = fields.flatMap((field) => {
    if (!Object.hasOwn(drafts, field.id)) return []
    const value = normalizeErliValue(drafts[field.id], field.type)
    if (JSON.stringify(value) === JSON.stringify(normalizeErliValue(field.value, field.type))) return []
    if (!value && !field.clearable) error ??= `Uzupełnij parametr „${field.name}”.`
    else if (value && 'rangeValue' in value && (!value.rangeValue.from || !value.rangeValue.to)) {
      error ??= `Podaj obie granice parametru „${field.name}”.`
    } else if (value && ('values' in value ? value.values.length : 'valuesIds' in value ? value.valuesIds.length : 1)
      > field.restrictions.allowedNumberOfValues) {
      error ??= `Parametr „${field.name}” przyjmuje maksymalnie ${field.restrictions.allowedNumberOfValues} wartości.`
    }
    return [{ id: field.id, value }]
  })
  return { changes, error }
}

export function getEmagParameterKey({ id, tag }: EmagListingParameter) {
  return `${id}:${tag ?? ''}`
}

export function getEmagParameterChanges(fields: EmagListingParameter[], drafts: Record<string, string[]>) {
  let error: string | undefined
  const changes = fields.flatMap((field) => {
    const draft = drafts[getEmagParameterKey(field)]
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
