import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { vehicleApiClient } from '@/api/vehicles/VehicleApiClient'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useAccess } from '@/hooks/useAccess'
import type { VehicleRecord } from '@/types/vehicles/vehicle.types'
import { VEHICLE_ENTITIES } from '../vehicle.constants'

export function useVehicleCatalog(brandId: string | null, modelId: string | null) {
  const { requirePrivilege } = useAccess()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const validSelection = (brandId === null || z.uuid().safeParse(brandId).success)
    && (modelId === null || (brandId !== null && z.uuid().safeParse(modelId).success))
  const canReadModels = requirePrivilege(`${ENTITIES.CAR_MODEL}:${ACTIONS.READ}`)
  const canReadGenerations = requirePrivilege(`${ENTITIES.CAR_GENERATION}:${ACTIONS.READ}`)
  const listParams = { page, pageSize: DEFAULT_PAGE_SIZE, search: search || undefined }

  const brand = useQuery({
    queryKey: ['vehicles', 'brand', brandId],
    queryFn: ({ signal }) => vehicleApiClient.brands.get(brandId!, signal),
    enabled: validSelection && Boolean(brandId),
    retry: false,
  })
  const selectedBrand = brand.data
  const model = useQuery({
    queryKey: ['vehicles', 'model', modelId],
    queryFn: ({ signal }) => vehicleApiClient.models.get(modelId!, signal),
    enabled: validSelection && Boolean(selectedBrand) && Boolean(modelId) && canReadModels,
    retry: false,
  })
  const selectedModel = selectedBrand && canReadModels && model.data?.carBrand.id === brandId ? model.data : undefined

  const brands = useQuery({
    queryKey: ['vehicles', 'brands', listParams],
    queryFn: ({ signal }) => vehicleApiClient.brands.list(listParams, signal),
    enabled: validSelection && !brandId && requirePrivilege(`${ENTITIES.CAR_BRAND}:${ACTIONS.READ}`),
    retry: false,
  })
  const models = useQuery({
    queryKey: ['vehicles', 'models', brandId, listParams],
    queryFn: ({ signal }) => vehicleApiClient.models.listByBrand(brandId!, listParams, signal),
    enabled: validSelection && Boolean(selectedBrand) && !modelId && canReadModels,
    retry: false,
  })
  const generations = useQuery({
    queryKey: ['vehicles', 'generations', modelId, listParams],
    queryFn: ({ signal }) => vehicleApiClient.generations.listByModel(modelId!, listParams, signal),
    enabled: validSelection && Boolean(selectedModel) && canReadGenerations,
    retry: false,
  })

  const level = modelId ? 'generation' : brandId ? 'model' : 'brand'
  const currentQuery = modelId ? generations : brandId ? models : brands
  const navigationError = brand.error ?? model.error ?? currentQuery.error
  const missingSelection = Boolean(selectedBrand) && canReadModels && Boolean(modelId)
    && model.isSuccess && model.data.carBrand.id !== brandId
  const deniedLevel = brandId && !canReadModels ? 'model'
    : modelId && !canReadGenerations ? 'generation' : null
  const canCreate = requirePrivilege(`${VEHICLE_ENTITIES[level]}:${ACTIONS.CREATE}`)
    && !navigationError && !missingSelection && validSelection && !deniedLevel
    && (level === 'brand' || (level === 'model' ? Boolean(selectedBrand) : Boolean(selectedModel)))
  const records: VehicleRecord[] = level === 'brand'
    ? (brands.data?.items ?? []).map((item) => ({ type: 'brand', item }))
    : level === 'model'
      ? (models.data?.items ?? []).map((item) => ({ type: 'model', item }))
      : (generations.data?.items ?? []).map((item) => ({ type: 'generation', item }))
  const total = currentQuery.data?.total
  const totalPages = Math.max(1, Math.ceil((total ?? 0) / DEFAULT_PAGE_SIZE))

  useEffect(() => {
    if (total !== undefined && page > totalPages) setPage(totalPages)
  }, [total, page, totalPages])

  function refresh() {
    void currentQuery.refetch()
    if (brandId) void brand.refetch()
    if (modelId && canReadModels) void model.refetch()
  }

  function changeSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  return {
    selectedBrand,
    selectedModel,
    level,
    invalidSelection: !validSelection || missingSelection,
    deniedLevel,
    canCreate,
    records,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
    total,
    search,
    setPage,
    changeSearch,
    isPending: currentQuery.isPending,
    isFetching: currentQuery.isFetching || brand.isFetching || model.isFetching,
    error: navigationError,
    refresh,
  }
}
