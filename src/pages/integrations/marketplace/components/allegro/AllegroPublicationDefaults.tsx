import { useId, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Pencil } from 'lucide-react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { FormActions } from '@/components/common/FormActions'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import type { MarketplacePublicationDefaults } from '@/types/marketplaceIntegrations/accounts/publicationDefaults.schema'
import { useAllegroPublicationDefaults } from '../../hooks/useAllegroPublicationDefaults'

type Draft = ReturnType<typeof useAllegroPublicationDefaults>['saved']
type DefaultsUpdate = Pick<Extract<MarketplacePublicationDefaults, { channel: typeof MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO }>['defaults'], keyof Draft>

export function AllegroPublicationDefaults({ accountId, canUpdate }: { accountId: string; canUpdate: boolean }) {
  const fieldPrefix = useId()
  const [draft, setDraft] = useState<Draft | null>(null)
  const queryClient = useQueryClient()
  const { queryKey, settings, defaults, options, saved, fieldValues, missing } = useAllegroPublicationDefaults(accountId)
  const editing = canUpdate && draft !== null
  const safetyInformationId = `${fieldPrefix}-safety-information`
  const changes: DefaultsUpdate = {}
  if (editing) {
    for (const { key } of fieldValues) {
      if (draft[key] !== saved[key]) changes[key] = draft[key] || null
    }
    const safetyInformation = draft.safetyInformation.trim()
    if (safetyInformation !== saved.safetyInformation) changes.safetyInformation = safetyInformation || null
  }
  const changed = Object.keys(changes).length > 0
  const mutation = useMutation({
    mutationFn: (defaults: DefaultsUpdate) => marketplaceAccountsApiClient.updatePublicationDefaults(accountId, { channel: MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO, defaults }),
    retry: false,
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, result)
      setDraft(null)
      toast.add({ type: 'success', title: 'Zapisano ustawienia publikacji.' })
    },
  })

  return (
    <Card className={cn('relative min-w-0', missing && 'border-amber-500/45 ring-amber-500/25')}>
      {missing && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-amber-400/40 motion-safe:animate-pulse" />}
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>Domyślne ustawienia publikacji</CardTitle>
        {canUpdate && defaults && !editing && (
          <Button type="button" variant="outline" onClick={() => { mutation.reset(); setDraft(saved) }}>
            <Pencil aria-hidden="true" /> Edytuj
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {missing && (
          <div className="flex gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>Uzupełnij brakujące warunki zwrotów lub reklamacji przed publikacją oferty.</p>
          </div>
        )}
        {settings.isPending ? <ListSkeleton message="Wczytywanie ustawień publikacji…" /> : settings.error && !defaults ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{settings.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void settings.refetch() }}>Ponów odczyt</Button>
          </div>
        ) : !defaults ? (
          <p role="alert" className="text-sm text-destructive">Ustawienia nie pasują do konta Allegro.</p>
        ) : editing ? (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault()
            if (changed && !mutation.isPending) mutation.mutate(changes)
          }}>
            {fieldValues.map(({ key, label, automatic, choices }) => {
              const id = `${fieldPrefix}-${key}`
              const isProducer = key === 'responsibleProducerId'
              return (
                <div key={key} className="space-y-2">
                  <label htmlFor={id} className="block text-sm font-medium">{label}</label>
                  <NativeSelect id={id} className="w-full" value={draft[key]} disabled={mutation.isPending}
                    aria-describedby={isProducer ? `${id}-hint` : undefined}
                    onChange={(event) => setDraft({ ...draft, [key]: event.currentTarget.value })}>
                    <option value="">{isProducer ? 'Bez domyślnego producenta'
                      : automatic ? `${automatic.name} (automatycznie)` : 'Automatyczny wybór Allegro'}</option>
                    {draft[key] && !choices?.some(({ id }) => id === draft[key]) && (
                      <option value={draft[key]} disabled>ID {draft[key]}</option>
                    )}
                    {choices?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </NativeSelect>
                  {isProducer && <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                    Wybrane dane trafią do każdego nowego szkicu na tym koncie.
                  </p>}
                  {choices?.length === 0 && <p className="text-sm text-muted-foreground">
                    {isProducer ? 'Dodaj dane producenta w ustawieniach sprzedaży Allegro.' : 'Dodaj warunki w panelu Allegro.'}
                  </p>}
                </div>
              )
            })}
            <div className="space-y-2">
              <label htmlFor={safetyInformationId} className="block text-sm font-medium">Informacje o bezpieczeństwie produktu (GPSR)</label>
              <textarea id={safetyInformationId} rows={4} maxLength={5000} value={draft.safetyInformation}
                aria-describedby={`${safetyInformationId}-hint`} disabled={mutation.isPending}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                onChange={(event) => setDraft({ ...draft, safetyInformation: event.currentTarget.value })} />
              <p id={`${safetyInformationId}-hint`} className="text-sm text-muted-foreground">
                Podaj informacje o bezpieczeństwie produktu wymagane przez rozporządzenie GPSR. Tekst trafi do nowych szkiców na tym koncie.
              </p>
            </div>
            <FormActions layout="inline" submitLabel="Zapisz ustawienia" isPending={mutation.isPending}
              submitDisabled={!changed} error={mutation.error?.message} onCancel={() => setDraft(null)} />
          </form>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            {fieldValues.map(({ key, label, effective }) => (
              <div key={key} className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-sm font-medium wrap-anywhere">
                  {effective ? `${effective.name}${saved[key] ? '' : ' (automatycznie)'}`
                    : saved[key] ? `ID ${saved[key]}` : key === 'responsibleProducerId' || options.isSuccess ? 'Brak ustawienia' : 'Automatyczny wybór Allegro'}
                </dd>
                {saved[key] && options.isSuccess && !effective && (
                  <dd className="mt-1 text-sm text-muted-foreground">
                    {key === 'responsibleProducerId' ? 'Zapisane dane producenta są niedostępne.' : 'Zapisane warunki są niedostępne.'}
                  </dd>
                )}
              </div>
            ))}
            <div className="rounded-lg border p-3 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Informacje o bezpieczeństwie produktu (GPSR)</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm wrap-anywhere">{saved.safetyInformation || 'Brak ustawienia'}</dd>
            </div>
          </dl>
        )}
        {defaults && options.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie list z Allegro…</p>}
        {options.error && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{options.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void options.refetch() }}>Ponów pobieranie list</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
