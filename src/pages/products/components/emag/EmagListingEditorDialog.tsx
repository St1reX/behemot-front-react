import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { FormActions } from '@/components/common/FormActions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { TemplateFieldEditor } from '@/pages/product-listing-templates/components/TemplateFieldEditor'
import type { EmagListingEditFeatures, EmagListingEditOptions, MarketplaceListingDetails, MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ListingPlaceholder } from '@/types/product-listing-templates/productListingTemplate.types'
import type { ProductExternalListing } from '@/types/products/product.types'
import { EmagListingGalleryEditor } from './EmagListingGalleryEditor'
import { EmagListingParametersEditor } from './EmagListingParametersEditor'

const grossPricePattern = '[0-9]{1,10}([.,][0-9]{1,2})?'
const maxStock = 65_535
const noPlaceholders: ListingPlaceholder[] = []
const editQueryOptions = { gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false } as const

export function EmagListingEditorDialog({ listing, onClose, onSaved }: {
  listing: ProductExternalListing
  onClose: () => void
  onSaved: (details: MarketplaceListingDetails) => void | Promise<void>
}) {
  const { integrationId, id } = listing
  const optionsKey = ['marketplace-listing-edit-options', integrationId, id]
  const options = useQuery({
    queryKey: optionsKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditOptions<EmagListingEditOptions>(integrationId, id, signal),
    ...editQueryOptions,
  })
  const data = options.data
  const documentation = data?.documentation
  const features = useQuery({
    queryKey: [...optionsKey, 'features', documentation?.version],
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditFeatures<EmagListingEditFeatures>(integrationId, id, signal),
    enabled: Boolean(documentation?.canLoadParameters),
    ...editQueryOptions,
  })
  const editingFeatures = features.data?.version === documentation?.version ? features.data : undefined
  const save = useMutation({
    mutationFn: (input: MarketplaceListingUpdate) => marketplaceOffersApiClient.updateListing(integrationId, id, input),
    onSuccess: onSaved,
    retry: false,
  })
  const [priceDraft, setPriceDraft] = useState<string>()
  const [quantityDraft, setQuantityDraft] = useState<string>()
  const [titleDraft, setTitleDraft] = useState<string>()
  const [descriptionDraft, setDescriptionDraft] = useState<string>()
  const [galleryDraft, setGalleryDraft] = useState<string[]>()
  const [parameterDrafts, setParameterDrafts] = useState<Record<string, string[]>>({})
  const currentQuantity = data?.quantity ?? null
  const grossPrice = priceDraft?.replace(',', '.')
  const quantity = quantityDraft === undefined || quantityDraft === '' ? undefined : Number(quantityDraft)
  const input: MarketplaceListingUpdate = {}
  if (data?.price && grossPrice !== undefined && Number(grossPrice) !== Number(data.price.amount)) input.grossPrice = grossPrice
  if (currentQuantity !== null && quantity !== undefined && quantity !== currentQuantity) input.quantity = quantity
  let documentationError: string | undefined
  if (documentation) {
    const title = titleDraft?.trim()
    const description = descriptionDraft?.trim()
    const gallery = galleryDraft && JSON.stringify(galleryDraft) !== JSON.stringify(documentation.images) ? galleryDraft : undefined
    const parameters = (editingFeatures?.parameters ?? []).flatMap((field) => {
      const draft = parameterDrafts[`${field.id}:${field.tag ?? ''}`]
      if (!draft) return []
      const values = draft.map((value) => value.trim()).filter(Boolean)
      if (JSON.stringify([...values].sort()) === JSON.stringify([...field.values].sort())) return []
      if (values.length === 0 || values.length > 100 || new Set(values).size !== values.length) {
        documentationError ??= `Podaj różne, niepuste wartości parametru „${field.name}”.`
      }
      return [{ id: field.id, tag: field.tag ?? undefined, values }]
    })
    if (title === '') documentationError = 'Uzupełnij tytuł produktu.'
    else if (description === '' || (description?.length ?? 0) > 1_000_000) documentationError = 'Podaj opis produktu o długości do 1 000 000 znaków.'
    else if (gallery && (gallery.length < 1 || gallery.length > 100 || gallery.some((url) => url.length > 1024))) {
      documentationError = 'Galeria musi zawierać od 1 do 100 zdjęć. Adres każdego zdjęcia może mieć do 1024 znaków.'
    }

    const changes: NonNullable<MarketplaceListingUpdate['emag']> = { version: documentation.version }
    if (title !== undefined && title !== documentation.title) changes.title = title
    if (description !== undefined && description !== documentation.description) changes.description = description
    if (gallery) changes.gallery = gallery
    if (parameters.length > 0) changes.parameters = parameters
    if (Object.keys(changes).length > 1) input.emag = changes
  }
  const hasChanges = Object.keys(input).length > 0
  const invalidPrice = priceDraft !== undefined && !(Number(grossPrice) > 0)
  const canSave = hasChanges && !invalidPrice && !documentationError

  return (
    <Dialog open onOpenChange={(open, event) => {
      if (open) return
      if (save.isPending) event.cancel()
      else onClose()
    }}>
      <DialogContent className="flex max-h-[92dvh] min-w-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(70rem,calc(100%_-_3rem))]" showCloseButton={!save.isPending}>
        <DialogHeader className="shrink-0 border-b p-5 pr-12">
          <DialogTitle>Edytuj ofertę</DialogTitle>
          <DialogDescription>eMAG · {listing.integration.name}</DialogDescription>
        </DialogHeader>
        {options.isPending && <p role="status" className="flex items-center justify-center gap-2 p-8"><Spinner /> Pobieramy dane oferty…</p>}
        {options.error && (
          <div className="space-y-3 p-5">
            <p role="alert" className="text-sm text-destructive">{options.error.message}</p>
            <Button type="button" variant="outline" disabled={options.isFetching} onClick={() => { void options.refetch() }}>Ponów pobieranie</Button>
          </div>
        )}
        {data && !options.error && (
          <form className="flex min-h-0 flex-col" onSubmit={(event) => {
            event.preventDefault()
            if (!save.isPending && canSave) save.mutate(input)
          }}>
            <fieldset disabled={save.isPending} className="min-h-0 space-y-4 overflow-y-auto p-5">
              {data.warnings.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-amber-500/30 p-3 text-sm text-muted-foreground">
                  {data.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {documentation && (
                  <div className="space-y-2 sm:col-span-2">
                    <label htmlFor="emag-listing-title" className="font-medium">Tytuł produktu</label>
                    <Input id="emag-listing-title" value={titleDraft ?? documentation.title} maxLength={255}
                      required={titleDraft !== undefined} onChange={(event) => setTitleDraft(event.target.value)} />
                  </div>
                )}
                {data.price && (
                  <div className="space-y-2">
                    <label htmlFor="emag-listing-price" className="font-medium">Cena brutto ({data.price.currency})</label>
                    <Input id="emag-listing-price" value={priceDraft ?? data.price.amount.replace('.', ',')}
                      inputMode="decimal" pattern={grossPricePattern} aria-invalid={invalidPrice} required={priceDraft !== undefined}
                      onChange={(event) => setPriceDraft(event.target.value)} />
                    {invalidPrice && <p className="text-sm text-destructive">Podaj dodatnią cenę brutto.</p>}
                  </div>
                )}
                {currentQuantity !== null && (
                  <div className="space-y-2">
                    <label htmlFor="emag-listing-quantity" className="font-medium">Stan magazynowy</label>
                    <Input id="emag-listing-quantity" value={quantityDraft ?? currentQuantity}
                      type="number" min={0} max={maxStock} step={1} required onChange={(event) => setQuantityDraft(event.target.value)} />
                  </div>
                )}
              </div>
              {documentation && (
                <>
                  <TemplateFieldEditor id="emag-listing-description" label="Opis produktu" richText allowImages
                    placeholders={noPlaceholders} disabled={save.isPending}
                    value={descriptionDraft ?? documentation.description} onChange={setDescriptionDraft} />
                  {documentation.images && (
                    <EmagListingGalleryEditor images={galleryDraft ?? documentation.images} onChange={setGalleryDraft} />
                  )}
                  {documentation.canLoadParameters && (
                    <div className="space-y-2">
                      {features.isFetching && (
                        <p role="status" className="flex items-center gap-2 text-sm"><Spinner /> Pobieramy parametry kategorii…</p>
                      )}
                      {features.error && (
                        <>
                          <p role="alert" className="text-sm text-destructive">{features.error.message}</p>
                          <Button type="button" variant="outline" disabled={features.isFetching}
                            onClick={() => { void features.refetch() }}>Ponów pobieranie parametrów</Button>
                        </>
                      )}
                      {features.data && !editingFeatures && (
                        <p role="alert" className="text-sm text-destructive">Oferta zmieniła się w eMAG. Otwórz edytor ponownie, aby zmienić parametry.</p>
                      )}
                      {editingFeatures?.warnings.map((warning) => <p key={warning} className="text-sm text-muted-foreground">{warning}</p>)}
                      {editingFeatures && !features.isFetching && (editingFeatures.parameters.length > 0 ? (
                        <EmagListingParametersEditor fields={editingFeatures.parameters} category={editingFeatures.categoryName}
                          drafts={parameterDrafts} disabled={save.isPending} onChange={(key, values) => setParameterDrafts((current) => {
                            const next = { ...current }
                            if (values) next[key] = values
                            else delete next[key]
                            return next
                          })} />
                      ) : <p className="text-sm text-muted-foreground">eMAG nie udostępnił parametrów tej kategorii.</p>)}
                    </div>
                  )}
                </>
              )}
            </fieldset>
            <div className="shrink-0 space-y-2 border-t p-4">
              <FormActions isPending={save.isPending} onCancel={onClose} submitDisabled={!canSave}
                error={documentationError ?? save.error?.message}
                showSubmit={Boolean(documentation) || data.price !== null || currentQuantity !== null} />
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
