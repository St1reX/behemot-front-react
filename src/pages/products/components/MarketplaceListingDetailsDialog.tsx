import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient';
import { ListSkeleton } from '@/components/common/ListSkeleton';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { ACTIONS } from '@/constants/actions';
import { ENTITIES } from '@/constants/entities';
import {
   MARKETPLACE_INTEGRATION_CHANNELS,
   MARKETPLACE_INTEGRATION_CHANNEL_LABELS,
} from '@/constants/marketplaceIntegrations';
import {
   LISTING_PUBLICATION_STATUS_CLASSES,
   LISTING_PUBLICATION_STATUS_LABELS,
} from '@/constants/listingPublicationStatuses';
import { cn } from '@/lib/utils';
import { useAccess } from '@/hooks/useAccess';
import { escapeHtml } from '@/pages/product-listing-templates/listingTemplate.utils';
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types';
import type { ProductExternalListing } from '@/types/products/product.types';
import { useMarketplaceListingPublication } from '../composables/useMarketplaceListingPublication';
import { MarketplaceListingPublicationButton } from './MarketplaceListingPublicationButton';
import { ProductImage } from './ProductImage';

function DescriptionPreview({
   sections,
   title,
   className,
}: {
   sections: MarketplaceListingDetails['description'];
   title: string;
   className?: string;
}) {
   const content = sections
      .map(
         (section) =>
            `<section>${section.items
               .map((item) =>
                  item.type === 'TEXT'
                     ? `<div>${item.content}</div>`
                     : `<div><img src="${escapeHtml(item.url)}" alt="Zdjęcie w opisie" loading="lazy" referrerpolicy="no-referrer"></div>`,
               )
               .join('')}</section>`,
      )
      .join('');
   const document = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http:; style-src 'unsafe-inline'"><style>
    body{font:14px/1.7 system-ui,sans-serif;color:#1e293b;background:white;margin:0;padding:20px;overflow-wrap:anywhere}
    section{display:flex;gap:24px;margin-bottom:24px}section>div{flex:1;min-width:0}img{max-width:100%;height:auto;display:block;margin:auto}
    h1{font-size:24px;line-height:1.3}h2{font-size:21px;line-height:1.3}h3{font-size:18px}ul,ol{padding-left:24px}@media(max-width:600px){section{flex-direction:column}}
    </style></head><body>${content}</body></html>`;
   return (
      <iframe
         title={title}
         sandbox=""
         referrerPolicy="no-referrer"
         srcDoc={document}
         className={cn('h-128 w-full rounded-lg border bg-white', className)}
      />
   );
}

function DetailFields({ fields }: { fields: { label: string; value: string }[] }) {
   return (
      <dl className="grid gap-3 sm:grid-cols-2">
         {fields.map((field, index) => (
            <div
               key={`${field.label}-${index}`}
               className="min-w-0 space-y-1 rounded-lg border p-3"
            >
               <dt className="text-xs text-muted-foreground">{field.label}</dt>
               <dd className="whitespace-pre-wrap wrap-break-word text-sm font-medium">
                  {field.value || 'Nie podano'}
               </dd>
            </div>
         ))}
      </dl>
   );
}

function ListingContent({ details }: { details: MarketplaceListingDetails }) {
   const price = details.price
      ? details.price.currency
         ? new Intl.NumberFormat('pl-PL', {
              style: 'currency',
              currency: details.price.currency,
           }).format(Number(details.price.amount))
         : `${new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(Number(details.price.amount))} (waluta sklepu)`
      : 'Nie podano';
   const fields = [
      { label: 'ID oferty', value: details.externalId },
      { label: 'Sygnatura / SKU', value: details.externalReference ?? '' },
      {
         label: 'Kategoria',
         value: details.category
            ? `${details.category.name ?? 'Kategoria'} (${details.category.id})`
            : '',
      },
      { label: details.price?.label ?? 'Cena', value: price },
      {
         label: 'Dostępna ilość',
         value: details.stock
            ? `${details.stock.available} ${details.stock.unit === 'UNIT' ? 'szt.' : details.stock.unit}`
            : '',
      },
   ];
   return (
      <div className="space-y-6">
         <div className="space-y-3">
            <h2 className="wrap-break-word text-xl font-semibold">
               {details.title || 'Oferta bez tytułu'}
            </h2>
            <span
               className={cn(
                  'inline-flex rounded-md px-2 py-1 text-xs font-medium',
                  LISTING_PUBLICATION_STATUS_CLASSES[details.publicationStatus],
               )}
            >
               {LISTING_PUBLICATION_STATUS_LABELS[details.publicationStatus]}
            </span>
         </div>
         {details.messages.length > 0 && (
            <div className="space-y-2">
               {details.messages.map((message, index) => (
                  <p
                     key={index}
                     role={message.type === 'error' ? 'alert' : 'status'}
                     className={cn(
                        'rounded-lg border p-3 text-sm',
                        message.type === 'error'
                           ? 'border-destructive/30 text-destructive'
                           : 'border-amber-500/30 text-amber-700 dark:text-amber-400',
                     )}
                  >
                     {message.message}
                  </p>
               ))}
            </div>
         )}
         <DetailFields fields={fields} />
         <section className="space-y-3">
            <h3 className="font-semibold">Zdjęcia</h3>
            {details.images.length > 0 ? (
               <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {details.images.map((image, index) => (
                     <ProductImage
                        key={`${image}-${index}`}
                        src={image}
                        alt={`${details.title} — zdjęcie ${index + 1}`}
                        className="aspect-square"
                        lazy
                     />
                  ))}
               </div>
            ) : (
               <p className="text-sm text-muted-foreground">
                  Integracja nie zwróciła zdjęć oferty.
               </p>
            )}
         </section>
         {details.summary !== null && (
            <section className="space-y-3">
               <h3 className="font-semibold">Podsumowanie</h3>
               {details.summary.some((section) => section.items.length > 0) ? (
                  <DescriptionPreview
                     sections={details.summary}
                     title="Podsumowanie produktu z integracji"
                     className="h-48"
                  />
               ) : (
                  <p className="text-sm text-muted-foreground">Produkt nie zawiera podsumowania.</p>
               )}
            </section>
         )}
         <section className="space-y-3">
            <h3 className="font-semibold">Opis oferty</h3>
            {details.description.some((section) => section.items.length > 0) ? (
               <DescriptionPreview
                  sections={details.description}
                  title="Opis oferty z integracji"
               />
            ) : (
               <p className="text-sm text-muted-foreground">
                  Integracja nie zwróciła opisu oferty.
               </p>
            )}
         </section>
         {details.parameterGroups.map((group, index) => (
            <section key={`${group.title}-${index}`} className="space-y-3">
               <h3 className="font-semibold">{group.title}</h3>
               <DetailFields
                  fields={group.parameters.map((parameter) => ({
                     label: parameter.name,
                     value: parameter.values.join(', '),
                  }))}
               />
            </section>
         ))}
         {details.informationGroups.map((group, index) => (
            <section key={`${group.title}-${index}`} className="space-y-3">
               <h3 className="font-semibold">{group.title}</h3>
               <DetailFields fields={group.fields} />
            </section>
         ))}
      </div>
   );
}

export function MarketplaceListingDetailsDialog({
   listing,
   onClose,
}: {
   listing: ProductExternalListing;
   onClose: () => void;
}) {
   const { requirePrivilege } = useAccess();
   const canChangePublication =
      (listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) &&
      Boolean(listing.externalId) &&
      requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`) &&
      requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`);
   const publicationChange = useMarketplaceListingPublication(listing, canChangePublication);
   const publicationPending = publicationChange.pending;
   const query = useQuery({
      queryKey: ['marketplace-listing-details', listing.integrationId, listing.id],
      queryFn: ({ signal }) =>
         marketplaceOffersApiClient.getListingDetails(listing.integrationId, listing.id, signal),
      retry: false,
      gcTime: 0,
      refetchOnMount: 'always',
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
   });

   return (
      <Dialog
         open
         onOpenChange={(open, eventDetails) => {
            if (open) return;
            if (publicationPending) {
               eventDetails.cancel();
               return;
            }
            onClose();
         }}
      >
         <DialogContent className="max-h-[90dvh] overflow-y-auto font-sans sm:max-w-5xl" showCloseButton={!publicationPending}>
            <DialogHeader>
               <DialogTitle>
                  Szczegóły oferty · {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]}
               </DialogTitle>
               <DialogDescription>Konto: {listing.integration.name}</DialogDescription>
            </DialogHeader>
            {query.isPending ? (
               <ListSkeleton message="Pobieranie szczegółów oferty…" />
            ) : query.error ? (
               <div
                  role="alert"
                  className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive"
               >
                  {query.error.message}
               </div>
            ) : (
               query.data && (
                  <div inert={publicationPending}>
                     <ListingContent details={query.data} />
                  </div>
               )
            )}
            {canChangePublication && (
               <section className="space-y-3 border-t pt-4">
                  <h3 className="font-semibold">Akcje</h3>
                  <MarketplaceListingPublicationButton listing={listing} publicationChange={publicationChange} />
               </section>
            )}
            <DialogFooter>
               <Button type="button" variant="outline" disabled={publicationPending} onClick={onClose}>
                  Zamknij
               </Button>
               <Button
                  type="button"
                  variant="outline"
                  disabled={publicationPending || query.isFetching}
                  onClick={() => {
                     void query.refetch();
                  }}
               >
                  <RefreshCw
                     aria-hidden="true"
                     className={
                        query.isFetching ? 'animate-spin motion-reduce:animate-none' : undefined
                     }
                  />
                  {query.isFetching
                     ? 'Pobieranie…'
                     : query.error
                       ? 'Ponów pobieranie'
                       : 'Odśwież dane'}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}
