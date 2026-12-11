import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { FormActions } from '@/components/common/FormActions'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { INTEGRATION_ENVIRONMENTS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { marketplacePublicationDefaultsSchema, type MarketplacePublicationDefaults } from '@/types/marketplaceIntegrations/accounts/publicationDefaults.schema'
import { MarketplaceLogo } from '../marketplace/components/MarketplaceLogo'

const fieldsByChannel = {
  ALLEGRO: [
    { name: 'shippingRateId', label: 'ID cennika dostawy', type: 'text' },
    { name: 'returnPolicyId', label: 'ID warunków zwrotów', type: 'text' },
  ],
  EMAG: [
    { name: 'vatId', label: 'ID stawki VAT', type: 'text', inputMode: 'numeric' },
    { name: 'handlingTimeDays', label: 'Czas przygotowania wysyłki (dni)', type: 'number' },
  ],
  ERLI: [
    { name: 'dispatchTimeDays', label: 'Czas przygotowania wysyłki (dni robocze)', type: 'number' },
  ],
  PRESTASHOP: [
    { name: 'languageId', label: 'ID języka', type: 'text', inputMode: 'numeric' },
    { name: 'categoryId', label: 'ID kategorii domyślnej', type: 'text', inputMode: 'numeric' },
  ],
} satisfies {
  [Channel in MarketplacePublicationDefaults['channel']]: {
    name: keyof Extract<MarketplacePublicationDefaults, { channel: Channel }>['defaults']
    label: string
    type: 'text' | 'number'
    inputMode?: 'numeric'
  }[]
}

function PublicationDefaultsForm({ account, canUpdate }: { account: MarketplaceIntegration; canUpdate: boolean }) {
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const queryClient = useQueryClient()
  const queryKey = ['marketplace-publication-defaults', account.id]
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationDefaults(account.id, signal),
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: (settings: MarketplacePublicationDefaults) => marketplaceAccountsApiClient.updatePublicationDefaults(account.id, settings),
    retry: false,
    onSuccess: async (settings) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, settings)
      setDraft({})
      setErrors({})
      toast.add({ type: 'success', title: 'Zapisano ustawienia publikacji.' })
    },
  })

  if (query.isPending) return <ListSkeleton message="Wczytywanie ustawień publikacji…" />
  if (query.error && !query.data) return <div className="space-y-3">
    <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
    <Button type="button" variant="outline" onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
  </div>
  if (!query.data || query.data.channel !== account.channel) {
    return <p role="alert" className="text-sm text-destructive">Ustawienia nie pasują do kanału wybranego konta.</p>
  }

  const { channel, defaults } = query.data
  const savedValues: Record<string, string | number | null | undefined> = defaults
  const fields = fieldsByChannel[channel]
  const changedFields = fields.filter(({ name }) => name in draft && draft[name].trim() !== String(savedValues[name] ?? ''))

  function save() {
    if (!canUpdate || mutation.isPending || changedFields.length === 0) return

    const changes = Object.fromEntries(changedFields.map(({ name, type }) => {
      const value = draft[name].trim()
      return [name, value === '' ? null : type === 'number' ? Number(value) : value]
    }))
    const result = marketplacePublicationDefaultsSchema.safeParse({ channel, defaults: changes })
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map(({ path, message }) => [String(path.at(-1)), message])))
      return
    }
    setErrors({})
    mutation.mutate(result.data)
  }

  return (
    <form className="space-y-5" noValidate onSubmit={(event) => { event.preventDefault(); save() }}>
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={mutation.isPending}>
        <legend className="sr-only">Pola ustawień publikacji</legend>
        {fields.map((field) => {
          const fieldId = `publication-default-${field.name}`
          return (
            <div key={field.name} className="min-w-0 space-y-2">
              <label htmlFor={fieldId} className="block text-sm font-medium">{field.label}</label>
              <Input id={fieldId} type={field.type} inputMode={'inputMode' in field ? field.inputMode : undefined}
                min={field.type === 'number' ? 0 : undefined} step={field.type === 'number' ? 1 : undefined}
                placeholder="Nie ustawiono" readOnly={!canUpdate} autoComplete="off"
                value={draft[field.name] ?? String(savedValues[field.name] ?? '')}
                aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `${fieldId}-error` : undefined}
                onChange={(event) => {
                  const value = event.currentTarget.value
                  setDraft((current) => ({ ...current, [field.name]: value }))
                  setErrors((current) => ({ ...current, [field.name]: '' }))
                  if (mutation.isError) mutation.reset()
                }} />
              {errors[field.name] && <p id={`${fieldId}-error`} className="text-xs text-destructive">{errors[field.name]}</p>}
            </div>
          )
        })}
      </fieldset>
      {canUpdate && <FormActions layout="inline" submitLabel="Zapisz ustawienia" isPending={mutation.isPending}
        submitDisabled={changedFields.length === 0} error={mutation.error?.message} />}
    </form>
  )
}

export function PublicationDefaultsPage() {
  const [selectedId, setSelectedId] = useState('')
  const { requirePrivilege } = useAccess()
  const canUpdate = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const accounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    retry: false,
  })
  const account = accounts.data?.find(({ id }) => id === selectedId) ?? accounts.data?.[0]

  return (
    <div className="space-y-6">
      <PageHeader title="Ustawienia publikacji" description="Domyślne wartości dla ofert konfigurowane osobno na każdym koncie integracji." />
      {accounts.isPending ? <ListSkeleton message="Wczytywanie kont integracji…" /> : accounts.error && !accounts.data ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-destructive">{accounts.error.message}</p>
          <Button type="button" variant="outline" onClick={() => { void accounts.refetch() }}>Ponów odczyt</Button>
        </div>
      ) : account ? (
        <>
          <div className="max-w-md space-y-2">
            <label htmlFor="publication-default-account" className="block text-sm font-medium">Konto integracji</label>
            <NativeSelect id="publication-default-account" className="w-full" value={account.id} onChange={(event) => setSelectedId(event.target.value)}>
              {accounts.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[item.channel]} · {item.name}{item.market ? ` · ${item.market}` : ''}{item.environment === INTEGRATION_ENVIRONMENTS.SANDBOX ? ' · testowe' : ''}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Card className="max-w-3xl">
            <CardHeader className="border-b pb-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex h-9 w-16 shrink-0 items-center justify-center rounded-md bg-white px-1.5">
                  <MarketplaceLogo channel={account.channel} className="h-6 w-full object-contain" />
                </span>
                <div className="min-w-0 space-y-1">
                  <CardTitle className="wrap-anywhere">{account.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {canUpdate ? 'Puste pole oznacza brak wartości domyślnej.' : 'Masz dostęp do podglądu ustawień.'}
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <PublicationDefaultsForm key={account.id} account={account} canUpdate={canUpdate} />
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Dodaj konto integracji, aby ustawić wartości domyślne publikacji.</p>
            <Button nativeButton={false} variant="outline" render={<Link to="/integrations/marketplace" />}>Przejdź do Marketplace</Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
