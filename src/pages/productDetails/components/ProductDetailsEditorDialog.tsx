import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { departmentApiClient } from '@/api/departments/DepartmentApiClient'
import { producerApiClient } from '@/api/producers/ProducerApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { warehouseApiClient } from '@/api/warehouses/WarehouseApiClient'
import { FormActions } from '@/components/common/FormActions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { PRODUCT_SIDE_LABELS, PRODUCT_SIDES } from '@/constants/productSides'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { productDetailsSchema, type ProductDetailsFormValues, type ProductDetailsUpdate } from '@/types/products/product.schema'
import type { Product } from '@/types/products/product.types'

const textFields = [
  { name: 'customName', label: 'Nazwa własna', inputMode: 'text', maxLength: 255 },
  { name: 'ean', label: 'EAN', inputMode: 'numeric' },
  { name: 'oem', label: 'Numery OEM (po przecinku)', inputMode: 'text' },
  { name: 'price', label: 'Cena katalogowa', inputMode: 'decimal' },
  { name: 'warehouseLocation', label: 'Lokalizacja magazynowa', inputMode: 'text' },
  { name: 'weight', label: 'Waga (kg)', inputMode: 'decimal' },
  { name: 'length', label: 'Długość (cm)', inputMode: 'decimal' },
  { name: 'width', label: 'Szerokość (cm)', inputMode: 'decimal' },
  { name: 'height', label: 'Wysokość (cm)', inputMode: 'decimal' },
] as const

export function ProductDetailsEditorDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canReadDepartments = requirePrivilege(`${ENTITIES.DEPARTMENT}:${ACTIONS.READ}`)
  const canReadProducers = requirePrivilege(`${ENTITIES.PRODUCER}:${ACTIONS.READ}`)
  const canReadWarehouses = requirePrivilege(`${ENTITIES.WAREHOUSE}:${ACTIONS.READ}`)
  const departments = useQuery({
    queryKey: ['departments'], queryFn: ({ signal }) => departmentApiClient.list(signal), enabled: canReadDepartments, retry: false,
  })
  const producers = useQuery({
    queryKey: ['producers'], queryFn: ({ signal }) => producerApiClient.list(signal), enabled: canReadProducers, retry: false,
  })
  const warehouses = useQuery({
    queryKey: ['warehouses'], queryFn: ({ signal }) => warehouseApiClient.list(signal), enabled: canReadWarehouses, retry: false,
  })
  const relationFields = [
    { name: 'departmentId', label: 'Dział', current: product.department, query: departments, canRead: canReadDepartments },
    { name: 'producerId', label: 'Producent', current: product.producer, query: producers, canRead: canReadProducers },
    { name: 'warehouseId', label: 'Magazyn', current: product.warehouse, query: warehouses, canRead: canReadWarehouses },
  ] as const

  const { register, handleSubmit, clearErrors, setError, formState: { errors, dirtyFields, isDirty } } = useForm<ProductDetailsFormValues>({
    defaultValues: {
      customName: product.customName ?? '',
      ean: product.ean ?? '',
      oem: product.oem.join(', '),
      price: product.price ?? '',
      warehouseLocation: product.warehouseLocation ?? '',
      weight: product.weight ?? '',
      length: product.length ?? '',
      width: product.width ?? '',
      height: product.height ?? '',
      side: product.side ?? '',
      departmentId: product.department?.id ?? '',
      producerId: product.producer?.id ?? '',
      warehouseId: product.warehouse?.id ?? '',
      internalNote: product.internalNote ?? '',
    },
  })
  const mutation = useMutation({
    mutationFn: (data: ProductDetailsUpdate) => productApiClient.updateDetails(product.id, data),
    retry: false,
    onSuccess: (saved) => {
      queryClient.setQueryData(['products', product.id], saved)
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.add({ type: 'success', title: 'Dane produktu zostały zapisane.' })
      onClose()
    },
  })

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose() }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl" showCloseButton={!mutation.isPending}>
        <DialogHeader className="pr-8">
          <DialogTitle>Edytuj dane produktu</DialogTitle>
          <DialogDescription>SKU {product.sku}. Zmiany zapiszą się w katalogu Behemota. Oferty edytujesz w ich szczegółach.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={handleSubmit((values) => {
          if (!isDirty || mutation.isPending) return
          const fields = Object.keys(dirtyFields) as (keyof ProductDetailsFormValues)[]
          if (fields.length === 0) return
          if (!product.ean?.trim() && !dirtyFields.ean) fields.push('ean')
          clearErrors()
          const changes = productDetailsSchema.safeParse(Object.fromEntries(fields.map((name) => [name, values[name]])))
          if (!changes.success) {
            const { fieldErrors } = z.flattenError(changes.error)
            for (const name of fields) {
              const message = fieldErrors[name]?.[0]
              if (message) setError(name, { message }, { shouldFocus: true })
            }
            return
          }
          mutation.mutate(changes.data)
        })}>
          <fieldset disabled={mutation.isPending} className="grid gap-3 sm:grid-cols-2">
            {textFields.map((field) => (
              <div key={field.name} className="grid content-start gap-1">
                <label htmlFor={field.name} className="font-medium">{field.label}</label>
                <Input id={field.name} inputMode={field.inputMode} maxLength={'maxLength' in field ? field.maxLength : undefined}
                  aria-required={field.name === 'ean' || undefined}
                  aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `${field.name}-error` : undefined}
                  {...register(field.name)} />
                {errors[field.name] && <p id={`${field.name}-error`} className="text-xs text-destructive">{errors[field.name]?.message}</p>}
              </div>
            ))}
            <div className="grid content-start gap-1">
              <label htmlFor="side" className="font-medium">Strona</label>
              <NativeSelect id="side" className="w-full" {...register('side')}>
                <NativeSelectOption value="">Nie podano</NativeSelectOption>
                {Object.values(PRODUCT_SIDES).map((side) => <NativeSelectOption key={side} value={side}>{PRODUCT_SIDE_LABELS[side]}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            {relationFields.map(({ name, label, query, current, canRead }) => {
              const results = canRead ? query.data ?? [] : []
              const options = current && !results.some((item) => item.id === current.id) ? [current, ...results] : results
              return (
                <div key={name} className="grid content-start gap-1">
                  <label htmlFor={name} className="font-medium">{label}</label>
                  <NativeSelect id={name} className="w-full" disabled={!canRead || query.isPending || (query.isError && !query.data)}
                    {...register(name)}>
                    <NativeSelectOption value="">{canRead && query.isPending ? 'Wczytywanie…' : 'Nie podano'}</NativeSelectOption>
                    {options.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
                  </NativeSelect>
                  {canRead && query.isError && (
                    <div className="flex items-center gap-2">
                      <p role="alert" className="text-xs text-destructive">Nie udało się wczytać listy.</p>
                      <Button type="button" size="sm" variant="outline" onClick={() => { void query.refetch() }}>Ponów</Button>
                    </div>
                  )}
                </div>
              )
            })}
            <div className="grid gap-1 sm:col-span-2">
              <label htmlFor="internalNote" className="font-medium">Notatka wewnętrzna</label>
              <textarea id="internalNote" rows={3}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                {...register('internalNote')} />
            </div>
          </fieldset>
          <FormActions isPending={mutation.isPending} submitDisabled={!isDirty} error={mutation.error?.message} onCancel={onClose} />
        </form>
      </DialogContent>
    </Dialog>
  )
}
