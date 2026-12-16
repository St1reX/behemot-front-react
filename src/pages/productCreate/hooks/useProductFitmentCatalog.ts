import { useQuery } from '@tanstack/react-query'
import { vehicleApiClient } from '@/api/vehicles/VehicleApiClient'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useAccess } from '@/hooks/useAccess'

export function useProductFitmentCatalog(brandId: string, modelId: string) {
  const { requirePrivilege } = useAccess()
  const canReadModels = requirePrivilege(`${ENTITIES.CAR_BRAND}:${ACTIONS.READ}`)
    && requirePrivilege(`${ENTITIES.CAR_MODEL}:${ACTIONS.READ}`)
  const canReadGenerations = requirePrivilege(`${ENTITIES.CAR_GENERATION}:${ACTIONS.READ}`)

  const brands = useQuery({
    queryKey: ['vehicles', 'brands', 'all'],
    queryFn: ({ signal }) => vehicleApiClient.brands.listAll(signal),
    enabled: canReadModels,
    retry: false,
  })
  const models = useQuery({
    queryKey: ['vehicles', 'models', brandId, 'all'],
    queryFn: ({ signal }) => vehicleApiClient.models.listAllByBrand(brandId, signal),
    enabled: canReadModels && Boolean(brandId),
    retry: false,
  })
  const generations = useQuery({
    queryKey: ['vehicles', 'generations', modelId, 'all'],
    queryFn: ({ signal }) => vehicleApiClient.generations.listAllByModel(modelId, signal),
    enabled: canReadModels && canReadGenerations && Boolean(modelId),
    retry: false,
  })

  return { brands, models, generations, canReadModels, canReadGenerations }
}
