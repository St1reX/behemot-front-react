import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Eye, FlaskConical, Languages, X } from 'lucide-react'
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
import { productCreateDetailsSchema, productCreateExamplePhotoUrl, productEditDetailsSchema, type ProductCreateDetailsForm, type ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductCreateEmagTranslation, ProductCreateFitment } from '@/types/products/product.types'
import { useProductCreateOptions } from '../hooks/useProductCreateOptions'
import { ProductCreateEmagPreview } from './ProductCreateEmagPreview'
import { ProductCreateListingPreview } from './ProductCreateListingPreview'

const identificationFields = [
  { name: 'sku', label: 'SKU', inputMode: 'text' },
  { name: 'ean', label: 'EAN', inputMode: 'numeric' },
  { name: 'oem', label: 'Numery OEM (opcjonalnie)', inputMode: 'text' },
] as const

const stockFields = [
  { name: 'price', label: 'Cena katalogowa', inputMode: 'decimal' },
  { name: 'quantity', label: 'Stan magazynowy (szt.)', inputMode: 'numeric' },
  { name: 'warehouseLocation', label: 'Lokalizacja magazynowa', inputMode: 'text' },
  { name: 'weight', label: 'Waga (kg)', inputMode: 'decimal' },
  { name: 'length', label: 'Długość (cm)', inputMode: 'decimal' },
  { name: 'width', label: 'Szerokość (cm)', inputMode: 'decimal' },
  { name: 'height', label: 'Wysokość (cm)', inputMode: 'decimal' },
] as const

export function ProductCreateDetailsStep({ active, fitments, primaryId, includePhotosInDescription, hasEmagIntegrations, initialValues, onBack, onNext }: {
  active: boolean
  fitments: ProductCreateFitment[]
  primaryId?: string
  includePhotosInDescription: boolean
  hasEmagIntegrations: boolean
  initialValues?: ProductCreateDetailsForm
  onBack: () => void
  onNext: (details: ProductCreateDetails, emagTranslations?: ProductCreateEmagTranslation[]) => void
}) {
  const [preview, setPreview] = useState<ProductCreateDetails | null>(null)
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
  const translationSource = useWatch({
    control,
    compute: ({ photos: _photos, internalNote: _note, warehouseId: _warehouse, ...source }) => JSON.stringify(source),
  })
  const translationFitments = fitments.map(({ model, generation }) => ({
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
  const scopedTemplates = templates.data?.filter((template) => !template.department || template.department.id === departmentId) ?? []
  const relationFields = [
    { name: 'departmentId', label: 'Dział', query: departments, canRead: canReadDepartments },
    { name: 'producerId', label: 'Producent', query: producers, canRead: canReadProducers },
    { name: 'warehouseId', label: 'Magazyn', query: warehouses, canRead: canReadWarehouses },
  ] as const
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

  function renderTextField({ name, label, inputMode }: typeof identificationFields[number] | typeof stockFields[number]) {
    const error = errors[name]?.message
    return (
      <div key={name} className="space-y-1.5">
        <label htmlFor={`create-${name}`} className="text-sm font-medium">{label}</label>
        <Input id={`create-${name}`} inputMode={inputMode} readOnly={Boolean(initialValues) && name === 'quantity'}
          aria-required={name === 'ean' || undefined} aria-invalid={Boolean(error)}
          aria-describedby={error ? `create-${name}-error` : undefined} {...register(name)} />
        {error && <p id={`create-${name}-error`} className="text-xs text-destructive">{error}</p>}
      </div>
    )
  }

  return (
    <div hidden={!active}>
      <form className="space-y-4" noValidate onSubmit={handleSubmit(setPreview)}>
        <Card className="gap-0 py-0">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b bg-muted/40 py-3">
            <CardTitle>Informacje katalogowe</CardTitle>
            {import.meta.env.DEV && !initialValues && (
              <Button type="button" variant="outline" size="sm" onClick={fillExample}
                disabled={relationFields.some(({ query, canRead }) => canRead && query.isPending) || (canReadTemplates && templates.isPending)}>
                <FlaskConical aria-hidden="true" /> Wypełnij danymi testowymi
              </Button>
            )}
          </CardHeader>
          <CardContent className="@container space-y-5 py-4">
            <div className="space-y-1.5">
              <label htmlFor="create-name" className="text-sm font-medium">Nazwa produktu</label>
              <Input id="create-name" maxLength={255} placeholder="Np. Reperaturka progu"
                aria-describedby={errors.customName ? 'create-name-hint create-name-error' : 'create-name-hint'}
                aria-invalid={Boolean(errors.customName)} {...register('customName')} />
              <p id="create-name-hint" className="text-sm text-muted-foreground">
                Wystarczy nazwa części, np. „Reperaturka progu”. Behemot sam doda do tytułu markę, model, roczniki i stronę zgodnie z wybranym szablonem.
              </p>
              {errors.customName && <p id="create-name-error" className="text-xs text-destructive">{errors.customName.message}</p>}
            </div>
            <div className="grid items-start gap-4 @md:grid-cols-2 @2xl:grid-cols-3">
              {identificationFields.map(renderTextField)}
              {relationFields.map(({ name, label, query, canRead }) => (
                <div key={name} className="space-y-1.5">
                  <label htmlFor={`create-${name}`} className="text-sm font-medium">{label}</label>
                  <NativeSelect id={`create-${name}`} className="w-full" disabled={!canRead || query.isPending}
                    aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `create-${name}-error` : undefined}
                    {...register(name, {
                      onChange: name === 'departmentId' ? () => {
                        const selected = templates.data?.find((template) => template.id === getValues('listingTemplateId'))
                        if (selected?.department && selected.department.id !== getValues('departmentId')) setValue('listingTemplateId', '')
                      } : undefined,
                    })}>
                    <NativeSelectOption value="">{canRead && query.isPending ? 'Wczytywanie…' : 'Wybierz z listy'}</NativeSelectOption>
                    {canRead && query.data?.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
                  </NativeSelect>
                  {!canRead && <p className="text-xs text-muted-foreground">Brak uprawnienia do odczytu listy.</p>}
                  {canRead && query.isError && <Button type="button" variant="link" className="h-auto p-0" onClick={() => { void query.refetch() }}>Ponów pobieranie listy</Button>}
                  {errors[name] && <p id={`create-${name}-error`} className="text-xs text-destructive">{errors[name]?.message}</p>}
                </div>
              ))}
              <div className="space-y-1.5">
                <label htmlFor="create-side" className="text-sm font-medium">Strona produktu</label>
                <NativeSelect id="create-side" className="w-full" aria-invalid={Boolean(errors.side)}
                  aria-describedby={errors.side ? 'create-side-error' : undefined} {...register('side')}>
                  <NativeSelectOption value="">Wybierz stronę</NativeSelectOption>
                  {Object.values(PRODUCT_SIDES).map((side) => <NativeSelectOption key={side} value={side}>{PRODUCT_SIDE_LABELS[side]}</NativeSelectOption>)}
                </NativeSelect>
                {errors.side && <p id="create-side-error" className="text-xs text-destructive">{errors.side.message}</p>}
              </div>
            </div>
            <fieldset className="min-w-0 border-t pt-3">
              <legend className="pr-3 font-medium">Cena, stan i wymiary</legend>
              <div className="grid items-start gap-4 @md:grid-cols-2 @2xl:grid-cols-3">
                {stockFields.map(renderTextField)}
              </div>
            </fieldset>
            <div className="space-y-1.5">
              <label htmlFor="create-note" className="text-sm font-medium">Notatka wewnętrzna</label>
              <Input id="create-note" placeholder="Np. Brak uwag" aria-invalid={Boolean(errors.internalNote)}
                aria-describedby={errors.internalNote ? 'create-note-error' : undefined} {...register('internalNote')} />
              {errors.internalNote && <p id="create-note-error" className="text-xs text-destructive">{errors.internalNote.message}</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Zdjęcia i szablon ogłoszenia</CardTitle></CardHeader>
          <CardContent className="space-y-5 py-4">
            <Controller control={control} name="photos" render={({ field }) => (
              <div className="space-y-2">
                <label htmlFor="create-photos" className="text-sm font-medium">Zdjęcia produktu</label>
                <Input id="create-photos" type="file" accept=".jpg,.jpeg,.png,.webp" multiple ref={field.ref} onBlur={field.onBlur}
                  aria-invalid={Boolean(photoError)} aria-describedby={photoError ? 'create-photos-hint create-photos-error' : 'create-photos-hint'}
                  onChange={(event) => {
                    field.onChange([...field.value, ...Array.from(event.currentTarget.files ?? [])])
                    event.currentTarget.value = ''
                  }} />
                <p id="create-photos-hint" className="text-xs text-muted-foreground">Od 1 do 20 zdjęć w formacie JPG, PNG lub WebP, maksymalnie 10 MB każde.</p>
                {photoError && <p id="create-photos-error" className="text-xs text-destructive">{photoError}</p>}
                {field.value.length > 0 && (
                  <ul className="divide-y border-t">
                    {field.value.map((photo, index) => {
                      const name = typeof photo === 'string' ? `Zdjęcie ${index + 1}` : photo.name
                      return (
                        <li key={`${name}-${index}`} className="flex items-center justify-between gap-2 py-1 text-sm">
                          <span className="wrap-anywhere">{name}</span>
                          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Usuń zdjęcie ${name}`}
                            onClick={() => field.onChange(field.value.filter((_, position) => position !== index))}>
                            <X aria-hidden="true" />
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )} />
            <div className="space-y-2">
              <label htmlFor="create-template" className="text-sm font-medium">Szablon ogłoszenia</label>
              <p id="create-template-hint" className="text-sm text-muted-foreground">
                Szablon określa, jak z danych produktu i dopasowania Behemot ułoży tytuł, skrót i opis. Wybierz szablon i sprawdź wynik w podglądzie.
              </p>
              <NativeSelect id="create-template" className="w-full" disabled={!canReadTemplates || templates.isPending}
                value={listingTemplateId}
                aria-invalid={Boolean(errors.listingTemplateId)}
                aria-describedby={errors.listingTemplateId ? 'create-template-hint create-template-error' : 'create-template-hint'}
                {...register('listingTemplateId')}>
                <NativeSelectOption value="">{canReadTemplates && templates.isPending ? 'Wczytywanie szablonów…' : 'Wybierz szablon'}</NativeSelectOption>
                {canReadTemplates && scopedTemplates.map((template) => (
                  <NativeSelectOption key={template.id} value={template.id}>{template.name} · {template.department?.name ?? 'Globalny'}</NativeSelectOption>
                ))}
              </NativeSelect>
              {!canReadTemplates && <p className="text-xs text-muted-foreground">Brak uprawnienia do odczytu szablonów.</p>}
              {templates.isError && canReadTemplates && <Button type="button" variant="link" className="h-auto p-0" onClick={() => { void templates.refetch() }}>Ponów pobieranie szablonów</Button>}
              {canReadTemplates && templates.isSuccess && scopedTemplates.length === 0 && (
                <p className="text-xs text-muted-foreground">{departmentId ? 'Brak szablonów dla wybranego działu.' : 'Wybierz dział, aby zobaczyć jego szablony.'}</p>
              )}
              {errors.listingTemplateId && <p id="create-template-error" className="text-xs text-destructive">{errors.listingTemplateId.message}</p>}
            </div>
          </CardContent>
        </Card>
        {hasEmagIntegrations && (
          <Card className="gap-0 py-0">
            <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Tłumaczenia ofert eMAG</CardTitle></CardHeader>
            <CardContent className="space-y-3 py-4">
              <p className="text-sm text-muted-foreground">
                Przygotuj tytuł i opis z wybranego szablonu dla każdego dopasowania na rynki RO, HU i BG.
              </p>
              <Button type="button" variant="outline" disabled={!fitments.length || translation.isPending || Boolean(preparedTranslations)}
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
        <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onBack}><ArrowLeft aria-hidden="true" /> Wróć do dopasowań</Button>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="outline" disabled={fitments.length === 0}><Eye aria-hidden="true" /> Pokaż podgląd ogłoszenia</Button>
            <Button type="button" disabled={(!initialValues && fitments.length === 0) || (hasEmagIntegrations && !preparedTranslations)}
              onClick={handleSubmit((details) => onNext(details, hasEmagIntegrations ? preparedTranslations : undefined))}>
              Dalej do ustawień ofert <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      </form>
      {preview && <ProductCreateListingPreview product={preview} fitments={fitments} primaryId={primaryId}
        includePhotosInDescription={includePhotosInDescription} onClose={() => setPreview(null)} />}
      {active && hasEmagIntegrations && showEmagPreview && preparedTranslations && (
        <ProductCreateEmagPreview translations={preparedTranslations} fitments={fitments}
          primaryId={primaryId} onClose={() => setShowEmagPreview(false)} />
      )}
    </div>
  )
}
