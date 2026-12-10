import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { FormActions } from '@/components/common/FormActions'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Spinner } from '@/components/ui/spinner'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { TemplateFieldEditor } from '@/pages/product-listing-templates/components/TemplateFieldEditor'
import '@/pages/product-listing-templates/listing-template.css'
import type { MarketplaceListingDetails, MarketplaceListingEditOptions, MarketplaceListingUpdate } from '@/types/marketplaceIntegrations/offers/offers.types'
import type { ProductExternalListing } from '@/types/products/product.types'
import type { ListingPlaceholder } from '@/types/product-listing-templates/productListingTemplate.types'
import { ProductImage } from '../ProductImage'

const noPlaceholders: ListingPlaceholder[] = []
const editQueryOptions = { gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false } as const
const contentFields = [
  { name: 'title', label: 'Nazwa oferty', maxLength: 128 },
  { name: 'reference', label: 'Sygnatura (SKU)', maxLength: 64 },
  { name: 'ean', label: 'EAN', maxLength: 13, pattern: '[0-9]{0,13}' },
] as const
const descriptionFields = [
  { name: 'summary', label: 'Krótki opis' },
  { name: 'description', label: 'Pełny opis' },
] as const
type OfferTextField = typeof contentFields[number]['name'] | typeof descriptionFields[number]['name'] | 'grossPrice' | 'quantity'

export function PrestashopListingEditorDialog({ listing, onClose, onSaved }: {
  listing: ProductExternalListing
  onClose: () => void
  onSaved: (details: MarketplaceListingDetails) => void | Promise<void>
}) {
  const queryClient = useQueryClient()
  const [selectedCategory, setSelectedCategory] = useState<string>()
  const [selectedFeatures, setSelectedFeatures] = useState<Record<string, string>>({})
  const [values, setValues] = useState<Partial<Record<OfferTextField, string>>>({})
  const [selectedCover, setSelectedCover] = useState<string>()
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [deletingImage, setDeletingImage] = useState<string | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const optionsKey = ['marketplace-listing-edit-options', listing.integrationId, listing.id]
  const options = useQuery({
    queryKey: optionsKey,
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditOptions(listing.integrationId, listing.id, signal),
    ...editQueryOptions,
  })
  const data = options.data
  const languageId = data?.languageId ?? undefined
  const categories = useQuery({
    queryKey: [...optionsKey, 'categories', languageId],
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditCategories(listing.integrationId, listing.id, languageId, signal),
    enabled: Boolean(data),
    ...editQueryOptions,
  })
  const features = useQuery({
    queryKey: [...optionsKey, 'features'],
    queryFn: ({ signal }) => marketplaceOffersApiClient.getListingEditFeatures(listing.integrationId, listing.id, signal),
    ...editQueryOptions,
  })
  const save = useMutation({
    mutationFn: (input: MarketplaceListingUpdate) => marketplaceOffersApiClient.updateListing(listing.integrationId, listing.id, input),
    onSuccess: onSaved,
    retry: false,
  })
  const imageChange = useMutation({
    mutationFn: async (change: { file: File } | { imageId: string }) => 'file' in change
      ? marketplaceOffersApiClient.addListingImage(listing.integrationId, listing.id, change.file)
      : marketplaceOffersApiClient.deleteListingImage(listing.integrationId, listing.id, change.imageId),
    onSuccess: (images, change) => {
      if (images) {
        queryClient.setQueryData<MarketplaceListingEditOptions>(optionsKey, (previous) => previous ? { ...previous, ...images } : previous)
        setImageFile(null)
        if (imageInput.current) imageInput.current.value = ''
      } else if ('imageId' in change) {
        queryClient.setQueryData<MarketplaceListingEditOptions>(optionsKey, (previous) => previous && {
          ...previous,
          images: previous.images.filter(({ id }) => id !== change.imageId),
          coverImageId: previous.coverImageId === change.imageId ? null : previous.coverImageId,
        })
        setSelectedCover((current) => current === change.imageId ? undefined : current)
        setDeletingImage(null)
        void queryClient.invalidateQueries({ queryKey: optionsKey, exact: true })
      }
    },
    retry: false,
  })
  const isPending = save.isPending || imageChange.isPending
  const categoryOptions = categories.data ?? []
  const unavailableFeatures = features.data?.unavailableFeatures ?? []
  const featureWarnings = features.data?.warnings ?? []
  const categoryId = selectedCategory ?? data?.categoryId ?? ''
  const featureValues = Object.fromEntries((features.data?.features ?? []).flatMap(({ id, valueIds }) => {
    const value = selectedFeatures[id]
    if (value === undefined || (value ? valueIds.length === 1 && valueIds[0] === value : valueIds.length === 0)) return []
    return [[id, value ? [value] : []] as const]
  }))
  const changedCategory = categoryId !== '' && categoryId !== data?.categoryId
  const changedFeatures = Object.keys(featureValues).length > 0
  const input: MarketplaceListingUpdate = {
    ...(changedCategory ? { categoryId } : {}),
    ...(changedFeatures ? { featureValues } : {}),
  }
  const coverImageId = selectedCover ?? data?.coverImageId
  if (selectedCover !== undefined && selectedCover !== data?.coverImageId) input.coverImageId = selectedCover
  if (data) {
    for (const { name } of [...contentFields, ...descriptionFields]) {
      const value = values[name]
      if (value !== undefined && value !== data[name]) input[name] = value
    }
    const grossPrice = values.grossPrice?.trim().replace(',', '.')
    if (grossPrice !== undefined && grossPrice !== data.grossPrice) input.grossPrice = grossPrice
    if (values.quantity !== undefined && data.quantity !== null && Number(values.quantity) !== data.quantity) input.quantity = Number(values.quantity)
  }
  const hasChanges = Object.keys(input).length > 0
  const updateValue = (name: OfferTextField, value: string) => setValues((previous) => ({ ...previous, [name]: value }))

  return (
    <Dialog open onOpenChange={(open, event) => {
      if (open) return
      if (isPending) event.cancel()
      else onClose()
    }}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 font-sans sm:max-w-[min(70rem,calc(100%_-_3rem))]" showCloseButton={!isPending}>
        <DialogHeader className="shrink-0 border-b p-5 pr-12">
          <DialogTitle>Edytuj ofertę</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {MARKETPLACE_INTEGRATION_CHANNEL_LABELS[listing.channel]} · {listing.integration.name}
          </DialogDescription>
        </DialogHeader>
        {options.isPending && (
          <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 px-5 py-8 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
              <Spinner aria-hidden="true" className="size-5" />
            </span>
            <p className="text-sm font-medium">Pobieramy dane oferty…</p>
          </div>
        )}
        {options.error && (
          <div className="space-y-3 p-5">
            <p role="alert" className="text-destructive">{options.error.message}</p>
            <Button type="button" variant="outline" disabled={options.isFetching} onClick={() => { void options.refetch() }}>Ponów pobieranie</Button>
          </div>
        )}
        {data && (
          <form className="flex min-h-0 flex-col" onSubmit={(event) => {
            event.preventDefault()
            if (!isPending && hasChanges) save.mutate(input)
          }}>
            <fieldset disabled={isPending} className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-5">
              {data.warnings.length > 0 && (
                <ul role="status" className="space-y-1 rounded-lg border border-amber-500/30 p-3 text-sm text-muted-foreground">
                  {data.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {contentFields.map((field) => (
                  <div key={field.name} className={field.name === 'title' ? 'space-y-1.5 sm:col-span-2' : 'space-y-1.5'}>
                    <label className="font-medium" htmlFor={`listing-${field.name}`}>{field.label}</label>
                    <Input id={`listing-${field.name}`} value={values[field.name] ?? data[field.name]}
                      maxLength={field.maxLength} required={field.name === 'title'}
                      pattern={'pattern' in field ? field.pattern : undefined}
                      inputMode={field.name === 'ean' ? 'numeric' : undefined}
                      onChange={(event) => updateValue(field.name, event.target.value)} />
                  </div>
                ))}
                <div className="space-y-1.5">
                  <label className="font-medium" htmlFor="listing-gross-price">Cena brutto</label>
                  <Input id="listing-gross-price" inputMode="decimal" pattern="[0-9]{1,10}([.,][0-9]{1,2})?"
                    required value={values.grossPrice ?? data.grossPrice.replace('.', ',')} onChange={(event) => updateValue('grossPrice', event.target.value)} />
                  <p className="text-xs text-muted-foreground">
                    Podaj kwotę z VAT 23% w walucie sklepu.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="font-medium" htmlFor="listing-quantity">Stan magazynowy</label>
                  <Input id="listing-quantity" type="number" min={-2147483648} max={2147483647} step={1} required={data.quantity !== null}
                    disabled={data.quantity === null} value={values.quantity ?? data.quantity ?? ''}
                    onChange={(event) => updateValue('quantity', event.target.value)} />
                  {data.quantity === null && <p className="text-xs text-muted-foreground">
                    Sklep nie udostępnił stanu tej oferty.
                  </p>}
                </div>
              </div>
              <div className="grid items-start gap-4 lg:grid-cols-2">
                {descriptionFields.map(({ name, label }) => (
                  <TemplateFieldEditor key={name} id={`listing-${name}`} label={label} richText allowImages
                    placeholders={noPlaceholders} disabled={isPending} value={values[name] ?? data[name]}
                    onChange={(value) => updateValue(name, value)} />
                ))}
              </div>
              <fieldset className="space-y-2 border-t pt-3">
                <legend className="pr-2 font-medium">Kategoria główna</legend>
                {categories.isFetching && !categories.data ? (
                  <p role="status" className="flex min-h-8 items-center gap-2 rounded-lg border bg-muted/40 px-2.5 py-1 text-sm text-muted-foreground">
                    <Spinner aria-hidden="true" className="shrink-0 text-primary" />
                    Pobieramy kategorie…
                  </p>
                ) : (
                  <SearchableSelect
                    label="Kategoria główna"
                    placeholder="Szukaj kategorii"
                    value={categoryId}
                    onChange={setSelectedCategory}
                    disabled={isPending || categoryOptions.length === 0}
                    options={categoryOptions.map(({ id, name }) => ({ id, label: name ?? `Kategoria #${id}` }))}
                  />
                )}
                {categories.error && !categories.isFetching && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p role="alert" className="text-sm text-destructive">Nie udało się pobrać kategorii.</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => { void categories.refetch() }}>Ponów pobieranie</Button>
                  </div>
                )}
                {categories.data && data.categoryId && !categoryOptions.some(({ id }) => id === data.categoryId) && !selectedCategory && (
                  <p className="text-xs text-muted-foreground">Obecna kategoria nie znajduje się na liście do wyboru.</p>
                )}
                {categories.data?.length === 0 && <p className="text-xs text-muted-foreground">Sklep nie zwrócił kategorii do wyboru.</p>}
              </fieldset>

              {features.isFetching && (
                <p role="status" className="flex min-h-8 items-center gap-2 rounded-lg border bg-muted/40 px-2.5 py-1 text-sm text-muted-foreground">
                  <Spinner aria-hidden="true" className="shrink-0 text-primary" />
                  Pobieramy marki i modele…
                </p>
              )}
              {((features.error && !features.isFetching) || featureWarnings.length > 0) && (
                <div className="space-y-2 border-t pt-3">
                  {features.error && !features.isFetching && <p role="alert" className="text-sm text-destructive">Nie udało się pobrać marek i modeli.</p>}
                  {featureWarnings.length > 0 && (
                    <ul role="status" className="space-y-1 text-sm text-muted-foreground">
                      {featureWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                    </ul>
                  )}
                  <Button type="button" size="sm" variant="outline" disabled={features.isFetching} onClick={() => { void features.refetch() }}>Ponów pobieranie</Button>
                </div>
              )}
              {features.data?.features.map((feature) => {
                const selected = selectedFeatures[feature.id]
                const value = selected ?? (feature.valueIds.length === 1 ? feature.valueIds[0] : '')
                const label = feature.name ?? `Cecha #${feature.id}`
                const options = feature.values.map(({ id, name }) => ({ id, label: name ?? `Wartość #${id}` }))
                const existing = feature.valueIds.map((id) => {
                  const option = options.find((option) => option.id === id)
                  if (option) return option.label
                  const fallback = `Wartość #${id}`
                  options.push({ id, label: fallback })
                  return fallback
                })
                return (
                  <fieldset key={feature.id} className="space-y-2 border-t pt-3">
                    <legend className="pr-2 font-medium">{label}</legend>
                    <SearchableSelect
                      value={value}
                      label={label}
                      placeholder={`Szukaj: ${label.toLocaleLowerCase('pl-PL')}`}
                      disabled={isPending || options.length === 0}
                      clearable={Boolean(value)}
                      options={options}
                      onChange={(nextValue) => setSelectedFeatures((previous) => ({ ...previous, [feature.id]: nextValue }))}
                    />
                    {selected === undefined && existing.length > 1 && (
                      <p className="text-xs text-muted-foreground">
                        Obecne wartości: {existing.join(', ')}. Wybierz jedną, aby je zastąpić.
                      </p>
                    )}
                    {options.length === 0 && <p className="text-xs text-muted-foreground">Sklep nie ma jeszcze wartości do wyboru.</p>}
                  </fieldset>
                )
              })}
              {unavailableFeatures.length > 0 && (
                <p className="text-sm text-muted-foreground">W sklepie brakuje tych cech lub ich nazwy się powtarzają: {unavailableFeatures.join(', ')}.</p>
              )}

              <section className="space-y-3 border-t pt-4" aria-labelledby="listing-images-heading">
                <div className="space-y-1">
                  <h3 id="listing-images-heading" className="font-semibold">Zdjęcia oferty</h3>
                  <p className="text-xs text-muted-foreground">Dodawanie i usuwanie od razu zmienia zdjęcia w sklepie. Zdjęcie główne zmienisz przy zapisie formularza.</p>
                </div>
                {data.images.length > 0 && (
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.images.map((image, index) => (
                      <li key={image.id} className="space-y-2 rounded-lg border p-2">
                        <ProductImage src={image.url} alt={`Zdjęcie oferty ${index + 1}`} className="aspect-square" lazy />
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" size="sm" variant={coverImageId === image.id ? 'secondary' : 'outline'}
                            aria-pressed={coverImageId === image.id} aria-label={`Zdjęcie główne, zdjęcie ${index + 1}`}
                            onClick={() => setSelectedCover(image.id)}>
                            {coverImageId === image.id ? 'Główne' : 'Ustaw jako główne'}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" aria-label={`Usuń zdjęcie ${index + 1}`} onClick={() => {
                            imageChange.reset()
                            setDeletingImage(image.id)
                          }}>Usuń</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <label className="text-xs text-muted-foreground" htmlFor="listing-image-file">Nowe zdjęcie JPG lub PNG, do 10 MB</label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input id="listing-image-file" className="w-full sm:w-auto" ref={imageInput} type="file" accept=".jpg,.jpeg,.png"
                    onChange={(event) => {
                      imageChange.reset()
                      setImageFile(event.target.files?.[0] ?? null)
                    }} />
                  <Button type="button" variant="outline" disabled={!imageFile || imageFile.size > 10 * 1024 * 1024}
                    onClick={() => { if (imageFile && !isPending) imageChange.mutate({ file: imageFile }) }}>
                    {imageChange.isPending && 'file' in imageChange.variables ? 'Przesyłanie…' : 'Prześlij zdjęcie'}
                  </Button>
                </div>
                {imageFile && imageFile.size > 10 * 1024 * 1024 && <p role="alert" className="text-xs text-destructive">Zdjęcie przekracza 10 MB.</p>}
                {imageChange.error && !deletingImage && <p role="alert" className="text-sm text-destructive">{imageChange.error.message}</p>}
              </section>
            </fieldset>

            <div className="shrink-0 space-y-2 border-t px-5 py-3">
              <FormActions
                layout="inline"
                className="justify-end"
                onCancel={onClose}
                isPending={isPending}
                submitDisabled={!hasChanges}
                error={save.error?.message}
                submitLabel="Zapisz w sklepie"
              />
            </div>
          </form>
        )}
        <ConfirmDialog
          open={deletingImage !== null}
          title="Usunąć zdjęcie z oferty?"
          description="Zdjęcie zostanie od razu usunięte z oferty w sklepie."
          variant="destructive"
          confirmLabel="Usuń zdjęcie"
          pendingLabel="Usuwanie…"
          isPending={imageChange.isPending}
          error={imageChange.error?.message}
          onOpenChange={(open) => {
            if (!open) {
              setDeletingImage(null)
              imageChange.reset()
            }
          }}
          onConfirm={() => { if (deletingImage && !isPending) imageChange.mutate({ imageId: deletingImage }) }}
        />
      </DialogContent>
    </Dialog>
  )
}
