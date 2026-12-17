import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ListingPreviewFrame } from '@/pages/product-listing-templates/components/TemplatePreview'
import { getVehicleLabel } from '@/pages/vehicles/vehicle.utils'
import { emagMarketSchema, type EmagMarket } from '@/types/marketplaceIntegrations/accounts/emag/emag.schema'
import type { ProductCreateEmagTranslation, ProductCreateFitment } from '@/types/products/product.types'

const marketLabels: Record<EmagMarket, string> = {
  RO: 'Rumunia (RO)',
  HU: 'Węgry (HU)',
  BG: 'Bułgaria (BG)',
}

export function ProductCreateEmagPreview({ translations, fitments, primaryId, onClose }: {
  translations: ProductCreateEmagTranslation[]
  fitments: ProductCreateFitment[]
  primaryId?: string
  onClose: () => void
}) {
  const [fitmentId, setFitmentId] = useState(primaryId ?? fitments[0]?.id)
  const [market, setMarket] = useState<EmagMarket>('RO')
  const fitment = fitments.find(({ id }) => id === fitmentId) ?? fitments[0]
  const content = fitment && translations.find(({ carModelId, carGenerationId }) =>
    carModelId === fitment.model.id && carGenerationId === (fitment.generation?.id ?? null),
  )?.translations[market]

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Podgląd tłumaczeń eMAG</DialogTitle>
          <DialogDescription>Sprawdź tytuł i opis szkicu dla wybranego rynku i samochodu.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="emag-preview-market" className="text-sm font-medium">Rynek</label>
            <NativeSelect id="emag-preview-market" value={market} className="w-full" onChange={(event) => {
              const nextMarket = emagMarketSchema.safeParse(event.target.value)
              if (nextMarket.success) setMarket(nextMarket.data)
            }}>
              {emagMarketSchema.options.map((option) => (
                <NativeSelectOption key={option} value={option}>{marketLabels[option]}</NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <label htmlFor="emag-preview-fitment" className="text-sm font-medium">Samochód</label>
            <NativeSelect id="emag-preview-fitment" value={fitmentId} className="w-full"
              onChange={(event) => setFitmentId(event.target.value)}>
              {fitments.map(({ id, model, generation }) => (
                <NativeSelectOption key={id} value={id}>
                  {model.carBrand.name} {model.name} · {generation ? getVehicleLabel({ type: 'generation', item: generation }) : 'Wszystkie roczniki'}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </div>
        {content ? (
          <ListingPreviewFrame data={content} title={`Treść oferty eMAG · ${marketLabels[market]}`} contentLanguage={market.toLowerCase()} />
        ) : <p role="status" className="text-sm text-muted-foreground">Brak tłumaczenia dla tego dopasowania.</p>}
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
