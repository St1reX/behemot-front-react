import { useQuery } from '@tanstack/react-query'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'

const fields = [
  { key: 'returnPolicyId', options: 'returnPolicies', label: 'Warunki zwrotów' },
  { key: 'impliedWarrantyId', options: 'impliedWarranties', label: 'Warunki reklamacji' },
  { key: 'responsibleProducerId', options: 'responsibleProducers', label: 'Dane producenta (GPSR)' },
] as const

export function useAllegroPublicationDefaults(accountId: string) {
  const queryKey = ['marketplace-publication-defaults', accountId]
  const settings = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationDefaults(accountId, signal),
    retry: false,
  })
  const defaults = settings.data?.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ? settings.data.defaults : undefined
  const options = useQuery({
    queryKey: ['marketplace-publication-options', accountId],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationOptions(accountId, signal),
    select: (result) => result.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ? result.options : undefined,
    enabled: defaults !== undefined,
    staleTime: 60_000,
    retry: false,
  })
  const saved = {
    returnPolicyId: defaults?.returnPolicyId ?? '',
    impliedWarrantyId: defaults?.impliedWarrantyId ?? '',
    responsibleProducerId: defaults?.responsibleProducerId ?? '',
    safetyInformation: defaults?.safetyInformation ?? '',
  }
  const fieldValues = fields.map((field) => {
    const choices = options.data?.[field.options]
    const automatic = field.key === 'responsibleProducerId' ? undefined
      : choices?.length === 1 ? choices[0] : choices?.find(({ name }) => name === 'default')
    const savedId = saved[field.key]
    const effective = savedId ? choices?.find(({ id }) => id === savedId) : automatic
    return { ...field, choices, automatic, effective }
  })
  const missing = defaults !== undefined && options.isSuccess
    && fieldValues.some(({ key, effective }) => key !== 'responsibleProducerId' && !effective)
  return { queryKey, settings, defaults, options, saved, fieldValues, missing }
}
