import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, CircleAlert, FolderOpen, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { ListToolbar } from '@/components/common/ListToolbar'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useAccess } from '@/hooks/useAccess'
import {
  INTEGRATION_ENVIRONMENTS,
  MARKETPLACE_INTEGRATION_CHANNELS,
  MARKETPLACE_INTEGRATION_CHANNEL_LABELS,
  MARKETPLACE_INTEGRATION_STATUS_CLASSES,
  MARKETPLACE_INTEGRATION_STATUS_LABELS,
} from '@/constants/marketplaceIntegrations'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import type { MarketplaceIntegration } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { MarketplaceAccountDeleteDialog } from './components/MarketplaceAccountDeleteDialog'
import { MarketplaceConfigurationCards } from './components/MarketplaceConfigurationCards'
import { MarketplaceLogo } from './components/MarketplaceLogo'
import { AllegroAuthorizationResult } from './components/allegro/AllegroAuthorizationResult'
import { useAllegroPublicationDefaults } from './hooks/useAllegroPublicationDefaults'
import { MarketplaceOffersBatchSync } from './components/MarketplaceOffersBatchSync'

function MissingPublicationDefaultsBadge() {
  return (
    <span className="shrink-0 rounded-md bg-amber-500/10 p-1.5 text-amber-800 dark:text-amber-300" title="Brakuje domyślnych ustawień publikacji">
      <CircleAlert aria-hidden="true" />
      <span className="sr-only">Brakuje domyślnych ustawień publikacji</span>
    </span>
  )
}

function AllegroPublicationDefaultsBadge({ accountId }: { accountId: string }) {
  const { missing } = useAllegroPublicationDefaults(accountId)
  return missing ? <MissingPublicationDefaultsBadge /> : null
}

export function MarketplaceIntegrationsPage() {
  const { requirePrivilege } = useAccess()
  const queryClient = useQueryClient()
  const fetchingPublicationOptions = useIsFetching({ queryKey: ['marketplace-publication-options'] }) > 0
  const [deleting, setDeleting] = useState<MarketplaceIntegration | null>(null)
  const canCreate = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.CREATE}`)
  const canDelete = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.DELETE}`)
  const canUpdate = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const canAuthorizeAllegro = canCreate && canUpdate
  const query = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`),
    retry: false,
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Marketplace" description="Konta marketplace i sklepy internetowe połączone z systemem." />
      <AllegroAuthorizationResult />
      <MarketplaceConfigurationCards canCreate={canCreate} canAuthorizeAllegro={canAuthorizeAllegro} />
      <Card className="gap-0 py-0">
        <CardContent className="p-0">
          <ListToolbar
            isFetching={query.isFetching || fetchingPublicationOptions}
            onRefresh={() => {
              void query.refetch()
              void queryClient.invalidateQueries({ queryKey: ['marketplace-publication-defaults'] })
              void queryClient.invalidateQueries({ queryKey: ['marketplace-publication-options'] })
            }}
            summary={query.data && <span>Konta marketplace: {query.data.length}</span>}
          >
            {canUpdate && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`) && (
              <MarketplaceOffersBatchSync integrations={query.data ?? []} disabled={query.isPending || query.isError} />
            )}
          </ListToolbar>
          {query.error ? (
            <p role="alert" className="p-6 text-sm text-destructive">{query.error.message} Użyj przycisku „Odśwież”, aby ponowić odczyt.</p>
          ) : query.isPending ? (
            <ListSkeleton message="Wczytywanie integracji…" />
          ) : query.data && (
            <div className="space-y-6 p-4 sm:p-6">
              <section aria-label="Integracje marketplace">
                <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Marketplace</p>
                {query.data.length === 0 ? (
                  <p role="status" className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nie dodano jeszcze żadnych integracji marketplace.</p>
                ) : (
                  <ul className="space-y-2">
                    {Object.values(MARKETPLACE_INTEGRATION_CHANNELS).map((channel) => {
                      const integrations = query.data.filter((integration) => integration.channel === channel)
                      if (!integrations.length) return null
                      return (
                        <li key={channel}>
                          <Collapsible defaultOpen className="group/channel">
                            <CollapsibleTrigger render={<Button variant="ghost" className="w-full justify-start gap-3" />}>
                              <ChevronRight aria-hidden="true" className="transition-transform group-data-open/channel:rotate-90" />
                              <FolderOpen aria-hidden="true" className="text-muted-foreground" />
                              <span>{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]}</span>
                              <span className="ml-auto text-xs text-muted-foreground">{integrations.length}</span>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <ul className="mt-1 ml-5 space-y-1 border-l pl-4">
                                {integrations.map((integration) => (
                                  <li key={integration.id} className="flex items-center gap-1">
                                    <Button nativeButton={false} variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-3 py-3 text-left whitespace-normal"
                                      render={<Link to={`/integrations/marketplace/${integration.id}`} />}>
                                      <MarketplaceLogo channel={integration.channel} className="h-8 w-16 shrink-0 object-contain" />
                                      <span className="min-w-0 flex-1 wrap-anywhere"><span className="block">{integration.name}</span><span className="block text-xs font-normal text-muted-foreground">{integration.externalUsername ?? integration.externalAccountId ?? 'Brak danych konta'}{integration.environment === INTEGRATION_ENVIRONMENTS.SANDBOX && ' · Sandbox'}</span></span>
                                      {integration.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ? <AllegroPublicationDefaultsBadge accountId={integration.id} />
                                        : integration.publicationDefaultsConfigured === false && <MissingPublicationDefaultsBadge />}
                                      <span className={`shrink-0 rounded-md px-2 py-1 text-xs ${integration.isEnabled ? MARKETPLACE_INTEGRATION_STATUS_CLASSES[integration.status] : 'bg-muted text-muted-foreground'}`}>{integration.isEnabled ? MARKETPLACE_INTEGRATION_STATUS_LABELS[integration.status] : 'Wyłączona'}</span>
                                      <ChevronRight aria-hidden="true" className="shrink-0" />
                                    </Button>
                                    {canDelete && (
                                      <Button type="button" variant="ghost" size="icon" className="shrink-0 text-destructive hover:text-destructive" title="Usuń integrację" aria-label={`Usuń integrację ${integration.name}`} onClick={() => setDeleting(integration)}>
                                        <Trash2 aria-hidden="true" />
                                      </Button>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </CollapsibleContent>
                          </Collapsible>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}
        </CardContent>
      </Card>
      {deleting && canDelete && <MarketplaceAccountDeleteDialog integration={deleting} onClose={() => setDeleting(null)} />}
    </div>
  )
}
