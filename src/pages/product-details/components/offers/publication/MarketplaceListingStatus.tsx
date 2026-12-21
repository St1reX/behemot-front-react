import { LISTING_PUBLICATION_STATUSES, LISTING_PUBLICATION_STATUS_CLASSES, LISTING_PUBLICATION_STATUS_LABELS } from '@/constants/listingPublicationStatuses'
import { cn } from '@/lib/utils'
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types'

const emagSaleLabels: Record<NonNullable<MarketplaceListingDetails['emagSaleStatus']>, string> = {
  PENDING_APPROVAL: 'Aktywna · oczekuje na zatwierdzenie',
  DOCUMENTATION_REJECTED: 'Sprzedaż zablokowana · odrzucona dokumentacja',
  INVALID_PRICE: 'Sprzedaż zablokowana · nieprawidłowa cena',
  BLOCKED: 'Sprzedaż zablokowana przez eMAG',
}

export function MarketplaceListingStatus({ publicationStatus, emagSaleStatus, statusLabel }: Pick<MarketplaceListingDetails,
  'publicationStatus' | 'emagSaleStatus'> & { statusLabel?: string }) {
  const issue = !statusLabel && publicationStatus === LISTING_PUBLICATION_STATUSES.ACTIVE && emagSaleStatus
  const color = !issue ? LISTING_PUBLICATION_STATUS_CLASSES[publicationStatus]
    : issue === 'PENDING_APPROVAL' ? LISTING_PUBLICATION_STATUS_CLASSES.ACTIVATING : 'bg-destructive/10 text-destructive'

  return (
    <span className={cn('inline-block rounded-md px-2 py-1 text-xs font-medium', color)}>
      {issue ? emagSaleLabels[issue] : statusLabel ?? LISTING_PUBLICATION_STATUS_LABELS[publicationStatus]}
    </span>
  )
}
