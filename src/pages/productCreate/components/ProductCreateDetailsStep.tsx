import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Eye, X } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { PRODUCT_SIDE_LABELS, PRODUCT_SIDES } from '@/constants/productSides'
import { productCreateDetailsSchema, type ProductCreateDetailsForm, type ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductCreateFitment } from '@/types/products/product.types'
import { useProductCreateOptions } from '../hooks/useProductCreateOptions'
import { ProductCreateListingPreview } from './ProductCreateListingPreview'

const identificationFields = [
  { name: 'sku', label: 'SKU', inputMode: 'text' },
  { name: 'ean', label: 'EAN (opcjonalnie)', inputMode: 'numeric' },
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

export function ProductCreateDetailsStep({ active, fitments, primaryId, onBack }: {
  active: boolean
  fitments: ProductCreateFitment[]
  primaryId?: string
  onBack: () => void
}) {
  const [preview, setPreview] = useState<ProductCreateDetails | null>(null)
  const { departments, producers, warehouses, templates, canReadDepartments, canReadProducers, canReadWarehouses, canReadTemplates } =
    useProductCreateOptions(active)
  const { control, register, getValues, setValue, handleSubmit, formState: { errors } } = useForm<
    ProductCreateDetailsForm, unknown, ProductCreateDetails
  >({
    resolver: zodResolver(productCreateDetailsSchema),
    defaultValues: {
      customName: '', sku: '', ean: '', oem: '', producerId: '', departmentId: '', side: '',
      price: '', quantity: '', warehouseId: '', warehouseLocation: '', weight: '', length: '', width: '', height: '',
      listingTemplateId: '', internalNote: '', photos: [],
    },
  })
  const departmentId = useWatch({ control, name: 'departmentId' })
  const scopedTemplates = templates.data?.filter((template) => !template.department || template.department.id === departmentId) ?? []
  const relationFields = [
    { name: 'departmentId', label: 'Dział', query: departments, canRead: canReadDepartments },
    { name: 'producerId', label: 'Producent', query: producers, canRead: canReadProducers },
    { name: 'warehouseId', label: 'Magazyn', query: warehouses, canRead: canReadWarehouses },
  ] as const
  const photoError = errors.photos?.message ?? (Array.isArray(errors.photos) ? errors.photos.find(Boolean)?.message : undefined)

  function renderTextField({ name, label, inputMode }: typeof identificationFields[number] | typeof stockFields[number]) {
    const error = errors[name]?.message
    return (
      <div key={name} className="space-y-1.5">
        <label htmlFor={`create-${name}`} className="text-sm font-medium">{label}</label>
        <Input id={`create-${name}`} inputMode={inputMode} aria-invalid={Boolean(error)}
          aria-describedby={error ? `create-${name}-error` : undefined} {...register(name)} />
        {error && <p id={`create-${name}-error`} className="text-xs text-destructive">{error}</p>}
      </div>
    )
  }

  return (
    <div hidden={!active}>
      <form className="space-y-6" noValidate onSubmit={handleSubmit(setPreview)}>
        <Card>
          <CardHeader>
            <CardTitle>Krok 2. Dane produktu</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm text-muted-foreground">Uzupełnij dane i dodaj przynajmniej jedno zdjęcie. EAN i numery OEM możesz zostawić puste.</p>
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
            <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
              {stockFields.map(renderTextField)}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="create-note" className="text-sm font-medium">Notatka wewnętrzna</label>
              <Input id="create-note" placeholder="Np. Brak uwag" aria-invalid={Boolean(errors.internalNote)}
                aria-describedby={errors.internalNote ? 'create-note-error' : undefined} {...register('internalNote')} />
              {errors.internalNote && <p id="create-note-error" className="text-xs text-destructive">{errors.internalNote.message}</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Zdjęcia i szablon ogłoszenia</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <Controller control={control} name="photos" render={({ field }) => (
              <div className="space-y-2">
                <label htmlFor="create-photos" className="text-sm font-medium">Zdjęcia produktu</label>
                <Input id="create-photos" type="file" accept=".jpg,.jpeg,.png,.webp" multiple ref={field.ref} onBlur={field.onBlur}
                  aria-invalid={Boolean(photoError)} aria-describedby={photoError ? 'create-photos-hint create-photos-error' : 'create-photos-hint'}
                  onChange={(event) => {
                    field.onChange([...field.value, ...Array.from(event.currentTarget.files ?? [])])
                    event.currentTarget.value = ''
                  }} />
                <p id="create-photos-hint" className="text-xs text-muted-foreground">JPG, PNG lub WebP. Do 20 zdjęć, maksymalnie 10 MB każde.</p>
                {photoError && <p id="create-photos-error" className="text-xs text-destructive">{photoError}</p>}
                {field.value.length > 0 && (
                  <ul className="divide-y border-t">
                    {field.value.map((file, index) => (
                      <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 py-1 text-sm">
                        <span className="wrap-anywhere">{file.name}</span>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Usuń zdjęcie ${file.name}`}
                          onClick={() => field.onChange(field.value.filter((_, position) => position !== index))}>
                          <X aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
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
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="outline" onClick={onBack}><ArrowLeft aria-hidden="true" /> Wróć do dopasowań</Button>
          <Button type="submit" disabled={fitments.length === 0}><Eye aria-hidden="true" /> Pokaż podgląd ogłoszenia</Button>
        </div>
      </form>
      {preview && <ProductCreateListingPreview product={preview} fitments={fitments} primaryId={primaryId} onClose={() => setPreview(null)} />}
    </div>
  )
}
