import { useQuery } from '@tanstack/react-query'
import { departmentApiClient } from '@/api/departments/DepartmentApiClient'
import { producerApiClient } from '@/api/producers/ProducerApiClient'
import { productListingTemplateApiClient } from '@/api/product-listing-templates/ProductListingTemplateApiClient'
import { warehouseApiClient } from '@/api/warehouses/WarehouseApiClient'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useAccess } from '@/hooks/useAccess'

export function useProductCreateOptions(active: boolean) {
  const { requirePrivilege } = useAccess()
  const canReadDepartments = requirePrivilege(`${ENTITIES.DEPARTMENT}:${ACTIONS.READ}`)
  const canReadProducers = requirePrivilege(`${ENTITIES.PRODUCER}:${ACTIONS.READ}`)
  const canReadWarehouses = requirePrivilege(`${ENTITIES.WAREHOUSE}:${ACTIONS.READ}`)
  const canReadTemplates = requirePrivilege(`${ENTITIES.PRODUCT_LISTING_TEMPLATE}:${ACTIONS.READ}`)

  const departments = useQuery({
    queryKey: ['departments'], queryFn: ({ signal }) => departmentApiClient.list(signal),
    enabled: active && canReadDepartments, retry: false,
  })
  const producers = useQuery({
    queryKey: ['producers'], queryFn: ({ signal }) => producerApiClient.list(signal),
    enabled: active && canReadProducers, retry: false,
  })
  const warehouses = useQuery({
    queryKey: ['warehouses'], queryFn: ({ signal }) => warehouseApiClient.list(signal),
    enabled: active && canReadWarehouses, retry: false,
  })
  const templates = useQuery({
    queryKey: ['product-listing-templates'], queryFn: ({ signal }) => productListingTemplateApiClient.list(signal),
    enabled: active && canReadTemplates, retry: false,
  })
  return { departments, producers, warehouses, templates, canReadDepartments, canReadProducers, canReadWarehouses, canReadTemplates }
}
