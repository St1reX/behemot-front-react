import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  MARKETPLACE_INTEGRATION_CHANNELS,
  MARKETPLACE_INTEGRATION_CHANNEL_LABELS,
  type MarketplaceIntegrationChannel,
} from '@/constants/marketplaceIntegrations'
import { MarketplaceLogo } from './MarketplaceLogo'
import { AllegroConfigurationDialog } from './allegro/AllegroConfigurationDialog'
import { EmagConfigurationDialog } from './emag/EmagConfigurationDialog'
import { ErliConfigurationDialog } from './erli/ErliConfigurationDialog'
import { PrestashopConfigurationDialog } from './prestashop/PrestashopConfigurationDialog'

const configurations = [
  {
    channel: MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO,
    description: 'Połącz konto przez autoryzację na stronie Allegro.',
    Dialog: AllegroConfigurationDialog,
  },
  {
    channel: MARKETPLACE_INTEGRATION_CHANNELS.ERLI,
    description: 'Dodaj konto sprzedawcy za pomocą tokenu API.',
    Dialog: ErliConfigurationDialog,
  },
  {
    channel: MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP,
    description: 'Połącz własny sklep, podając jego adres i klucz API.',
    Dialog: PrestashopConfigurationDialog,
  },
  {
    channel: MARKETPLACE_INTEGRATION_CHANNELS.EMAG,
    description: 'Wybierz rynek i podaj adres API, e-mail oraz hasło konta.',
    Dialog: EmagConfigurationDialog,
  },
]

export function MarketplaceConfigurationCards({ canCreate, canAuthorizeAllegro }: {
  canCreate: boolean
  canAuthorizeAllegro: boolean
}) {
  const [activeChannel, setActiveChannel] = useState<MarketplaceIntegrationChannel | null>(null)

  return (
    <section aria-label="Dostępne integracje" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {configurations.map(({ channel, description, Dialog }) => {
        const name = MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]
        const isStore = channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP
        const allowed = channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ? canAuthorizeAllegro : canCreate

        return (
          <Card key={channel}>
            <CardContent className="flex h-full flex-col gap-4">
              <div className="flex flex-col items-start gap-3 2xl:flex-row 2xl:items-center">
                <MarketplaceLogo channel={channel} className="h-16 w-32 shrink-0 object-contain" />
                <div>
                  <h2 className="text-base font-semibold">{name}</h2>
                  <p className="text-xs text-muted-foreground">{isStore ? 'Sklep internetowy' : 'Marketplace'}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{description}</p>
              {allowed ? (
                <Button type="button" variant="outline" className="mt-auto h-auto min-h-9 w-full whitespace-normal" onClick={() => setActiveChannel(channel)}>
                  <Plus aria-hidden="true" />
                  {isStore ? 'Dodaj sklep' : 'Dodaj konto'} {name}
                </Button>
              ) : <p className="text-xs text-muted-foreground">Nie masz uprawnień do dodawania integracji.</p>}
              {allowed && activeChannel === channel && <Dialog onClose={() => setActiveChannel(null)} />}
            </CardContent>
          </Card>
        )
      })}
    </section>
  )
}
