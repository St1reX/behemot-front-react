import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
   LISTING_PUBLICATION_STATUS_CLASSES,
   LISTING_PUBLICATION_STATUS_LABELS,
} from '@/constants/listingPublicationStatuses';
import { cn } from '@/lib/utils';
import type { MarketplaceListingDetails } from '@/types/marketplaceIntegrations/offers/offers.types';
import { formatMarketplaceListingPrice } from '@/pages/product-details/product.utils';
import { MarketplaceListingDescriptionPreview } from './MarketplaceListingDescriptionPreview';
import { ProductImage } from '../../product/ProductImage';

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

export function MarketplaceListingDetailsContent({
   details,
   messages,
   publicationAction,
   publicationPending,
}: {
   details: MarketplaceListingDetails;
   messages: MarketplaceListingDetails['messages'];
   publicationAction: ReactNode;
   publicationPending: boolean;
}) {
   const price = details.price ? formatMarketplaceListingPrice(details.price) : 'Nie podano';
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
         {messages.map((message, index) => (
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
                     <MarketplaceListingDescriptionPreview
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
