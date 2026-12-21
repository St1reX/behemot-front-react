import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, RefreshCw } from 'lucide-react';
import { useState } from 'react';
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
import { Switch } from '@/components/ui/switch';
import { ACTIONS } from '@/constants/actions';
import { ENTITIES } from '@/constants/entities';
import {
   MARKETPLACE_INTEGRATION_CHANNELS,
   MARKETPLACE_INTEGRATION_CHANNEL_LABELS,
} from '@/constants/marketplaceIntegrations';
import { toast } from '@/lib/toast';
import { useAccess } from '@/hooks/useAccess';
import type { ProductExternalListing } from '@/types/products/product.types';
import { useMarketplaceListingPublication } from '@/pages/product-details/hooks/useMarketplaceListingPublication';
import { PrestashopListingEditorDialog } from '../editing/prestashop/PrestashopListingEditorDialog';
import { AllegroListingEditorDialog } from '../editing/allegro/AllegroListingEditorDialog';
import { ErliListingEditorDialog } from '../editing/erli/ErliListingEditorDialog';
import { EmagListingEditorDialog } from '../editing/emag/EmagListingEditorDialog';
import { MarketplaceListingDetailsContent } from './MarketplaceListingDetailsContent';
import { MarketplaceListingStatus } from '../publication/MarketplaceListingStatus';
import { MarketplaceListingPublicationButton } from '../publication/MarketplaceListingPublicationButton';

const listingEditors = {
   [MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO]: { Dialog: AllegroListingEditorDialog, savedMessage: 'Zmiany zapisano w Allegro.' },
   [MARKETPLACE_INTEGRATION_CHANNELS.EMAG]: { Dialog: EmagListingEditorDialog, savedMessage: 'eMAG przyjął zmiany.' },
   [MARKETPLACE_INTEGRATION_CHANNELS.ERLI]: { Dialog: ErliListingEditorDialog, savedMessage: 'Zmiany zapisano w ERLI.' },
   [MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP]: { Dialog: PrestashopListingEditorDialog, savedMessage: 'Zmiany zapisano w sklepie.' },
};

export function MarketplaceListingDetailsDialog({
   listing,
   allowEdit,
   allowPublication,
   onClose,
}: {
   listing: ProductExternalListing;
   allowEdit: boolean;
   allowPublication: boolean;
   onClose: () => void;
}) {
   const { requirePrivilege } = useAccess();
   const queryClient = useQueryClient();
   const [editing, setEditing] = useState(false);
   const [translate, setTranslate] = useState(false);
   const isEmag = listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG;
   const showTranslation = isEmag && translate;
   const canUpdateListing =
      Boolean(listing.externalId) &&
      requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`) &&
      requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`);
   const canChangePublication =
      allowPublication && canUpdateListing &&
      (listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.ERLI ||
         listing.channel === MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP);
   const publicationChange = useMarketplaceListingPublication(listing, canChangePublication);
   const publicationPending = publicationChange.pending;
   const editor = listingEditors[listing.channel];
   const canEdit = allowEdit && canUpdateListing && Boolean(editor);
   const originalQueryKey = ['marketplace-listing-details', listing.integrationId, listing.id];
   const translatedQueryKey = [...originalQueryKey, 'pl'];
   const queryKey = showTranslation ? translatedQueryKey : originalQueryKey;
   const query = useQuery({
      queryKey,
      queryFn: ({ signal }) =>
         marketplaceOffersApiClient.getListingDetails(listing.integrationId, listing.id, signal, showTranslation),
      enabled: !editing || !canEdit || (isEmag && !showTranslation),
      retry: false,
      gcTime: 0,
      refetchOnMount: showTranslation ? 'always' : false,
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
      const { Dialog: ListingEditorDialog, savedMessage } = editor;
      return (
         <ListingEditorDialog
            listing={listing}
            externalReference={query.data?.externalReference}
            onClose={() => setEditing(false)}
            onSaved={async (details) => {
               await queryClient.cancelQueries({ queryKey: originalQueryKey });
               queryClient.setQueryData(originalQueryKey, details);
               if (isEmag) {
                  await queryClient.invalidateQueries({ queryKey: translatedQueryKey, exact: true, refetchType: 'none' });
               }
               toast.add({
                  type: 'success',
                  title: savedMessage,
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
            className="flex max-h-[94dvh] w-[calc(100%-1rem)] max-w-352 flex-col gap-0 overflow-hidden p-0 shadow-xl sm:w-[calc(100%-3rem)] sm:max-w-352"
            showCloseButton={!publicationPending}
         >
            <DialogHeader className="shrink-0 gap-1 border-b bg-popover py-4 pr-12 pl-4 sm:py-5 sm:pl-6">
               <DialogTitle className="text-lg font-semibold">Szczegóły oferty</DialogTitle>
               <DialogDescription className="wrap-anywhere">
                  {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · Konto:{' '}
                  {listing.integration.name}
               </DialogDescription>
            </DialogHeader>
            {isEmag && (
               <div className="shrink-0 space-y-2 border-b bg-popover px-4 py-3 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                     <Switch id="emag-translation" checked={showTranslation} onCheckedChange={setTranslate}
                        aria-labelledby="emag-translation-label" aria-describedby={showTranslation ? 'emag-translation-note' : undefined} />
                     <label id="emag-translation-label" htmlFor="emag-translation">Pokaż tłumaczenie po polsku</label>
                     {query.data && !query.error && (
                        <MarketplaceListingStatus
                           publicationStatus={(canChangePublication ? publicationChange.publication.data?.publicationStatus : null) ?? query.data.publicationStatus}
                           emagSaleStatus={query.data.emagSaleStatus}
                           statusLabel={query.isFetching ? 'Sprawdzanie…' : undefined}
                        />
                     )}
                  </div>
                  {showTranslation && (
                     <p id="emag-translation-note" role="status" className="text-sm text-muted-foreground">
                        Tłumaczenie automatyczne może zawierać niedokładności.
                     </p>
                  )}
               </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/25 p-4 sm:p-6">
               {query.data && !query.error ? (
                  <MarketplaceListingDetailsContent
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
                           <p className="text-sm font-medium">{showTranslation ? 'Tłumaczymy szczegóły oferty…' : 'Pobieramy szczegóły oferty…'}</p>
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
