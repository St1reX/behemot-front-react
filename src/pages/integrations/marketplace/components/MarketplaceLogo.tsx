import erliLogo from '@/assets/images/erli-logo.png'
import emagLogo from '@/assets/images/emag-logo.png'
import prestashopLogo from '@/assets/images/presta-logo.png'
import allegroLogo from '@/assets/images/allegro-logo.png'
import { MARKETPLACE_INTEGRATION_CHANNELS, MARKETPLACE_INTEGRATION_CHANNEL_LABELS, type MarketplaceIntegrationChannel } from '@/constants/marketplaceIntegrations'
import { Store } from 'lucide-react'

const logos: Record<MarketplaceIntegrationChannel, string> = {
  [MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO]: allegroLogo,
  [MARKETPLACE_INTEGRATION_CHANNELS.ERLI]: erliLogo,
  [MARKETPLACE_INTEGRATION_CHANNELS.EMAG]: emagLogo,
  [MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP]: prestashopLogo,
}

export function MarketplaceLogo({ channel, className }: { channel: MarketplaceIntegrationChannel; className?: string }) {
  if (!Object.hasOwn(logos, channel)) return <Store aria-hidden="true" className={className} />

  return <img src={logos[channel]} alt={MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]} className={className} />
}
