import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Eye, FlaskConical, Images, Languages, LockKeyhole, Package, ScrollText, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { PRODUCT_SIDE_LABELS, PRODUCT_SIDES } from '@/constants/productSides'
import { useProductCreateOptions } from '@/hooks/product-form/useProductCreateOptions'
import { productCreateDetailsSchema, productCreateExamplePhotoUrl, productCreateListingPreviewSchema, productEditDetailsSchema, type ProductCreateDetailsForm, type ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductCreateEmagTranslation, ProductCreateFitment } from '@/types/products/product.types'
import { ProductCreateEmagPreview } from './ProductCreateEmagPreview'
import { ProductCreateListingPreview } from './ProductCreateListingPreview'
import { ProductCreatePhotos } from './ProductCreatePhotos'

const identificationFields = [
  { name: 'sku', label: 'SKU', inputMode: 'text' },
  { name: 'ean', label: 'EAN', inputMode: 'numeric' },
  { name: 'oem', label: 'Numery OEM (opcjonalnie)', inputMode: 'text' },
] as const

const stockFields = [
  { name: 'price', label: 'Cena katalogowa', inputMode: 'decimal' },
  { name: 'quantity', label: 'Stan magazynowy (szt.)', inputMode: 'numeric' },
  { name: 'warehouseLocation', label: 'Lokalizacja magazynowa', inputMode: 'text' },
] as const

const dimensionFields = [
  { name: 'weight', label: 'Waga (kg)', inputMode: 'decimal' },
  { name: 'length', label: 'Długość (cm)', inputMode: 'decimal' },
  { name: 'width', label: 'Szerokość (cm)', inputMode: 'decimal' },
  { name: 'height', label: 'Wysokość (cm)', inputMode: 'decimal' },
] as const

export function ProductCreateDetailsStep({ active, fitments, emagFitments = fitments, primaryId, hasEmagIntegrations, initialValues,
  linkedOffers = false, priceLocked = false, checkingAccounts = false, onBack, onNext }: {
  active: boolean
  fitments: ProductCreateFitment[]
  emagFitments?: ProductCreateFitment[]
  checkingAccounts?: boolean
  primaryId?: string
  hasEmagIntegrations: boolean
  initialValues?: ProductCreateDetailsForm
  linkedOffers?: boolean
  priceLocked?: boolean
  onBack: () => void
  onNext: (details: ProductCreateDetails, emagTranslations?: ProductCreateEmagTranslation[]) => void
}) {
  const [showEmagPreview, setShowEmagPreview] = useState(false)
  const { departments, producers, warehouses, templates, canReadDepartments, canReadProducers, canReadWarehouses, canReadTemplates } =
    useProductCreateOptions(active)
  const { control, register, getValues, setValue, reset, handleSubmit, formState: { errors } } = useForm<
    ProductCreateDetailsForm, unknown, ProductCreateDetails
  >({
    resolver: zodResolver(initialValues ? productEditDetailsSchema : productCreateDetailsSchema),
    defaultValues: initialValues ?? {
      customName: '', sku: '', ean: '', oem: '', producerId: '', departmentId: '', side: '',
      price: '', quantity: '', warehouseId: '', warehouseLocation: '', weight: '', length: '', width: '', height: '',
      listingTemplateId: '', internalNote: '', photos: [],
    },
  })
  const [departmentId, listingTemplateId] = useWatch({ control, name: ['departmentId', 'listingTemplateId'] })
  const previewProduct = useWatch({
    control,
    compute: (values) => {
      const result = productCreateListingPreviewSchema.safeParse(values)
      return result.success ? result.data : null
    },
  })
  const translationSource = useWatch({
    control,
    compute: ({ photos: _photos, internalNote: _note, warehouseId: _warehouse, ...source }) => JSON.stringify(source),
  })
  const translationFitments = emagFitments.map(({ model, generation }) => ({
    carModelId: model.id, carGenerationId: generation?.id ?? null,
  }))
  const translationKey = JSON.stringify([translationSource, translationFitments])
  const translation = useMutation({
    mutationFn: async ({ details, fitments }: {
      details: ProductCreateDetails
      fitments: typeof translationFitments
      key: string
    }) => {
      const { photos: _photos, internalNote: _note, warehouseId: _warehouse, ...source } = details
      const translations: ProductCreateEmagTranslation[] = []
      for (const fitment of fitments) {
        const content = await productApiClient.prepareEmagTranslations({ ...source, ...fitment })
        translations.push({ ...fitment, translations: content })
      }
      return translations
    },
  })
  const preparedTranslations = translation.variables?.key === translationKey ? translation.data : undefined
  const canContinue = !checkingAccounts && (Boolean(initialValues) || fitments.length > 0) && (!hasEmagIntegrations || Boolean(preparedTranslations))
  const scopedTemplates = templates.data?.filter((template) => !template.department || template.department.id === departmentId) ?? []
  const relationFields = [
    { name: 'departmentId', label: 'Dział', query: departments, canRead: canReadDepartments },
    { name: 'producerId', label: 'Producent', query: producers, canRead: canReadProducers },
  ] as const
  const warehouseField = { name: 'warehouseId', label: 'Magazyn', query: warehouses, canRead: canReadWarehouses } as const
  const photoError = errors.photos?.message ?? (Array.isArray(errors.photos) ? errors.photos.find(Boolean)?.message : undefined)

  function fillExample() {
    const current = getValues()
    const exampleDepartments = canReadDepartments ? departments.data ?? [] : []
    const availableTemplates = canReadTemplates ? (templates.data ?? []).filter(({ department }) =>
      !department || (current.departmentId ? department.id === current.departmentId : exampleDepartments.some(({ id }) => id === department.id)),
    ) : []
    const primaryFitment = fitments.find(({ id }) => id === primaryId) ?? fitments[0]
    const compatibleTemplate = availableTemplates.find((template) => primaryFitment?.generation ||
      ![template.titleTemplate, template.summaryTemplate, template.descriptionTemplate].some((content) => /{{\s*(?:carGeneration|productionYears)\s*}}/.test(content)),
    ) ?? availableTemplates[0]
    reset({
      customName: current.customName || 'Reperaturka progu',
      sku: current.sku || `TEST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      ean: current.ean || '2000000000015',
      oem: current.oem || 'TEST-OEM-001',
      internalNote: current.internalNote || 'Produkt testowy z kreatora.',
      side: current.side || PRODUCT_SIDES.LEFT,
      price: current.price || '89,90',
      quantity: current.quantity || '12',
      weight: current.weight || '1,25',
      length: current.length || '98',
      width: current.width || '12',
      height: current.height || '6',
      warehouseLocation: current.warehouseLocation || 'TEST-A-01',
      departmentId: current.departmentId || compatibleTemplate?.department?.id || exampleDepartments[0]?.id || '',
      producerId: current.producerId || (canReadProducers ? producers.data?.[0]?.id ?? '' : ''),
      warehouseId: current.warehouseId || (canReadWarehouses ? warehouses.data?.[0]?.id ?? '' : ''),
      listingTemplateId: current.listingTemplateId || compatibleTemplate?.id || '',
      photos: current.photos.length ? current.photos : [productCreateExamplePhotoUrl],
    })
  }

  function renderTextField({ name, label, inputMode }: typeof identificationFields[number] | typeof stockFields[number] | typeof dimensionFields[number]) {
    const error = errors[name]?.message
    const readOnly = name === 'price' ? priceLocked : linkedOffers || (Boolean(initialValues) && (name === 'quantity' || name === 'sku' || name === 'ean'))
    const fieldId = `create-${name}`
    const description = [readOnly ? `${fieldId}-hint` : null, error ? `${fieldId}-error` : null].filter(Boolean).join(' ')
    return (
      <div key={name} className="space-y-1.5">
        <label htmlFor={fieldId} className="text-sm font-medium">{label}</label>
        <Input id={fieldId} inputMode={inputMode} readOnly={readOnly} className={readOnly ? 'bg-muted/50' : undefined}
          aria-required={name === 'ean' || undefined} aria-invalid={Boolean(error)}
          aria-describedby={description || undefined} {...register(name)} />
        {readOnly && <p id={`${fieldId}-hint`} className="flex items-center gap-1.5 text-sm text-muted-foreground"><LockKeyhole className="size-3.5" aria-hidden="true" />{name === 'price' ? 'Zmiana ceny wymaga dostępności wszystkich powiązanych ofert i ceny w PLN.' : 'Tylko do odczytu'}</p>}
        {error && <p id={`${fieldId}-error`} className="text-sm text-destructive">{error}</p>}
      </div>
    )
  }

  function renderRelationField({ name, label, query, canRead }: typeof relationFields[number] | typeof warehouseField) {
    const fieldId = `create-${name}`
    const loading = canRead && query.isPending
    return (
      <div key={name} className="space-y-1.5">
        <label htmlFor={fieldId} className="text-sm font-medium">{label}</label>
        <NativeSelect id={fieldId} className="w-full" disabled={!canRead || loading || (linkedOffers && name !== 'warehouseId')}
          aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${fieldId}-error` : undefined}
          {...register(name, {
            onChange: name === 'departmentId' ? () => {
              const selected = templates.data?.find((template) => template.id === getValues('listingTemplateId'))
              if (selected?.department && selected.department.id !== getValues('departmentId')) setValue('listingTemplateId', '')
            } : undefined,
          })}>
          <NativeSelectOption value="">Wybierz z listy</NativeSelectOption>
          {canRead && query.data?.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
        </NativeSelect>
        {loading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner aria-hidden="true" /> Wczytywanie listy…</p>}
        {!canRead && <p className="text-sm text-muted-foreground">Brak uprawnienia do odczytu listy.</p>}
        {canRead && query.isError && <Button type="button" variant="link" className="h-auto p-0" onClick={() => { void query.refetch() }}>Ponów pobieranie listy</Button>}
        {errors[name] && <p id={`${fieldId}-error`} className="text-sm text-destructive">{errors[name]?.message}</p>}
      </div>
    )
  }

  return (
    <div hidden={!active}>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((details) => {
        if (canContinue) onNext(details, hasEmagIntegrations ? preparedTranslations : undefined)
      })}>
        <Card className="gap-0 py-0">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b bg-muted/40 py-3">
            <CardTitle className="flex items-center gap-2 text-base"><Package className="size-4 text-primary" aria-hidden="true" /> Informacje katalogowe</CardTitle>
            {import.meta.env.DEV && !initialValues && (
              <Button type="button" variant="outline" size="sm" onClick={fillExample}
                disabled={[...relationFields, warehouseField].some(({ query, canRead }) => canRead && query.isPending) || (canReadTemplates && templates.isPending)}>
                <FlaskConical aria-hidden="true" /> Wypełnij danymi testowymi
              </Button>
            )}
          </CardHeader>
          <CardContent className="@container space-y-5 py-4">
            <div className="space-y-1.5">
              <label htmlFor="create-name" className="text-sm font-medium">Nazwa produktu</label>
              <Input id="create-name" readOnly={linkedOffers} maxLength={255} placeholder="Np. Reperaturka progu"
                aria-describedby={errors.customName ? 'create-name-hint create-name-error' : 'create-name-hint'}
                aria-invalid={Boolean(errors.customName)} {...register('customName')} />
              <p id="create-name-hint" className="text-sm text-muted-foreground">
                {linkedOffers ? 'Dane wpływające na treść i zdjęcia powiązanych ofert są tylko do odczytu. Parametry ofert zmienisz w następnym kroku.'
                  : 'Podaj nazwę części. Behemot uzupełni tytuł danymi z dopasowania zgodnie z szablonem.'}
              </p>
              {errors.customName && <p id="create-name-error" className="text-sm text-destructive">{errors.customName.message}</p>}
            </div>
            <div className="grid items-start gap-4 @md:grid-cols-2 @2xl:grid-cols-3">
              {identificationFields.map(renderTextField)}
              {relationFields.map(renderRelationField)}
              <div className="space-y-1.5">
                <label htmlFor="create-side" className="text-sm font-medium">Strona produktu</label>
                <NativeSelect id="create-side" disabled={linkedOffers} className="w-full" aria-invalid={Boolean(errors.side)}
                  aria-describedby={errors.side ? 'create-side-error' : undefined} {...register('side')}>
                  <NativeSelectOption value="">Wybierz stronę</NativeSelectOption>
                  {Object.values(PRODUCT_SIDES).map((side) => <NativeSelectOption key={side} value={side}>{PRODUCT_SIDE_LABELS[side]}</NativeSelectOption>)}
                </NativeSelect>
                {errors.side && <p id="create-side-error" className="text-sm text-destructive">{errors.side.message}</p>}
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="create-note" className="text-sm font-medium">Notatka wewnętrzna</label>
              <Input id="create-note" placeholder="Np. Brak uwag" aria-invalid={Boolean(errors.internalNote)}
                aria-describedby={errors.internalNote ? 'create-note-error' : undefined} {...register('internalNote')} />
              {errors.internalNote && <p id="create-note-error" className="text-sm text-destructive">{errors.internalNote.message}</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3">
            <CardTitle className="flex items-center gap-2 text-base"><Warehouse className="size-4 text-primary" aria-hidden="true" /> Cena, stan i wymiary</CardTitle>
          </CardHeader>
          <CardContent className="@container space-y-5 py-4">
            <div className="grid items-start gap-4 @md:grid-cols-2 @3xl:grid-cols-4">
              {stockFields.map(renderTextField)}
              {renderRelationField(warehouseField)}
            </div>
            <fieldset className="min-w-0 rounded-lg border bg-muted/25 px-3 pb-3 pt-1.5">
              <legend className="px-1 text-sm font-medium">Waga i wymiary</legend>
              <div className="grid items-start gap-3 @sm:grid-cols-2 @3xl:grid-cols-4">
                {dimensionFields.map(renderTextField)}
              </div>
            </fieldset>
          </CardContent>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3">
            <CardTitle className="flex items-center gap-2 text-base"><Images className="size-4 text-primary" aria-hidden="true" /> Zdjęcia produktu</CardTitle>
          </CardHeader>
          <CardContent className="@container py-4">
            <Controller control={control} name="photos" render={({ field }) => (
              <div className="space-y-2">
                <label htmlFor="create-photos" className="text-sm font-medium">Zdjęcia produktu ({field.value.length}/20)</label>
                <Input id="create-photos" disabled={linkedOffers} type="file" accept=".jpg,.jpeg,.png,.webp" multiple ref={field.ref} onBlur={field.onBlur}
                  aria-invalid={Boolean(photoError)} aria-describedby={photoError ? 'create-photos-hint create-photos-error' : 'create-photos-hint'}
                  onChange={(event) => {
                    field.onChange([...field.value, ...Array.from(event.currentTarget.files ?? [])])
                    event.currentTarget.value = ''
                  }} />
                <p id="create-photos-hint" className="text-sm text-muted-foreground">Od 1 do 20 zdjęć w formacie JPG, PNG lub WebP, maksymalnie 10 MB każde.</p>
                {photoError && <p id="create-photos-error" className="text-sm text-destructive">{photoError}</p>}
                {field.value.length > 0 && <ProductCreatePhotos photos={field.value}
                  onRemove={linkedOffers ? undefined : (index) => field.onChange(field.value.filter((_, position) => position !== index))} />}
              </div>
            )} />
          </CardContent>
        </Card>
        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3">
            <CardTitle className="flex items-center gap-2 text-base"><ScrollText className="size-4 text-primary" aria-hidden="true" /> Szablon ogłoszenia</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 py-4">
            <div className="space-y-2 sm:max-w-lg">
              <label htmlFor="create-template" className="text-sm font-medium">Szablon ogłoszenia</label>
              <p id="create-template-hint" className="text-sm text-muted-foreground">
                Szablon łączy dane produktu i dopasowanie pojazdu. Poniżej zobaczysz, jak ułoży z nich treść oferty.
              </p>
              <NativeSelect id="create-template" className="w-full" disabled={linkedOffers || !canReadTemplates || templates.isPending}
                value={listingTemplateId}
                aria-invalid={Boolean(errors.listingTemplateId)}
                aria-describedby={errors.listingTemplateId ? 'create-template-hint create-template-error' : 'create-template-hint'}
                {...register('listingTemplateId')}>
                <NativeSelectOption value="">Wybierz szablon</NativeSelectOption>
                {canReadTemplates && scopedTemplates.map((template) => (
                  <NativeSelectOption key={template.id} value={template.id}>{template.name} · {template.department?.name ?? 'Globalny'}</NativeSelectOption>
                ))}
              </NativeSelect>
              {canReadTemplates && templates.isPending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner aria-hidden="true" /> Wczytywanie szablonów…</p>}
              {!canReadTemplates && <p className="text-sm text-muted-foreground">Brak uprawnienia do odczytu szablonów.</p>}
              {templates.isError && canReadTemplates && <Button type="button" variant="link" className="h-auto p-0" onClick={() => { void templates.refetch() }}>Ponów pobieranie szablonów</Button>}
              {canReadTemplates && templates.isSuccess && scopedTemplates.length === 0 && (
                <p className="text-sm text-muted-foreground">{departmentId ? 'Brak szablonów dla wybranego działu.' : 'Wybierz dział, aby zobaczyć jego szablony.'}</p>
              )}
              {errors.listingTemplateId && <p id="create-template-error" className="text-sm text-destructive">{errors.listingTemplateId.message}</p>}
            </div>
            <div className="space-y-3 border-t pt-4">
              <h3 className="text-base font-semibold">Podgląd treści ogłoszenia</h3>
              {listingTemplateId ? active && <ProductCreateListingPreview product={previewProduct} fitments={fitments} primaryId={primaryId} />
                : <p className="text-sm text-muted-foreground">Wybierz szablon, aby zobaczyć tytuł, skrót i opis.</p>}
            </div>
          </CardContent>
        </Card>
        {hasEmagIntegrations && (
          <Card className="gap-0 py-0">
            <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Tłumaczenia ofert eMAG</CardTitle></CardHeader>
            <CardContent className="space-y-3 py-4">
              <p className="text-sm text-muted-foreground">
                Przygotuj tytuł i opis z wybranego szablonu dla {initialValues ? 'nowych dopasowań' : 'każdego dopasowania'} na rynki RO, HU i BG.
              </p>
              <Button type="button" variant="outline" disabled={!emagFitments.length || translation.isPending || Boolean(preparedTranslations)}
                onClick={handleSubmit((details) => translation.mutate({ details, fitments: translationFitments, key: translationKey }))}>
                {translation.isPending ? <Spinner aria-hidden="true" /> : <Languages aria-hidden="true" />}
                {translation.isPending ? 'Tłumaczenie tytułu i opisu…' : 'Przygotuj tłumaczenia dla eMAG'}
              </Button>
              {translation.isPending && (
                <div role="status" className="space-y-2 rounded-lg border p-3">
                  <p className="text-sm text-muted-foreground">LibreTranslate przygotowuje treść ofert. Może to chwilę potrwać.</p>
                  <Skeleton className="h-4 w-2/5" aria-hidden="true" />
                  <Skeleton className="h-4 w-full" aria-hidden="true" />
                </div>
              )}
              {translation.variables?.key === translationKey && translation.error && (
                <p role="alert" className="text-sm text-destructive">{translation.error.message}</p>
              )}
              {preparedTranslations && (
                <div className="flex flex-wrap items-center gap-3">
                  <p role="status" className="flex items-center gap-2 text-sm"><Check className="size-4" aria-hidden="true" /> Tłumaczenia gotowe dla wszystkich dopasowań.</p>
                  <Button type="button" variant="outline" onClick={() => setShowEmagPreview(true)}>
                    <Eye aria-hidden="true" /> Pokaż tłumaczenia eMAG
                  </Button>
                </div>
              )}
              {!translation.isPending && translation.isSuccess && !preparedTranslations && (
                <p role="status" className="text-sm text-muted-foreground">Dane oferty się zmieniły. Przygotuj tłumaczenia ponownie.</p>
              )}
            </CardContent>
          </Card>
        )}
        <div className="flex flex-wrap justify-between gap-2 rounded-xl border bg-card p-3">
          <Button type="button" variant="outline" onClick={onBack}><ArrowLeft aria-hidden="true" /> Wróć do dopasowań</Button>
          <Button type="submit" disabled={!canContinue}>
            Dalej do ustawień ofert <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      </form>
      {active && hasEmagIntegrations && showEmagPreview && preparedTranslations && (
        <ProductCreateEmagPreview translations={preparedTranslations} fitments={emagFitments}
          primaryId={primaryId} onClose={() => setShowEmagPreview(false)} />
      )}
    </div>
  )
}
