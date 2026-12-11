import type { ErliDispatchTime } from '@/types/marketplaceIntegrations/accounts/publicationDefaults.schema'

export const erliDispatchTimeUnitLabels = {
  hour: 'Godziny', day: 'Dni robocze', month: 'Miesiące',
} satisfies Record<ErliDispatchTime['unit'], string>

export function formatErliDispatchTime({ period, unit }: ErliDispatchTime) {
  return `${period} ${{ hour: 'godz.', day: 'dni rob.', month: 'mies.' }[unit]}`
}
