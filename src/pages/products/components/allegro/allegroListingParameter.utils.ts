import type { AllegroParameterValue } from '@/types/marketplaceIntegrations/offers/offers.types'

export function normalizeAllegroParameter(value: AllegroParameterValue | null): AllegroParameterValue | null {
  if (!value) return null
  if (value.rangeValue) return { rangeValue: {
    from: value.rangeValue.from.trim().replace(',', '.'), to: value.rangeValue.to.trim().replace(',', '.'),
  } }
  const values = value.values?.map((entry) => entry.trim()).filter(Boolean)
  const valuesIds = value.valuesIds?.length ? value.valuesIds : undefined
  return values?.length || valuesIds ? { values: values?.length ? values : undefined, valuesIds } : null
}
