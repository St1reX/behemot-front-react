export const LISTING_PUBLICATION_STATUSES = {
  UNKNOWN: 'UNKNOWN',
  INACTIVE: 'INACTIVE',
  ACTIVATING: 'ACTIVATING',
  ACTIVE: 'ACTIVE',
  ENDED: 'ENDED',
} as const

export type ListingPublicationStatus = (typeof LISTING_PUBLICATION_STATUSES)[keyof typeof LISTING_PUBLICATION_STATUSES]

export const LISTING_PUBLICATION_STATUS_LABELS: Record<ListingPublicationStatus, string> = {
  UNKNOWN: 'Brak danych',
  INACTIVE: 'Nieaktywna',
  ACTIVATING: 'W trakcie publikacji',
  ACTIVE: 'Aktywna',
  ENDED: 'Zakończona',
}

export const LISTING_PUBLICATION_STATUS_CLASSES: Record<ListingPublicationStatus, string> = {
  UNKNOWN: 'bg-muted text-muted-foreground',
  INACTIVE: 'bg-muted text-muted-foreground',
  ACTIVATING: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  ACTIVE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  ENDED: 'bg-muted text-muted-foreground',
}
