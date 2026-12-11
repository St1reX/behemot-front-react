import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS, INTEGRATION_ENVIRONMENTS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_STATUS_LABELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { MarketplaceLogo } from './components/MarketplaceLogo'
import { MarketplaceOffersSync } from './components/MarketplaceOffersSync'
import { AllegroConfigurationDialog } from './components/allegro/AllegroConfigurationDialog'
import { AllegroPublicationDefaults } from './components/allegro/AllegroPublicationDefaults'
import { EmagMarketLabel } from './components/emag/EmagMarketLabel'
import { ErliPublicationDefaults } from './components/erli/ErliPublicationDefaults'
import { VatPublicationDefaults } from './components/VatPublicationDefaults'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1 rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium wrap-anywhere">{children ?? '—'}</dd>
    </div>
  )
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString('pl-PL') : 'Brak danych'
}

function MarketplaceAccountDetails({ account }: { account: MarketplaceIntegrationListItem }) {
  const [synchronizing, setSynchronizing] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canUpdate = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const canReconnect = canUpdate && account.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.CREATE}`)
  const connection = useMutation({
    mutationFn: () => marketplaceAccountsApiClient.checkConnection(account.id),
    retry: false,
    onSuccess: ({ integration, error }) => {
      queryClient.setQueryData<MarketplaceIntegrationListItem[]>(['marketplaceIntegrations'], (previous) =>
        previous?.map((item) => item.id === integration.id ? { ...item, ...integration } : item),
      )
      toast.add({ type: error ? 'error' : 'success', title: error ? 'Nie udało się połączyć z integracją.' : 'Połączenie działa. Dane konta zostały odświeżone.' })
    },
  })
  const busy = connection.isPending || synchronizing
  const checkError = connection.error?.message ?? connection.data?.error

  return (
    <>
      <PageHeader title={account.name} description={MARKETPLACE_INTEGRATION_CHANNEL_LABELS[account.channel]}
        actions={<MarketplaceLogo channel={account.channel} className="h-9 w-24 object-contain" />} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-5 xl:col-start-2 xl:row-start-1">
          {account.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI && <ErliPublicationDefaults accountId={account.id} canUpdate={canUpdate} />}
          {account.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && <AllegroPublicationDefaults accountId={account.id} canUpdate={canUpdate} />}
          {(account.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG || account.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) && (
            <VatPublicationDefaults accountId={account.id} canUpdate={canUpdate} channel={account.channel} />
          )}
          <MarketplaceOffersSync integration={account} disabled={connection.isPending} onPendingChange={setSynchronizing} />
        </div>
        <Card className="min-w-0 xl:col-start-1 xl:row-start-1">
          <CardHeader><CardTitle>Dane konta i połączenie</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              <Detail label="Kanał">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[account.channel]}</Detail>
              {account.baseUrl && <Detail label="Adres API">{account.baseUrl}</Detail>}
              <Detail label="Środowisko">{account.environment === INTEGRATION_ENVIRONMENTS.SANDBOX ? 'Testowe (Sandbox)' : 'Produkcyjne'}</Detail>
              <Detail label="Identyfikator konta">{account.externalAccountId}</Detail>
              <Detail label="Nazwa użytkownika">{account.externalUsername}</Detail>
              <Detail label="Rynek">{account.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? <EmagMarketLabel market={account.market} /> : account.market}</Detail>
              <Detail label="Integracja">{account.isEnabled ? 'Włączona' : 'Wyłączona'}</Detail>
              <Detail label="Status połączenia">{MARKETPLACE_INTEGRATION_STATUS_LABELS[account.status]}</Detail>
              <Detail label="Ważność tokenu dostępu">{formatDate(account.accessTokenExpiresAt)}</Detail>
              <Detail label="Ostatnie sprawdzenie połączenia">{formatDate(account.lastConnectionCheckAt)}</Detail>
              <Detail label="Ostatnia udana synchronizacja">{formatDate(account.lastSuccessfulSyncAt)}</Detail>
              <Detail label="Ostatni błąd">{formatDate(account.lastErrorAt)}</Detail>
              <Detail label="Data dodania">{formatDate(account.createdAt)}</Detail>
              <Detail label="Ostatnia aktualizacja">{formatDate(account.updatedAt)}</Detail>
            </dl>
            {account.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG && <p className="text-xs text-muted-foreground">eMAG potwierdza dostęp do API przez odczyt liczby ofert. Nazwa konfiguracji pochodzi z e-maila konta.</p>}
            {account.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && <p className="text-xs text-muted-foreground">Token jest odświeżany automatycznie. Jeśli Allegro odrzuci token odświeżania, połącz konto ponownie.</p>}
            {checkError && <p role="alert" className="text-sm text-destructive">{checkError}</p>}
            {canUpdate && <div className="flex flex-wrap gap-2">
              <Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={busy} onClick={() => connection.mutate()}>
                <RefreshCw aria-hidden="true" className={connection.isPending ? 'motion-safe:animate-spin' : undefined} />
                {connection.isPending ? 'Sprawdzanie połączenia…' : 'Sprawdź połączenie i odśwież dane'}
              </Button>
              {canReconnect && <Button type="button" variant="outline" disabled={busy} onClick={() => setReconnecting(true)}>Połącz ponownie</Button>}
            </div>}
          </CardContent>
        </Card>
      </div>
      {canReconnect && reconnecting && <AllegroConfigurationDialog integration={account} onClose={() => setReconnecting(false)} />}
    </>
  )
}

export function MarketplaceAccountDetailsPage() {
  const { id } = useParams()
  const validId = z.uuid().safeParse(id).success
  const query = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: validId,
    retry: false,
  })
  const account = query.data?.find((item) => item.id === id)

  return (
    <div className="space-y-5">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to="/integrations/marketplace" />}>
        <ArrowLeft aria-hidden="true" /> Wróć do Marketplace
      </Button>
      {!validId ? <p role="alert" className="text-sm text-destructive">Niepoprawny identyfikator integracji.</p>
        : account ? <MarketplaceAccountDetails key={account.id} account={account} />
        : query.isPending ? <ListSkeleton message="Wczytywanie danych konta…" />
        : query.error ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
            <Button type="button" variant="outline" onClick={() => { void query.refetch() }}>Ponów odczyt</Button>
          </div>
        ) : <p role="alert" className="text-sm text-muted-foreground">Nie znaleziono konta integracji.</p>}
    </div>
  )
}
