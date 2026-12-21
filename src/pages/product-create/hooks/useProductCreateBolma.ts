import { useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { productApiClient } from '@/api/products/ProductApiClient'
import type { ProductBolmaPublication, ProductBolmaSelection, ProductCreateFitment } from '@/types/products/product.types'
import { getVehicleLabel } from '@/pages/vehicles/vehicle.utils'

export function useProductCreateBolma(fitments: ProductCreateFitment[], enabled: boolean, reserved: string[] = []) {
  const [selections, setSelections] = useState(new Map<string, ProductBolmaSelection>())
  const queries = useQueries({
    queries: fitments.map(({ model, generation }) => ({
      queryKey: ['bolma-categories', model.id, generation?.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => productApiClient.getBolmaCategories(model.id, generation?.id, signal),
      enabled,
      retry: false,
    })),
  })

  function select(id: string, value?: ProductBolmaSelection) {
    setSelections((current) => {
      const next = new Map(current)
      if (value) next.set(id, value)
      else next.delete(id)
      return next
    })
  }

  // Reserve manual choices before assigning automatic matches in fitment order.
  const owners = new Map<string, string>(reserved.map((categoryId) => [categoryId, '']))
  for (const { id } of fitments) {
    const selection = selections.get(id)
    if (selection && 'categoryId' in selection && selection.categoryId && !owners.has(selection.categoryId)) owners.set(selection.categoryId, id)
  }
  queries.forEach(({ data }, index) => {
    const id = fitments[index].id
    const match = data?.matchedCategoryId
    if (match && !selections.has(id) && !owners.has(match)) owners.set(match, id)
  })

  const catalogue = queries.find((query) => query.isSuccess)?.data
  const branches = catalogue?.branches ?? []
  const branchLabels = new Map(branches.map((branch) => [branch.id, branch.label]))
  const categories = catalogue?.categories.flatMap(({ id: categoryId, label }) => {
    const type = branchLabels.get(categoryId.slice(0, 6))
    const suffix = ` (${type})`
    if (!type || !label.endsWith(suffix)) return []
    const [brand, ...parts] = label.slice(0, -suffix.length).split(' · ')
    if (!brand || !parts.length) return []
    return [{ id: categoryId, label: type, brand, model: parts.join(' · ') }]
  }) ?? []
  const brands = [...new Set(categories.map((item) => item.brand))].map((label) => ({ id: label, label }))

  const rows = fitments.map(({ id, model, generation }, index) => {
    const query = queries[index]
    const selection = selections.get(id)
    const match = categories.find((category) => category.id === query.data?.matchedCategoryId)
    const taken = Boolean(match && owners.get(match.id) !== id)
    const automatic = !selection && !taken ? match : undefined
    const creating = selection !== undefined && 'branchId' in selection
    const brand = creating ? '' : selection?.brand ?? automatic?.brand ?? ''
    const modelName = creating ? '' : selection?.model ?? automatic?.model ?? ''
    const categoryId = creating ? '' : selection?.categoryId ?? automatic?.id ?? ''
    const brandCategories = categories.filter((category) => category.brand === brand)
    const types = brandCategories.filter((category) => category.model === modelName)
    const available = types.filter((type) => !owners.has(type.id) || owners.get(type.id) === id)
    let category: ProductBolmaPublication['fitments'][number]['category'] | undefined
    if (creating && branchLabels.has(selection.branchId)) category = { action: 'create', branchId: selection.branchId }
    if (available.some((type) => type.id === categoryId)) category = { action: 'select', categoryId }

    const years = generation ? getVehicleLabel({ type: 'generation', item: generation }) : 'Wszystkie roczniki'
    return {
      id, query, branches, creating, branchId: creating ? selection.branchId : '', brand, modelName, categoryId,
      label: `${model.carBrand.name} ${model.name} · ${years}`,
      brands,
      models: [...new Set(brandCategories.map((item) => item.model))].map((label) => ({ id: label, label })),
      available, automatic: Boolean(automatic), taken: (!selection && taken) || (types.length > 0 && !available.length),
      publication: category && query.isSuccess ? { carModelId: model.id, carGenerationId: generation?.id ?? null, category } : null,
    }
  })
  return { rows, select }
}
