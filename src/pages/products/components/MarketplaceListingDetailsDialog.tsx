import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, RefreshCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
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
import { toast } from '@/lib/toast';
import { useAccess } from '@/hooks/useAccess';
import { escapeHtml } from '@/pages/product-listing-templates/listingTemplate.utils';
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types';
import type { ProductExternalListing } from '@/types/products/product.types';
import { useMarketplaceListingPublication } from '../composables/useMarketplaceListingPublication';
import { PrestashopListingEditorDialog } from './prestashop/PrestashopListingEditorDialog';
import { AllegroListingEditorDialog } from './allegro/AllegroListingEditorDialog';
import { ErliListingEditorDialog } from './erli/ErliListingEditorDialog';
import { MarketplaceListingPublicationButton } from './MarketplaceListingPublicationButton';
import { ProductImage } from './ProductImage';

function DescriptionPreview({
   summary,
   description,
}: {
   summary: MarketplaceListingDetails['summary'];
   description: MarketplaceListingDetails['description'];
}) {
   const summarySections = summary?.filter((section) => section.items.length > 0) ?? [];
   const descriptionSections = description.filter((section) => section.items.length > 0);

   if (!summarySections.length && !descriptionSections.length) {
      return <p className="text-sm text-muted-foreground">Integracja nie zwróciła opisu oferty.</p>;
   }

   const content = [
      { heading: 'Krótki opis', sections: summarySections },
      { heading: summarySections.length ? 'Pełny opis' : '', sections: descriptionSections },
   ]
      .filter(({ sections }) => sections.length > 0)
      .map(({ heading, sections }) => {
         const sectionContent = sections
            .map((section) => {
               const items = section.items
                  .map((item) =>
                     item.type === 'TEXT'
                        ? `<div>${item.content}</div>`
                        : `<div><img src="${escapeHtml(item.url)}" alt="Zdjęcie w opisie" loading="lazy" referrerpolicy="no-referrer"></div>`,
                  )
                  .join('');
               return `<section>${items}</section>`;
            })
            .join('');
         return `
            <div class="description-group">
               ${heading ? `<h2 class="description-heading">${heading}</h2>` : ''}
               ${sectionContent}
            </div>`;
      })
      .join('');
   const document = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http:; style-src 'unsafe-inline'"><style>
    body{font:14px/1.7 system-ui,sans-serif;color:#1e293b;background:white;margin:0;padding:20px;overflow-wrap:anywhere}
    .description-group + .description-group{margin-top:24px;padding-top:20px;border-top:1px solid #e2e8f0}
    .description-group > .description-heading{font-size:15px;font-weight:650;margin:0 0 10px}
    section{display:flex;gap:24px}section + section{margin-top:24px}section>div{flex:1;min-width:0}img{max-width:100%;height:auto;display:block;margin:auto}
    section>div>:first-child{margin-top:0}section>div>:last-child{margin-bottom:0}
    h1{font-size:24px;line-height:1.3}h2{font-size:21px;line-height:1.3}h3{font-size:18px}ul,ol{padding-left:24px}@media(max-width:600px){section{flex-direction:column}}
    </style></head><body>${content}</body></html>`;
   return (
      <iframe
         title="Opis oferty z integracji"
         sandbox=""
         referrerPolicy="no-referrer"
         srcDoc={document}
         className={cn(
            'block w-full rounded-lg border bg-white',
            descriptionSections.length ? 'h-[min(60dvh,44rem)]' : 'h-44',
         )}
      />
   );
}

function DetailFields({ fields }: { fields: { label: string; value: string }[] }) {
   return (
      <dl className="divide-y border-t">
         {fields.map((field, index) => (
            <div
               key={`${field.label}-${index}`}
               className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-baseline gap-3 py-2.5 last:pb-0"
            >
               <dt className="wrap-anywhere text-sm text-muted-foreground">{field.label}</dt>
               <dd className="whitespace-pre-wrap wrap-anywhere text-sm font-medium">
                  {field.value || 'Nie podano'}
               </dd>
            </div>
         ))}
      </dl>
   );
}

function ListingGallery({ images, title }: { images: string[]; title: string }) {
   const [selectedIndex, setSelectedIndex] = useState(0);

   if (images.length === 0) {
      return <p className="text-sm text-muted-foreground">Integracja nie zwróciła zdjęć oferty.</p>;
   }

   const activeIndex = Math.min(selectedIndex, images.length - 1);
   return (
      <div className="space-y-3">
         <ProductImage
            src={images[activeIndex]}
            alt={`${title} — zdjęcie ${activeIndex + 1}`}
            className="aspect-16/10 sm:h-88 sm:aspect-auto"
         />
         {images.length > 1 && (
            <div
               className="-m-1 flex gap-2 overflow-x-auto p-1"
               role="group"
               aria-label="Wybór zdjęcia"
            >
               {images.map((image, index) => (
                  <Button
                     key={`${image}-${index}`}
                     type="button"
                     variant="outline"
                     aria-label={`Pokaż zdjęcie ${index + 1}`}
                     aria-pressed={index === activeIndex}
                     className="size-14 p-0.5 aria-pressed:border-primary aria-pressed:bg-primary/10 sm:size-16"
                     onClick={() => setSelectedIndex(index)}
                  >
                     <ProductImage
                        src={image}
                        alt=""
                        className="size-full rounded-md border-0"
                        lazy
                     />
                  </Button>
               ))}
            </div>
         )}
      </div>
   );
}

function ListingContent({
   details,
   publicationAction,
   publicationPending,
}: {
   details: MarketplaceListingDetails;
   publicationAction: ReactNode;
   publicationPending: boolean;
}) {
   const price = details.price
      ? details.price.currency
         ? new Intl.NumberFormat('pl-PL', {
              style: 'currency',
              currency: details.price.currency,
           }).format(Number(details.price.amount))
         : `${new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(Number(details.price.amount))} (waluta sklepu)`
      : 'Nie podano';
   const title = details.title || 'Oferta bez tytułu';
   const overviewFields = [
      { label: details.price?.label ?? 'Cena', value: price },
      {
         label: 'Dostępna ilość',
         value: details.stock
            ? `${details.stock.available} ${details.stock.unit === 'UNIT' ? 'szt.' : details.stock.unit}`
            : '',
      },
      { label: 'ID oferty', value: details.externalId },
      { label: 'Sygnatura / SKU', value: details.externalReference },
   ];
   const groups = [
      ...details.parameterGroups.map((group) => ({
         title: group.title,
         fields: group.parameters.map((parameter) => ({
            label: parameter.name,
            value: parameter.values.join(', '),
         })),
      })),
      ...details.informationGroups,
   ];
   const hasSidebar = Boolean(publicationAction) || groups.length > 0;
   return (
      <div className="space-y-4 sm:space-y-5">
         <section
            inert={publicationPending}
            className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
         >
            <div className="flex flex-wrap items-start justify-between gap-3">
               <div className="min-w-0 flex-1 basis-56 space-y-1">
                  <h2 className="wrap-anywhere text-xl leading-tight font-semibold sm:text-2xl">
                     {title}
                  </h2>
                  {details.category && (
                     <p className="wrap-anywhere text-sm text-muted-foreground">
                        {details.category.name ?? 'Kategoria'} ({details.category.id})
                     </p>
                  )}
               </div>
               <span
                  className={cn(
                     'inline-flex rounded-md px-2.5 py-1 text-xs font-medium',
                     LISTING_PUBLICATION_STATUS_CLASSES[details.publicationStatus],
                  )}
               >
                  {LISTING_PUBLICATION_STATUS_LABELS[details.publicationStatus]}
               </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 sm:grid-cols-4">
               {overviewFields.map(({ label, value }) => (
                  <div key={label} className="min-w-0 space-y-1">
                     <dt className="text-xs text-muted-foreground">{label}</dt>
                     <dd className="wrap-anywhere font-semibold tabular-nums">
                        {value || 'Nie podano'}
                     </dd>
                  </div>
               ))}
            </dl>
         </section>
         {details.messages.map((message, index) => (
            <p
               key={index}
               role={message.type === 'error' ? 'alert' : 'status'}
               className={cn(
                  'rounded-lg border p-3 text-sm wrap-anywhere',
                  message.type === 'error'
                     ? 'border-destructive/30 text-destructive'
                     : 'border-amber-500/30 text-amber-700 dark:text-amber-400',
               )}
            >
               {message.message}
            </p>
         ))}
         <div
            className={cn(
               'grid items-start gap-4 sm:gap-5',
               hasSidebar && 'lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.5fr)]',
            )}
         >
            <div inert={publicationPending} className="min-w-0 space-y-4 sm:space-y-5">
               <Card>
                  <CardHeader>
                     <CardTitle>Zdjęcia</CardTitle>
                  </CardHeader>
                  <CardContent>
                     <ListingGallery images={details.images} title={title} />
                  </CardContent>
               </Card>
               <Card>
                  <CardHeader>
                     <CardTitle>Opis oferty</CardTitle>
                  </CardHeader>
                  <CardContent>
                     <DescriptionPreview
                        summary={details.summary}
                        description={details.description}
                     />
                  </CardContent>
               </Card>
            </div>
            {hasSidebar && (
               <aside
                  className="flex min-w-0 flex-col gap-4 sm:gap-5"
                  aria-label="Publikacja i parametry oferty"
               >
                  {publicationAction}
                  {groups.map((group, index) => (
                     <Card
                        key={`${group.title}-${index}`}
                        className="border ring-0"
                        inert={publicationPending}
                     >
                        <CardHeader>
                           <CardTitle className="leading-snug">{group.title}</CardTitle>
                        </CardHeader>
                        <CardContent>
                           <DetailFields fields={group.fields} />
                        </CardContent>
                     </Card>
                  ))}
               </aside>
            )}
         </div>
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
   const queryClient = useQueryClient();
   const [editing, setEditing] = useState(false);
   const canUpdateListing =
      Boolean(listing.externalId) &&
      requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`) &&
      requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`);
   const canChangePublication =
      canUpdateListing &&
      (listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP);
   const publicationChange = useMarketplaceListingPublication(listing, canChangePublication);
   const publicationPending = publicationChange.pending;
   const canEdit =
      canUpdateListing &&
      (listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI);
   const queryKey = ['marketplace-listing-details', listing.integrationId, listing.id];
   const query = useQuery({
      queryKey,
      queryFn: ({ signal }) =>
         marketplaceOffersApiClient.getListingDetails(listing.integrationId, listing.id, signal),
      enabled: !editing || !canEdit,
      retry: false,
      gcTime: 0,
      refetchOnMount: 'always',
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
   });
   const publicationAction = canChangePublication && (
      <Card>
         <CardHeader>
            <CardTitle>Publikacja oferty</CardTitle>
         </CardHeader>
         <CardContent>
            <MarketplaceListingPublicationButton
               listing={listing}
               publicationChange={publicationChange}
            />
         </CardContent>
      </Card>
   );

   if (editing && canEdit) {
      const ListingEditorDialog =
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO
            ? AllegroListingEditorDialog
            : listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI
              ? ErliListingEditorDialog
              : PrestashopListingEditorDialog;
      return (
         <ListingEditorDialog
            listing={listing}
            onClose={() => setEditing(false)}
            onSaved={async (details) => {
               await queryClient.cancelQueries({ queryKey, exact: true });
               queryClient.setQueryData(queryKey, details);
               toast.add({
                  type: listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI ? 'info' : 'success',
                  title:
                     listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO
                        ? 'Zmiany zapisano w Allegro.'
                        : listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI
                          ? 'ERLI przyjęło zmiany do przetworzenia.'
                          : 'Zmiany zapisano w sklepie.',
               });
               setEditing(false);
            }}
         />
      );
   }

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
         <DialogContent
            className="flex max-h-[94dvh] w-[calc(100%-1rem)] max-w-352 flex-col gap-0 overflow-hidden p-0 font-sans shadow-xl sm:w-[calc(100%-3rem)] sm:max-w-352"
            showCloseButton={!publicationPending}
         >
            <DialogHeader className="shrink-0 gap-1 border-b bg-popover py-4 pr-12 pl-4 sm:py-5 sm:pl-6">
               <DialogTitle className="text-lg font-semibold">Szczegóły oferty</DialogTitle>
               <DialogDescription className="wrap-anywhere">
                  {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · Konto:{' '}
                  {listing.integration.name}
               </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/25 p-4 sm:p-6">
               {query.data && !query.error ? (
                  <ListingContent
                     details={query.data}
                     publicationAction={publicationAction}
                     publicationPending={publicationPending}
                  />
               ) : (
                  <div className="space-y-4">
                     {query.isPending && (
                        <div
                           role="status"
                           className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border bg-card px-4 py-8 text-center sm:min-h-56"
                        >
                           <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                              <Spinner aria-hidden="true" className="size-6" />
                           </span>
                           <p className="text-sm font-medium">Pobieramy szczegóły oferty…</p>
                        </div>
                     )}
                     {query.error && (
                        <div
                           role="alert"
                           className="rounded-lg border border-destructive/30 p-4 text-sm wrap-anywhere text-destructive"
                        >
                           {query.error.message}
                        </div>
                     )}
                     {publicationAction}
                  </div>
               )}
            </div>
            <DialogFooter className="m-0 shrink-0 flex-row flex-wrap justify-end bg-popover px-4 py-3 sm:px-6">
               {canEdit && (
                  <Button
                     type="button"
                     disabled={publicationPending}
                     onClick={() => setEditing(true)}
                  >
                     <Pencil aria-hidden="true" /> Edytuj ofertę
                  </Button>
               )}
               <Button
                  type="button"
                  variant="ghost"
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
               <Button
                  type="button"
                  variant="outline"
                  disabled={publicationPending}
                  onClick={onClose}
               >
                  Zamknij
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}
