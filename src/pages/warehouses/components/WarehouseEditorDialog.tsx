import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { warehouseApiClient } from '@/api/warehouses/WarehouseApiClient'
import { FormActions } from '@/components/common/FormActions'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { toast } from '@/lib/toast'
import { warehouseSchema } from '@/types/warehouses/warehouse.schema'
import type { WarehouseInput } from '@/types/warehouses/warehouse.schema'
import type { Warehouse } from '@/types/warehouses/warehouse.types'

export function WarehouseEditorDialog({ warehouse, onClose }: {
  warehouse: Warehouse | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState: { errors } } = useForm<WarehouseInput>({
    resolver: zodResolver(warehouseSchema),
    defaultValues: { name: warehouse?.name ?? '' },
  })
  const mutation = useMutation({
    mutationFn: (values: WarehouseInput) => warehouse
      ? warehouseApiClient.update(warehouse.id, values)
      : warehouseApiClient.create(values),
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      toast.add({ type: 'success', title: 'Zmiany zostały zapisane.' })
      onClose()
    },
  })

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" showCloseButton={!mutation.isPending}>
        <DialogHeader>
          <DialogTitle>{warehouse ? 'Edytuj magazyn' : 'Dodaj magazyn'}</DialogTitle>
          <DialogDescription>Podaj nazwę, która pomoże rozpoznać magazyn na liście.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={handleSubmit((values) => mutation.mutate(values))}>
          <div className="grid gap-2">
            <label htmlFor="warehouse-name" className="text-sm font-medium">Nazwa</label>
            <Input id="warehouse-name" maxLength={100} disabled={mutation.isPending}
              aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'warehouse-name-error' : undefined}
              {...register('name')} />
            {errors.name && <p id="warehouse-name-error" className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <FormActions isPending={mutation.isPending} error={mutation.error?.message} onCancel={onClose} />
        </form>
      </DialogContent>
    </Dialog>
  )
}
