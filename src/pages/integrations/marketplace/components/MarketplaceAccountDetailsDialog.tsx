import { useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import {
  INTEGRATION_ENVIRONMENTS,
  MARKETPLACE_INTEGRATION_CHANNELS,
  MARKETPLACE_INTEGRATION_CHANNEL_LABELS,
  MARKETPLACE_INTEGRATION_STATUS_LABELS,
} from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { MarketplaceLogo } from './MarketplaceLogo'
import { EmagMarketLabel } from './emag/EmagMarketLabel'
import { MarketplaceOffersSync } from './MarketplaceOffersSync'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1 rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="wrap-anywhere text-sm font-medium">{children ?? '—'}</dd>
    </div>
  )
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString('pl-PL') : 'Brak danych'
}

export function MarketplaceAccountDetailsDialog({ integration: marketplace, onClose, onUpdated, onReconnect }: {
  integration: MarketplaceIntegration
  onClose: () => void
  onUpdated: (integration: MarketplaceIntegration) => void
  onReconnect: (integration: MarketplaceIntegration) => void
}) {
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canCheck = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const [synchronizing, setSynchronizing] = useState(false)
  const mutation = useMutation({
    mutationFn: (id: string) => marketplaceAccountsApiClient.checkConnection(id),
    retry: false,
    onSuccess: ({ integration, error }) => {
      queryClient.setQueryData<MarketplaceIntegration[]>(['marketplaceIntegrations'], (previous) =>
        previous?.map((item) => item.id === integration.id ? integration : item),
      )
      onUpdated(integration)
      toast.add({ type: error ? 'error' : 'success', title: error ? 'Nie udało się połączyć z integracją.' : 'Połączenie działa. Dane konta zostały odświeżone.' })
    },
  })
  const checkError = mutation.error?.message ?? mutation.data?.error
  const busy = mutation.isPending || synchronizing

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto font-sans sm:max-w-5xl" showCloseButton={!busy}>
        <DialogHeader className="pr-8 sm:flex-row sm:items-center sm:gap-6">
          <MarketplaceLogo channel={marketplace.channel} className="h-16 w-40 shrink-0 object-contain" />
          <div className="min-w-0 space-y-2">
            <DialogTitle className="wrap-anywhere">{marketplace.name}</DialogTitle>
            <DialogDescription>Szczegóły konta marketplace i ostatniej aktywności.</DialogDescription>
          </div>
        </DialogHeader>
        <dl className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <Detail label="Kanał">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[marketplace.channel]}</Detail>
          {marketplace.baseUrl && <Detail label="Adres API">{marketplace.baseUrl}</Detail>}
          <Detail label="Środowisko">{marketplace.environment === INTEGRATION_ENVIRONMENTS.SANDBOX ? 'Testowe (Sandbox)' : 'Produkcyjne'}</Detail>
          <Detail label="Identyfikator konta">{marketplace.externalAccountId}</Detail>
          <Detail label="Nazwa użytkownika">{marketplace.externalUsername}</Detail>
          <Detail label="Rynek">{marketplace.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? <EmagMarketLabel market={marketplace.market} /> : marketplace.market}</Detail>
          <Detail label="Integracja">{marketplace.isEnabled ? 'Włączona' : 'Wyłączona'}</Detail>
          <Detail label="Status połączenia">{MARKETPLACE_INTEGRATION_STATUS_LABELS[marketplace.status]}</Detail>
          <Detail label="Ważność tokenu dostępu">{formatDate(marketplace.accessTokenExpiresAt)}</Detail>
          <Detail label="Ostatnie sprawdzenie połączenia">{formatDate(marketplace.lastConnectionCheckAt)}</Detail>
          <Detail label="Ostatnia udana synchronizacja">{formatDate(marketplace.lastSuccessfulSyncAt)}</Detail>
          <Detail label="Ostatni błąd">{formatDate(marketplace.lastErrorAt)}</Detail>
          <Detail label="Data dodania">{formatDate(marketplace.createdAt)}</Detail>
          <Detail label="Ostatnia aktualizacja">{formatDate(marketplace.updatedAt)}</Detail>
        </dl>
        <p className="text-xs text-muted-foreground">Widok prezentuje ostatnio zapisane dane konta.</p>
        <MarketplaceOffersSync key={marketplace.id} integration={marketplace} disabled={mutation.isPending} onPendingChange={setSynchronizing} onUpdated={onUpdated} />
        {marketplace.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG && <p className="text-xs text-muted-foreground">eMAG potwierdza dostęp do API przez odczyt liczby ofert. Nazwa konfiguracji pochodzi z e-maila konta; publiczne API nie udostępnia profilu sprzedawcy.</p>}
        {marketplace.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && <p className="text-xs text-muted-foreground">Token jest odświeżany automatycznie podczas korzystania z integracji. Jeśli Allegro odrzuci token odświeżania, połącz konto ponownie.</p>}
        {checkError && <p role="alert" className="text-sm text-destructive">{checkError}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Zamknij</Button>
          {canCheck && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.CREATE}`) && marketplace.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO && <Button type="button" variant="outline" disabled={busy} onClick={() => onReconnect(marketplace)}>Połącz ponownie</Button>}
          {canCheck && (
            <Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={busy} onClick={() => mutation.mutate(marketplace.id)}>
              <RefreshCw aria-hidden="true" className={mutation.isPending ? 'shrink-0 animate-spin motion-reduce:animate-none' : 'shrink-0'} />
              {mutation.isPending ? 'Sprawdzanie połączenia…' : 'Sprawdź połączenie i odśwież dane'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
