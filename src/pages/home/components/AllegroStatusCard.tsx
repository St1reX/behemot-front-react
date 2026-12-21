import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, CircleAlert, CircleHelp, RefreshCw } from 'lucide-react'
import { Link } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_STATUSES } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { cn } from '@/lib/utils'
import { MarketplaceLogo } from '@/pages/integrations/marketplace/components/MarketplaceLogo'

export function AllegroStatusCard() {
  const { requirePrivilege } = useAccess()
  const canRead = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`)
  const canCheck = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: canRead,
    refetchInterval: 30_000,
    retry: false,
  })
  const accounts = query.data?.filter((account) => account.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && account.isEnabled) ?? []
  const check = useMutation({
    mutationFn: async () => {
      const results = await Promise.allSettled(accounts.map(({ id }) => marketplaceAccountsApiClient.checkConnection(id)))
      if (results.some(({ status }) => status === 'rejected')) throw new Error('Nie udało się sprawdzić wszystkich kont. Spróbuj ponownie.')
    },
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['marketplaceIntegrations'] }),
  })

  const connected = accounts.filter(({ status }) => status === MARKETPLACE_INTEGRATION_STATUSES.CONNECTED).length
  const failed = accounts.filter(({ status }) => status === MARKETPLACE_INTEGRATION_STATUSES.ERROR)
  const lastCheck = Math.max(0, ...accounts.map(({ lastConnectionCheckAt }) => lastConnectionCheckAt ? Date.parse(lastConnectionCheckAt) : 0))
  const unknown = query.isError || query.isPaused || check.isError || check.isPaused
  const available = !unknown && accounts.length > 0 && connected === accounts.length
  const hasError = !unknown && failed.length > 0
  const Icon = available ? CheckCircle2 : hasError ? CircleAlert : CircleHelp
  const label = unknown ? 'Brak odczytu' : !accounts.length ? 'Brak włączonych kont'
    : available ? 'Połączono' : hasError ? 'Błąd połączenia' : 'Oczekuje na połączenie'
  const testAccounts = canCheck && accounts.length > 0 && !query.isError
  const action = testAccounts ? 'Sprawdź połączenie włączonych kont Allegro' : 'Odśwież status Allegro'

  return (
    <Card className="gap-5 shadow-sm [--card-spacing:--spacing(5)]">
      <CardHeader className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/8">
            <MarketplaceLogo channel={MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO} className="size-6 object-contain" />
          </span>
          <div>
            <h3 className="text-sm font-semibold">Allegro</h3>
            <p className="mt-1 text-xs text-muted-foreground">Połączenie z API</p>
          </div>
        </div>
        {canRead && <Button type="button" variant="ghost" size="icon-sm" title={action} aria-label={action}
          disabled={query.isFetching || query.isPaused || check.isPending}
          onClick={() => testAccounts ? check.mutate() : void query.refetch()}>
          <RefreshCw aria-hidden="true" className={cn('size-4', (query.isFetching || check.isPending) && 'animate-spin motion-reduce:animate-none')} />
        </Button>}
      </CardHeader>
      <CardContent>
        <div role="status" className="min-h-25">
          {!canRead ? <p className="text-muted-foreground">Brak uprawnień do odczytu integracji.</p>
            : (query.isPending || check.isPending) && !unknown ? (
              <div className="space-y-3">
                <Skeleton className="h-7 w-28 rounded-full" />
                <p className="text-muted-foreground">{check.isPending ? 'Sprawdzanie połączenia z Allegro…' : 'Pobieranie kont…'}</p>
              </div>
            ) : (
              <>
                <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                  available ? 'border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : hasError ? 'border-destructive/20 bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground')}>
                  <Icon aria-hidden="true" className="size-3.5" />{label}
                </span>
                <p className="mt-3 text-muted-foreground wrap-anywhere">
                  {unknown ? query.error?.message ?? check.error?.message ?? 'Oczekiwanie na połączenie z internetem.'
                    : !accounts.length ? 'Dodaj lub włącz konto w integracjach.'
                      : `Połączone konta: ${connected} z ${accounts.length}.`}
                  {hasError && ` Sprawdź: ${failed.map(({ name }) => name).join(', ')}.`}
                </p>
              </>
            )}
        </div>
        {canRead && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
          <Link to="/integrations/marketplace" className="hover:underline">Integracje</Link>
          <span>{lastCheck ? `Ostatni test: ${new Date(lastCheck).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}` : 'Brak daty testu'}</span>
        </div>}
      </CardContent>
    </Card>
  )
}
