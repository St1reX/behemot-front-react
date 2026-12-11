import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Pencil } from 'lucide-react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { prestashopAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/prestashop/PrestashopAccountsApiClient'
import { FormActions } from '@/components/common/FormActions'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export function PrestashopPublicationDefaults({ accountId, canUpdate }: { accountId: string; canUpdate: boolean }) {
  const [draftGroupId, setDraftGroupId] = useState<string | null>(null)
  const editing = canUpdate && draftGroupId !== null
  const queryClient = useQueryClient()
  const queryKey = ['marketplace-publication-defaults', accountId]
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationDefaults(accountId, signal),
    retry: false,
  })
  const settings = query.data?.channel === 'PRESTASHOP' ? query.data.defaults : undefined
  const savedGroupId = settings?.taxRulesGroupId ?? ''
  const missing = settings !== undefined && savedGroupId === ''
  const groups = useQuery({
    queryKey: ['prestashop-tax-rule-groups', accountId],
    queryFn: ({ signal }) => prestashopAccountsApiClient.getTaxRuleGroups(accountId, signal),
    enabled: editing || savedGroupId !== '',
    retry: false,
  })
  const savedGroup = groups.data?.find(({ id }) => id === savedGroupId)
  const selectedGroup = groups.data?.find(({ id }) => id === draftGroupId)
  const canSave = editing && draftGroupId !== savedGroupId && (draftGroupId === '' || Boolean(selectedGroup))
  const mutation = useMutation({
    mutationFn: (taxRulesGroupId: string | null) =>
      marketplaceAccountsApiClient.updatePublicationDefaults(accountId, { channel: 'PRESTASHOP', defaults: { taxRulesGroupId } }),
    retry: false,
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, saved)
      await queryClient.invalidateQueries({ queryKey: ['marketplaceIntegrations'], exact: true })
      setDraftGroupId(null)
      toast.add({ type: 'success', title: 'Zapisano ustawienia publikacji.' })
    },
  })

  return (
    <Card className={cn('relative min-w-0', missing && 'border-amber-500/45 ring-amber-500/25')}>
      {missing && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-amber-400/40 motion-safe:animate-pulse" />}
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>Domyślne ustawienia publikacji</CardTitle>
        {canUpdate && settings && !editing && (
          <Button type="button" variant="outline" onClick={() => { mutation.reset(); setDraftGroupId(savedGroupId) }}>
            <Pencil aria-hidden="true" /> Edytuj
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {missing && (
          <div className="flex gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>Brakuje domyślnej grupy reguł VAT dla tego konta PrestaShop.</p>
          </div>
        )}
        {query.isPending ? <ListSkeleton message="Wczytywanie ustawień publikacji…" /> : query.error && !settings ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
          </div>
        ) : !settings ? (
          <p role="alert" className="text-sm text-destructive">Ustawienia nie pasują do konta PrestaShop.</p>
        ) : editing ? (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault()
            if (canSave && !mutation.isPending) mutation.mutate(draftGroupId || null)
          }}>
            <div className="space-y-2">
              <label htmlFor="prestashop-tax-group" className="block text-sm font-medium">Grupa reguł VAT</label>
              <NativeSelect id="prestashop-tax-group" className="w-full" value={draftGroupId} disabled={mutation.isPending}
                onChange={(event) => setDraftGroupId(event.currentTarget.value)}>
                <option value="">Nie ustawiono</option>
                {draftGroupId && !selectedGroup && <option value={draftGroupId} disabled>ID {draftGroupId}</option>}
                {groups.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </NativeSelect>
              {groups.isPending && <p role="status" className="text-sm text-muted-foreground">Wczytywanie grup VAT…</p>}
              {groups.data?.length === 0 && <p className="text-sm text-muted-foreground">Sklep nie udostępnia aktywnych grup VAT.</p>}
            </div>
            <FormActions layout="inline" submitLabel="Zapisz ustawienia" isPending={mutation.isPending}
              submitDisabled={!canSave} error={mutation.error?.message} onCancel={() => setDraftGroupId(null)} />
          </form>
        ) : (
          <dl className="rounded-lg border p-3">
            <dt className="text-xs text-muted-foreground">Grupa reguł VAT</dt>
            <dd className="mt-1 text-sm font-medium">{savedGroup?.name ?? (savedGroupId ? `ID ${savedGroupId}` : 'Nie ustawiono')}</dd>
            {savedGroupId && groups.isSuccess && !savedGroup && (
              <dd className="mt-1 text-sm text-muted-foreground">Zapisana grupa nie jest dostępna w sklepie.</dd>
            )}
          </dl>
        )}
        {(editing || savedGroupId) && groups.error && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">Nie udało się pobrać grup VAT. {groups.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void groups.refetch() }}>Ponów pobieranie grup VAT</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
