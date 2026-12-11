import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Pencil } from 'lucide-react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { cn } from '@/lib/utils'
import { formatErliDispatchTime } from '../../utils/erliPublicationDefaults'
import { ErliPublicationDefaultsEditor } from './ErliPublicationDefaultsEditor'

export function ErliPublicationDefaults({ accountId, canUpdate }: { accountId: string; canUpdate: boolean }) {
  const [editing, setEditing] = useState(false)
  const query = useQuery({
    queryKey: ['marketplace-publication-defaults', accountId],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.getPublicationDefaults(accountId, signal),
    retry: false,
  })
  const settings = query.data?.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI ? query.data.defaults : undefined
  const dispatchTime = settings?.dispatchTime ?? null
  const missing = settings !== undefined && dispatchTime === null

  return (
    <Card className={cn('relative min-w-0', missing && 'border-amber-500/45 ring-amber-500/25')}>
      {missing && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-amber-400/40 motion-safe:animate-pulse" />}
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>Domyślne ustawienia publikacji</CardTitle>
        {canUpdate && settings && !editing && (
          <Button type="button" variant="outline" onClick={() => setEditing(true)}><Pencil aria-hidden="true" /> Edytuj</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {missing && (
          <div className="flex gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>Uzupełnij czas przygotowania wysyłki, aby móc wystawić nową ofertę na tym koncie ERLI.</p>
          </div>
        )}
        {query.isPending ? <ListSkeleton message="Wczytywanie ustawień publikacji…" /> : query.error && !settings ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
          </div>
        ) : !settings ? (
          <p role="alert" className="text-sm text-destructive">Ustawienia nie pasują do konta ERLI.</p>
        ) : editing && canUpdate ? (
          <ErliPublicationDefaultsEditor accountId={accountId} saved={dispatchTime} onClose={() => setEditing(false)} />
        ) : (
          <dl className="rounded-lg border p-3">
            <dt className="text-xs text-muted-foreground">Czas przygotowania wysyłki</dt>
            <dd className="mt-1 text-sm font-medium">{dispatchTime ? formatErliDispatchTime(dispatchTime) : 'Nie ustawiono'}</dd>
          </dl>
        )}
      </CardContent>
    </Card>
  )
}
