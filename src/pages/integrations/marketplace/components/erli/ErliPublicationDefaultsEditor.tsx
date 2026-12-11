import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { FormActions } from '@/components/common/FormActions'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { toast } from '@/lib/toast'
import { erliDispatchTimeSchema, type ErliDispatchTime } from '@/types/marketplaceIntegrations/accounts/publicationDefaults.schema'
import { erliDispatchTimeUnitLabels } from '../../utils/erliPublicationDefaults'

export function ErliPublicationDefaultsEditor({ accountId, saved, onClose }: {
  accountId: string
  saved: ErliDispatchTime | null
  onClose: () => void
}) {
  const [period, setPeriod] = useState(saved ? String(saved.period) : '')
  const [unit, setUnit] = useState<string>(saved?.unit ?? 'day')
  const [error, setError] = useState<string>()
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (dispatchTime: ErliDispatchTime | null) =>
      marketplaceAccountsApiClient.updatePublicationDefaults(accountId, { channel: MARKETPLACE_INTEGRATION_CHANNELS.ERLI, defaults: { dispatchTime } }),
    retry: false,
    onSuccess: async (settings) => {
      const queryKey = ['marketplace-publication-defaults', accountId]
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, settings)
      await queryClient.invalidateQueries({ queryKey: ['marketplaceIntegrations'], exact: true })
      toast.add({ type: 'success', title: 'Zapisano ustawienia publikacji.' })
      onClose()
    },
  })
  const value = period.trim()
  const changed = value === '' ? saved !== null : value !== String(saved?.period ?? '') || unit !== saved?.unit

  function save() {
    if (!changed || mutation.isPending) return
    if (value === '') {
      mutation.mutate(null)
      return
    }
    const parsed = erliDispatchTimeSchema.safeParse({ period: /^\d+$/.test(value) ? Number(value) : NaN, unit })
    if (parsed.success) mutation.mutate(parsed.data)
    else setError('Podaj pełną, nieujemną liczbę.')
  }

  return (
    <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); save() }}>
      <fieldset disabled={mutation.isPending} className="space-y-3">
        <legend className="mb-3 text-sm font-medium">Czas przygotowania wysyłki</legend>
        <div className="grid max-w-md gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="erli-dispatch-period" className="block text-sm text-muted-foreground">Liczba</label>
            <Input id="erli-dispatch-period" inputMode="numeric" value={period} placeholder="Nie ustawiono" aria-invalid={Boolean(error)}
              aria-describedby={error ? 'erli-dispatch-error' : 'erli-dispatch-hint'}
              onChange={(event) => { setPeriod(event.currentTarget.value); setError(undefined) }} />
          </div>
          <div className="space-y-2">
            <label htmlFor="erli-dispatch-unit" className="block text-sm text-muted-foreground">Jednostka</label>
            <NativeSelect id="erli-dispatch-unit" className="w-full" value={unit} onChange={(event) => setUnit(event.currentTarget.value)}>
              {Object.entries(erliDispatchTimeUnitLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </div>
        </div>
        {error ? <p id="erli-dispatch-error" role="alert" className="text-sm text-destructive">{error}</p>
          : <p id="erli-dispatch-hint" className="text-sm text-muted-foreground">Puste pole usuwa wartość domyślną.</p>}
      </fieldset>
      <FormActions layout="inline" submitLabel="Zapisz ustawienia" isPending={mutation.isPending}
        submitDisabled={!changed} error={mutation.error?.message} onCancel={onClose} />
    </form>
  )
}
