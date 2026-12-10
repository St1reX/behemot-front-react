import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { FormActions } from '@/components/common/FormActions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { TemplateFieldEditor } from '@/pages/product-listing-templates/components/TemplateFieldEditor'
import type { ListingPlaceholder } from '@/types/product-listing-templates/productListingTemplate.types'
import type { ErliListingEditOptions, MarketplaceListingDetails, MarketplaceListingParameterValue, MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'
import { MarketplaceListingDescriptionEditor } from '../MarketplaceListingDescriptionEditor'
import { ProductImage } from '../ProductImage'
import { ErliListingParametersEditor, getErliParameterChanges } from './ErliListingParametersEditor'

const fieldLabels = {
  title: 'Nazwa oferty',
  reference: 'Sygnatura (SKU)',
  grossPrice: 'Cena brutto',
  quantity: 'Stan magazynowy',
  description: 'Opis oferty',
  gallery: 'Galeria zdjęć',
  parameters: 'Parametry kategorii',
}
const noPlaceholders: ListingPlaceholder[] = []

export function ErliListingEditorDialog({ listing, onClose, onSaved }: {
  listing: ProductExternalListing
  onClose: () => void
  onSaved: (details: MarketplaceListingDetails) => void | Promise<void>
}) {
  const { integrationId, id } = listing
  const options = useQuery({
    queryKey: ['marketplace-listing-edit-options', integrationId, id],
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditOptions<ErliListingEditOptions>(integrationId, id, signal),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
  const save = useMutation({
    mutationFn: (input: MarketplaceListingUpdate) => marketplaceOffersApiClient.updateListing(integrationId, id, input),
    onSuccess: onSaved,
    retry: false,
  })
  const [fields, setFields] = useState<{ title?: string; reference?: string; grossPrice?: string; quantity?: string }>({})
  const [description, setDescription] = useState<ErliListingEditOptions['description']>()
  const [gallery, setGallery] = useState<ErliListingEditOptions['images']>()
  const [imageUrl, setImageUrl] = useState('')
  const [imageError, setImageError] = useState<string>()
  const [parameterDrafts, setParameterDrafts] = useState<Record<string, MarketplaceListingParameterValue | null>>({})

  const data = options.data
  const images = gallery ?? data?.images ?? []
  const isLocked = (field: ErliListingEditOptions['lockedFields'][number]) => Boolean(data?.lockedFields.includes(field))
  const updateField = (field: keyof typeof fields, value: string) => setFields((current) => ({ ...current, [field]: value }))
  const input: MarketplaceListingUpdate = {}
  let descriptionError: string | undefined
  let parameterError: string | undefined
  if (data) {
    const price = fields.grossPrice?.trim().replace(',', '.')
    if (fields.title !== undefined && fields.title.trim() !== data.title) input.title = fields.title.trim()
    if (fields.reference !== undefined && fields.reference.trim() !== data.reference) input.reference = fields.reference.trim()
    if (price !== undefined && (data.price === null || Number(price) !== Number(data.price.amount))) input.grossPrice = price
    if (fields.quantity !== undefined && Number(fields.quantity) !== data.quantity) input.quantity = Number(fields.quantity)
    const changedDescription = description !== undefined && JSON.stringify(description) !== JSON.stringify(data.description)
    const urls = images.map(({ url }) => url)
    const changedGallery = gallery !== undefined && JSON.stringify(urls) !== JSON.stringify(data.images.map(({ url }) => url))
    const categoryParameters = data.categoryParameters
    const changes = categoryParameters ? getErliParameterChanges(categoryParameters.fields, parameterDrafts) : []
    if (changedDescription || changedGallery || changes.length > 0) {
      input.erli = {
        description: changedDescription ? description : undefined,
        gallery: changedGallery ? { version: data.galleryVersion, urls } : undefined,
        parameters: categoryParameters && changes.length > 0
          ? { categoryId: categoryParameters.category.id, version: categoryParameters.version, changes } : undefined,
      }
    }
    for (const { id, value } of changes) {
      const field = categoryParameters?.fields.find((parameter) => parameter.id === id)
      if (!field) continue
      if (!value && !field.clearable) parameterError = `Uzupełnij parametr „${field.name}”.`
      else if (value && 'rangeValue' in value && (!value.rangeValue.from || !value.rangeValue.to)) {
        parameterError = `Podaj obie granice parametru „${field.name}”.`
      } else if (value && ('values' in value ? value.values.length : 'valuesIds' in value ? value.valuesIds.length : 1)
        > field.restrictions.allowedNumberOfValues) {
        parameterError = `Parametr „${field.name}” przyjmuje maksymalnie ${field.restrictions.allowedNumberOfValues} wartości.`
      }
      if (parameterError) break
    }
    if (changedDescription && Array.isArray(description) && Array.isArray(data.description)) {
      const originalDescription = data.description
      const descriptionItems = description.flatMap(({ items }) => items)
      const originalImageUrls = new Set(originalDescription.flatMap(({ items }) =>
        items.flatMap((item) => item.type === 'IMAGE' ? [item.url] : [])))
      if (descriptionItems.some((item) => item.type === 'TEXT' ? !item.content.trim() : !item.url)) {
        descriptionError = 'Uzupełnij lub usuń puste elementy opisu.'
      } else if (descriptionItems.some((item) => item.type === 'IMAGE' && !urls.includes(item.url) && !originalImageUrls.has(item.url))) {
        descriptionError = 'Wybierz w opisie zdjęcie dostępne w galerii.'
      }
    }
  }
  const hasChanges = Object.keys(input).length > 0
  const validationError = descriptionError ?? parameterError

  function addImage() {
    const url = imageUrl.trim()
    if (url.length > 2048 || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
      setImageError('Podaj publiczny adres zdjęcia zaczynający się od https:// lub http://.')
      return
    }
    if (images.some((image) => image.url === url)) {
      setImageError('Zdjęcie jest już w galerii.')
      return
    }
    setGallery([...images, { url, previewUrl: url }])
    setImageUrl('')
    setImageError(undefined)
  }

  return (
    <Dialog open onOpenChange={(open, event) => {
      if (open) return
      if (save.isPending) event.cancel()
      else onClose()
    }}>
      <DialogContent className="flex max-h-[92dvh] min-w-0 flex-col gap-0 overflow-hidden p-0 font-sans sm:max-w-[min(70rem,calc(100%_-_3rem))]" showCloseButton={!save.isPending}>
        <DialogHeader className="shrink-0 border-b p-5 pr-12">
          <DialogTitle>Edytuj ofertę</DialogTitle>
          <DialogDescription>ERLI · {listing.integration.name}</DialogDescription>
        </DialogHeader>
        {options.isPending && <p role="status" className="flex items-center justify-center gap-2 p-8"><Spinner /> Pobieramy dane oferty…</p>}
        {options.error && (
          <div className="space-y-3 p-5">
            <p role="alert" className="text-sm text-destructive">{options.error.message}</p>
            <Button type="button" variant="outline" disabled={options.isFetching} onClick={() => { void options.refetch() }}>Ponów pobieranie</Button>
          </div>
        )}
        {data?.archived && <p className="p-5 text-sm text-muted-foreground">Oferta jest zarchiwizowana w ERLI.</p>}
        {data && !data.archived && (
          <form className="flex min-h-0 min-w-0 flex-col" onSubmit={(event) => {
            event.preventDefault()
            if (!save.isPending && hasChanges && !validationError) save.mutate(input)
          }}>
            <fieldset disabled={save.isPending} className="min-h-0 min-w-0 space-y-5 overflow-y-auto overscroll-contain p-5">
              {data.lockedFields.length > 0 && (
                <p className="rounded-lg border border-amber-500/30 p-3 text-sm text-muted-foreground">
                  Pola zamrożone w ERLI: {data.lockedFields.map((field) => fieldLabels[field]).join(', ')}.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="erli-listing-title" className="font-medium">{fieldLabels.title}</label>
                  <Input id="erli-listing-title" value={fields.title ?? data.title} maxLength={128}
                    disabled={isLocked('title')} required onChange={(event) => updateField('title', event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="erli-listing-reference" className="font-medium">{fieldLabels.reference}</label>
                  <Input id="erli-listing-reference" value={fields.reference ?? data.reference} maxLength={100}
                    disabled={isLocked('reference')} onChange={(event) => updateField('reference', event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="erli-listing-price" className="font-medium">{fieldLabels.grossPrice} {data.price?.currency && '(' + data.price.currency + ')'}</label>
                  <Input id="erli-listing-price" value={fields.grossPrice ?? data.price?.amount.replace('.', ',') ?? ''}
                    inputMode="decimal" pattern="[0-9]{1,10}([.,][0-9]{1,2})?" disabled={isLocked('grossPrice')} required={fields.grossPrice !== undefined}
                    onChange={(event) => updateField('grossPrice', event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="erli-listing-quantity" className="font-medium">{fieldLabels.quantity}</label>
                  <Input id="erli-listing-quantity" value={fields.quantity ?? data.quantity} type="number" min={0} step={1} max={2147483647}
                    disabled={isLocked('quantity')} required onChange={(event) => updateField('quantity', event.target.value)} />
                </div>
              </div>

              {!isLocked('description') && (
                typeof data.description === 'string' ? (
                  <TemplateFieldEditor id="erli-listing-description" label={fieldLabels.description} richText allowImages format="erli"
                    placeholders={noPlaceholders} disabled={save.isPending} onChange={setDescription}
                    value={typeof description === 'string' ? description : data.description} />
                ) : (
                  <MarketplaceListingDescriptionEditor initial={data.description} images={images.map((image) => ({ ...image, id: image.url }))}
                    disabled={save.isPending} onChange={setDescription} format="erli" />
                )
              )}

              {data.categoryParameters && (
                <ErliListingParametersEditor options={data.categoryParameters} changes={parameterDrafts} disabled={save.isPending}
                  onChange={(id, value) => setParameterDrafts((current) => {
                    if (value !== undefined) return { ...current, [id]: value }
                    const next = { ...current }
                    delete next[id]
                    return next
                  })} />
              )}
              {data.parameterWarning && (
                <section className="space-y-2 border-t pt-4">
                  <h3 className="font-semibold">{fieldLabels.parameters}</h3>
                  <p role="status" className="text-sm text-muted-foreground">{data.parameterWarning}</p>
                </section>
              )}

              <section className="space-y-3 border-t pt-4">
                <h3 className="font-semibold">{fieldLabels.gallery}</h3>
                {images.length > 0 && (
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {images.map((image, index) => (
                      <li key={image.url} className="space-y-2 rounded-lg border p-2">
                        <ProductImage src={image.previewUrl} alt={'Zdjęcie oferty ' + (index + 1)} className="aspect-square" lazy />
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" size="sm" variant={index === 0 ? 'secondary' : 'outline'} disabled={isLocked('gallery') || index === 0}
                            onClick={() => setGallery([image, ...images.filter(({ url }) => url !== image.url)])}>
                            {index === 0 ? 'Główne' : 'Ustaw jako główne'}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" disabled={isLocked('gallery')} aria-label={'Usuń zdjęcie ' + (index + 1)}
                            onClick={() => setGallery(images.filter(({ url }) => url !== image.url))}>Usuń</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {!isLocked('gallery') && (
                  <div className="space-y-1.5">
                    <label htmlFor="erli-listing-image" className="font-medium">Publiczny adres zdjęcia</label>
                    <div className="flex flex-wrap gap-2">
                      <Input id="erli-listing-image" type="text" inputMode="url" maxLength={2048} value={imageUrl} className="min-w-40 flex-1"
                        aria-invalid={Boolean(imageError)} aria-describedby={imageError ? 'erli-listing-image-error' : undefined}
                        onChange={(event) => { setImageUrl(event.target.value); setImageError(undefined) }}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return
                          event.preventDefault()
                          if (imageUrl.trim() && images.length < 100) addImage()
                        }} />
                      <Button type="button" variant="outline" disabled={!imageUrl.trim() || images.length >= 100} onClick={addImage}>Dodaj zdjęcie</Button>
                    </div>
                    {imageError && <p role="alert" id="erli-listing-image-error" className="text-sm text-destructive">{imageError}</p>}
                  </div>
                )}
              </section>
            </fieldset>
            <div className="shrink-0 space-y-2 border-t p-4">
              <FormActions onCancel={onClose} isPending={save.isPending} pendingLabel="Czekamy na potwierdzenie ERLI…"
                submitDisabled={!hasChanges || Boolean(validationError)}
                error={validationError ?? save.error?.message} />
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
