import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FormActions } from '@/components/common/FormActions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Spinner } from '@/components/ui/spinner'
import type { AllegroListingEditOptions, AllegroParameterChange, MarketplaceListingDetails, MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'
import { MarketplaceListingDescriptionEditor } from '../MarketplaceListingDescriptionEditor'
import { AllegroListingParametersEditor } from './AllegroListingParametersEditor'
import { normalizeAllegroParameter } from './allegroListingParameter.utils'
import { ProductImage } from '../ProductImage'

export function AllegroListingEditorDialog({ listing, onClose, onSaved }: {
  listing: ProductExternalListing
  onClose: () => void
  onSaved: (details: MarketplaceListingDetails) => void | Promise<void>
}) {
  const { integrationId, id } = listing
  const queryClient = useQueryClient()
  const optionsKey = ['marketplace-listing-edit-options', integrationId, id]
  const options = useQuery({
    queryKey: optionsKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditOptions<AllegroListingEditOptions>(integrationId, id, signal),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
  const [fields, setFields] = useState<{ title?: string; reference?: string; grossPrice?: string; quantity?: string }>({})
  const [description, setDescription] = useState<MarketplaceListingDetails['description']>()
  const [parameterChanges, setParameterChanges] = useState<Record<string, AllegroParameterChange>>({})
  const [selectedCover, setSelectedCover] = useState<string>()
  const [deletingImage, setDeletingImage] = useState<string>()
  const [imageFile, setImageFile] = useState<File | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const [parameterSearch, setParameterSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>()

  const save = useMutation({
    mutationFn: (input: MarketplaceListingUpdate) => marketplaceOffersApiClient.updateListing(integrationId, id, input),
    onSuccess: onSaved,
    retry: false,
  })
  const imageChange = useMutation({
    mutationFn: async (change: { file: File } | { imageId: string }) => 'file' in change
      ? marketplaceOffersApiClient.addListingImage(integrationId, id, change.file)
      : marketplaceOffersApiClient.deleteListingImage(integrationId, id, change.imageId),
    onSuccess: (images, change) => {
      if (images) {
        queryClient.setQueryData<AllegroListingEditOptions>(optionsKey, (previous) => previous && { ...previous, ...images })
        setImageFile(null)
        if (imageInput.current) imageInput.current.value = ''
      } else if ('imageId' in change) {
        queryClient.setQueryData<AllegroListingEditOptions>(optionsKey, (previous) => {
          if (!previous) return previous
          const images = previous.images.filter((image) => image.id !== change.imageId)
          return { ...previous, images, coverImageId: images[0]?.id ?? null }
        })
        setSelectedCover((current) => current === change.imageId ? undefined : current)
        setDeletingImage(undefined)
      }
    },
    retry: false,
  })
  const data = options.data
  const pending = save.isPending || imageChange.isPending
  const coverImageId = selectedCover ?? data?.coverImageId
  const categoryId = selectedCategory ?? data?.category.id
  const categoryChanged = categoryId !== data?.category.id
  const descriptionChanged = description !== undefined && JSON.stringify(description) !== JSON.stringify(data?.description)
  const incompleteDescription = descriptionChanged && description.some(({ items }) =>
    items.some((item) => item.type === 'TEXT' ? !item.content.trim() : !item.url))
  const input: MarketplaceListingUpdate = {}
  const changes = Object.values(parameterChanges).map((change) => ({ ...change, value: normalizeAllegroParameter(change.value) }))
  if (data) {
    if (fields.title !== undefined && fields.title.trim() !== data.title) input.title = fields.title.trim()
    if (fields.reference !== undefined && fields.reference.trim() !== data.reference) input.reference = fields.reference.trim()
    if (fields.grossPrice !== undefined && data.price && Number(fields.grossPrice.replace(',', '.')) !== Number(data.price.amount)) {
      input.grossPrice = fields.grossPrice.trim().replace(',', '.')
    }
    if (fields.quantity !== undefined && data.quantity !== null && Number(fields.quantity) !== data.quantity) input.quantity = Number(fields.quantity)
    if (selectedCover && selectedCover !== data.coverImageId) input.coverImageId = selectedCover
    if (descriptionChanged || changes.length || categoryChanged) {
      input.allegro = {
        categoryId: categoryChanged ? categoryId : undefined,
        description: descriptionChanged ? description : undefined,
        parameters: changes.length ? changes : undefined,
        parametersCategoryId: changes.length ? data.category.id : undefined,
      }
    }
  }
  const hasChanges = Object.keys(input).length > 0
  const updateField = (field: keyof typeof fields, value: string) => setFields((current) => ({ ...current, [field]: value }))

  return (
    <Dialog open onOpenChange={(open, event) => {
      if (open) return
      if (pending) event.cancel()
      else onClose()
    }}>
      <DialogContent className="flex max-h-[92dvh] min-w-0 flex-col gap-0 overflow-hidden p-0 font-sans sm:max-w-[min(70rem,calc(100%_-_3rem))]" showCloseButton={!pending}>
        <DialogHeader className="shrink-0 border-b p-5 pr-12">
          <DialogTitle>Edytuj ofertę</DialogTitle>
          <DialogDescription>Allegro · {listing.integration.name}</DialogDescription>
        </DialogHeader>
        {options.isPending && <p role="status" className="flex items-center justify-center gap-2 p-8"><Spinner /> Pobieramy dane oferty…</p>}
        {options.error && (
          <div className="space-y-3 p-5">
            <p role="alert" className="text-sm text-destructive">{options.error.message}</p>
            <Button type="button" variant="outline" disabled={options.isFetching} onClick={() => { void options.refetch() }}>Ponów pobieranie</Button>
          </div>
        )}
        {data && (
          <form className="flex min-h-0 min-w-0 flex-col" onSubmit={(event) => {
            event.preventDefault()
            if (!pending && hasChanges && !incompleteDescription) save.mutate(input)
          }}>
            <fieldset disabled={pending} className="min-h-0 min-w-0 space-y-5 overflow-y-auto overscroll-contain p-5">
              {data.warnings.length > 0 && (
                <ul role="status" className="space-y-1 rounded-lg border border-amber-500/30 p-3 text-sm text-muted-foreground">
                  {data.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="allegro-listing-title" className="font-medium">Nazwa oferty</label>
                  <Input id="allegro-listing-title" value={fields.title ?? data.title} minLength={12} maxLength={75}
                    onChange={(event) => updateField('title', event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="allegro-listing-reference" className="font-medium">Sygnatura (SKU)</label>
                  <Input id="allegro-listing-reference" value={fields.reference ?? data.reference} maxLength={100}
                    onChange={(event) => updateField('reference', event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  {data.categoryOptions.length > 0 ? (
                    <>
                      <label className="font-medium" htmlFor="allegro-listing-category">Kategoria</label>
                      <SearchableSelect id="allegro-listing-category" label="Kategoria" placeholder="Wybierz kategorię"
                        value={categoryId ?? data.category.id} disabled={pending || changes.length > 0}
                        options={[data.category, ...data.categoryOptions].map(({ id, name }) => ({ id, label: name ?? id }))}
                        onChange={setSelectedCategory} />
                    </>
                  ) : (
                    <>
                      <p className="font-medium">Kategoria</p>
                      <p className="text-sm text-muted-foreground">{data.category.name ?? data.category.id}</p>
                    </>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="allegro-listing-price" className="font-medium">Cena brutto {data.price && '(' + data.price.currency + ')'}</label>
                  <Input id="allegro-listing-price" value={fields.grossPrice ?? data.price?.amount.replace('.', ',') ?? ''}
                    inputMode="decimal" pattern="[0-9]{1,10}([.,][0-9]{1,2})?" disabled={!data.price} required={Boolean(data.price)}
                    onChange={(event) => updateField('grossPrice', event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="allegro-listing-quantity" className="font-medium">Stan magazynowy</label>
                  <Input id="allegro-listing-quantity" value={fields.quantity ?? data.quantity ?? ''} disabled={data.quantity === null}
                    type="number" min={0} step={1} max={2147483647} required={data.quantity !== null}
                    onChange={(event) => updateField('quantity', event.target.value)} />
                </div>
              </div>

              <MarketplaceListingDescriptionEditor initial={data.description} images={data.images} disabled={pending} onChange={setDescription} format="allegro" />

              {categoryChanged && <p className="text-sm text-muted-foreground">Po zapisaniu kategorii otwórz edytor, aby uzupełnić jej parametry.</p>}
              {!categoryChanged && data.parameterGroups.some(({ parameters }) => parameters.length > 0) && (
                <AllegroListingParametersEditor groups={data.parameterGroups} changes={parameterChanges} disabled={pending}
                  searchValue={parameterSearch} onSearchChange={setParameterSearch}
                  onChange={(key, change) => setParameterChanges((current) => {
                    if (change) return { ...current, [key]: change }
                    const next = { ...current }
                    delete next[key]
                    return next
                  })} />
              )}

              <section className="space-y-3 border-t pt-4">
                <h3 className="font-semibold">Zdjęcia oferty</h3>
                <p className="text-xs text-muted-foreground">Dodawanie i usuwanie od razu aktualizuje galerię. Zdjęcie główne zmienisz przy zapisie.</p>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {data.images.map((image, index) => (
                    <li key={image.id} className="space-y-2 rounded-lg border p-2">
                      <ProductImage src={image.url} alt={'Zdjęcie oferty ' + (index + 1)} className="aspect-square" lazy />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant={coverImageId === image.id ? 'secondary' : 'outline'}
                          aria-pressed={coverImageId === image.id} onClick={() => setSelectedCover(image.id)}>
                          {coverImageId === image.id ? 'Główne' : 'Ustaw jako główne'}
                        </Button>
                        <Button type="button" size="sm" variant="ghost" aria-label={'Usuń zdjęcie ' + (index + 1)} onClick={() => {
                          imageChange.reset()
                          setDeletingImage(image.id)
                        }}>Usuń</Button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="allegro-listing-image">Nowe zdjęcie</label>
                    <Input id="allegro-listing-image" ref={imageInput} type="file" accept="image/jpeg,image/png" disabled={data.images.length >= 16}
                      onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} />
                  </div>
                  <Button type="button" variant="outline" disabled={!imageFile || data.images.length >= 16}
                    onClick={() => { if (imageFile) imageChange.mutate({ file: imageFile }) }}>Dodaj zdjęcie</Button>
                </div>
                {imageChange.error && !deletingImage && <p role="alert" className="text-sm text-destructive">{imageChange.error.message}</p>}
              </section>
            </fieldset>
            <div className="shrink-0 space-y-2 border-t p-4">
              <FormActions onCancel={onClose} isPending={pending} submitDisabled={!hasChanges || incompleteDescription}
                error={save.error?.message ?? (incompleteDescription ? 'Uzupełnij lub usuń puste elementy opisu.' : undefined)} />
            </div>
          </form>
        )}
        <ConfirmDialog open={Boolean(deletingImage)} title="Usuń zdjęcie" description="Zdjęcie zostanie usunięte z galerii oferty Allegro."
          variant="destructive" confirmLabel="Usuń zdjęcie" isPending={imageChange.isPending} error={imageChange.error?.message}
          onOpenChange={(open) => { if (!open) { setDeletingImage(undefined); imageChange.reset() } }}
          onConfirm={() => { if (deletingImage) imageChange.mutate({ imageId: deletingImage }) }} />
      </DialogContent>
    </Dialog>
  )
}

