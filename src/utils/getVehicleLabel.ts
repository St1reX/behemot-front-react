import type { CarGeneration } from '@/types/vehicles/vehicle.types'

export function getVehicleLabel(record: { type: 'generation'; item: Pick<CarGeneration, 'startProduction' | 'endProduction'> }
  | { type: 'brand' | 'model'; item: { name: string } }): string {
  return record.type === 'generation'
    ? `${record.item.startProduction} – ${record.item.endProduction ?? 'obecnie'}`
    : record.item.name
}
