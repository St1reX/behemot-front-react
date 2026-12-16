import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Pencil } from 'lucide-react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { FormActions } from '@/components/common/FormActions'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { emagHandlingTimeDaysSchema, type MarketplacePublicationDefaults } from '@/types/marketplaceIntegrations/accounts/publicationDefaults.schema'

const vatPercent = new Intl.NumberFormat('pl-PL', { style: 'percent', maximumFractionDigits: 4 })

export function VatPublicationDefaults({ accountId, canUpdate, channel }: {
  accountId: string
  canUpdate: boolean
  channel: typeof MARKETPLACE_INTEGRATION_CHANNELS.EMAG | typeof MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP
}) {
  const fieldId = useId()
  const [draft, setDraft] = useState<{ vatId: string; handlingTimeDays: string } | null>(null)
  const editing = canUpdate && draft !== null
  const isEmag = channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG
  const fieldLabel = isEmag ? 'Stawka VAT' : 'Grupa reguł VAT'
  const queryClient = useQueryClient()
  const queryKey = ['marketplace-publication-defaults', accountId]
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationDefaults(accountId, signal),
    retry: false,
  })
  const settings = query.data?.channel === channel ? query.data : undefined
  const savedVatId = (settings?.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? settings.defaults.vatId : settings?.defaults.taxRulesGroupId) ?? ''
  const savedHandlingTimeDays = settings?.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? settings.defaults.handlingTimeDays ?? null : null
  const missingFields = [!savedVatId && fieldLabel, isEmag && savedHandlingTimeDays === null && 'Czas przygotowania wysyłki'].filter(Boolean)
  const missing = settings !== undefined && missingFields.length > 0
  const vatOptions = useQuery({
    queryKey: ['marketplace-publication-options', accountId],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationOptions(accountId, signal),
    select: (result) => {
      if (result.channel !== channel) return []
      if (result.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) return result.options
      return result.options.map(({ id, rate }) => ({ id, name: `${vatPercent.format(Number(rate))} (ID ${id})` }))
    },
    enabled: editing || savedVatId !== '',
    retry: false,
  })
  const savedOption = vatOptions.data?.find(({ id }) => id === savedVatId)
  const selectedOption = vatOptions.data?.find(({ id }) => id === draft?.vatId)
  const vatChanged = draft !== null && draft.vatId !== savedVatId
  const handlingTimeInput = draft?.handlingTimeDays ?? ''
  const handlingTime = emagHandlingTimeDaysSchema.safeParse(handlingTimeInput === '' ? null : Number(handlingTimeInput))
  const handlingTimeChanged = isEmag && handlingTime.success && handlingTime.data !== savedHandlingTimeDays
  const canSave = editing && handlingTime.success && (vatChanged || handlingTimeChanged)
    && (!vatChanged || draft.vatId === '' || Boolean(selectedOption))
  const mutation = useMutation({
    mutationFn: (input: MarketplacePublicationDefaults) => marketplaceAccountsApiClient.updatePublicationDefaults(accountId, input),
    retry: false,
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, saved)
      await queryClient.invalidateQueries({ queryKey: ['marketplaceIntegrations'], exact: true })
      setDraft(null)
      toast.add({ type: 'success', title: 'Zapisano ustawienia publikacji.' })
    },
  })

  return (
    <Card className={cn('relative min-w-0', missing && 'border-amber-500/45 ring-amber-500/25')}>
      {missing && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-amber-400/40 motion-safe:animate-pulse" />}
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>Domyślne ustawienia publikacji</CardTitle>
        {canUpdate && settings && !editing && (
          <Button type="button" variant="outline" onClick={() => {
            mutation.reset()
            setDraft({ vatId: savedVatId, handlingTimeDays: String(savedHandlingTimeDays ?? '') })
          }}>
            <Pencil aria-hidden="true" /> Edytuj
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {missing && (
          <div className="flex gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>Uzupełnij domyślne ustawienia dla tego konta ({missingFields.join(', ').toLocaleLowerCase('pl-PL')}).</p>
          </div>
        )}
        {query.isPending ? <ListSkeleton message="Wczytywanie ustawień publikacji…" /> : query.error && !settings ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
          </div>
        ) : !settings ? (
          <p role="alert" className="text-sm text-destructive">Ustawienia nie pasują do tego konta.</p>
        ) : editing && draft ? (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault()
            if (!canSave || mutation.isPending || !handlingTime.success) return
            const vatId = draft.vatId || null
            mutation.mutate(channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? {
              channel,
              defaults: {
                ...(vatChanged ? { vatId } : {}),
                ...(handlingTimeChanged ? { handlingTimeDays: handlingTime.data } : {}),
              },
            } : { channel, defaults: { taxRulesGroupId: vatId } })
          }}>
            <div className="space-y-2">
              <label htmlFor={fieldId} className="block text-sm font-medium">{fieldLabel}</label>
              <NativeSelect id={fieldId} className="w-full" value={draft.vatId} disabled={mutation.isPending}
                onChange={(event) => setDraft({ ...draft, vatId: event.currentTarget.value })}>
                <option value="">Nie ustawiono</option>
                {draft.vatId && !selectedOption && <option value={draft.vatId} disabled>ID {draft.vatId}</option>}
                {vatOptions.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </NativeSelect>
              {vatOptions.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie listy VAT…</p>}
              {vatOptions.data?.length === 0 && <p className="text-sm text-muted-foreground">{channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? 'eMAG nie udostępnia stawek VAT dla tego konta.' : 'Sklep nie udostępnia aktywnych grup VAT.'}</p>}
            </div>
            {isEmag && (
              <div className="space-y-2">
                <label htmlFor={`${fieldId}-handling-time`} className="block text-sm font-medium">Czas przygotowania wysyłki (dni)</label>
                <Input id={`${fieldId}-handling-time`} type="number" min={0} max={255} step={1} placeholder="Nie ustawiono"
                  value={draft.handlingTimeDays} disabled={mutation.isPending} aria-invalid={!handlingTime.success}
                  aria-describedby={`${fieldId}-handling-hint`}
                  onChange={(event) => setDraft({ ...draft, handlingTimeDays: event.currentTarget.value })} />
                <p id={`${fieldId}-handling-hint`} className="text-sm text-muted-foreground">
                  {handlingTime.success ? '0 oznacza wysyłkę tego samego dnia.' : handlingTime.error.issues[0]?.message}
                </p>
              </div>
            )}
            <FormActions layout="inline" submitLabel="Zapisz ustawienia" isPending={mutation.isPending}
              submitDisabled={!canSave} error={mutation.error?.message} onCancel={() => setDraft(null)} />
          </form>
        ) : (
          <dl className="rounded-lg border p-3">
            <dt className="text-xs text-muted-foreground">{fieldLabel}</dt>
            <dd className="mt-1 text-sm font-medium">{savedOption?.name ?? (savedVatId ? `ID ${savedVatId}` : 'Nie ustawiono')}</dd>
            {savedVatId && vatOptions.isSuccess && !savedOption && (
              <dd className="mt-1 text-sm text-muted-foreground">Zapisane ustawienie VAT jest niedostępne dla tego konta.</dd>
            )}
            {isEmag && (
              <>
                <dt className="mt-3 text-xs text-muted-foreground">Czas przygotowania wysyłki</dt>
                <dd className="mt-1 text-sm font-medium">{savedHandlingTimeDays === null ? 'Nie ustawiono' : `${savedHandlingTimeDays} dni`}</dd>
              </>
            )}
          </dl>
        )}
        {(editing || savedVatId !== '') && vatOptions.error && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">Nie udało się pobrać listy VAT. {vatOptions.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void vatOptions.refetch() }}>Ponów pobieranie listy VAT</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
