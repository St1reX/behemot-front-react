import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { productListingTemplateApiClient } from '@/api/product-listing-templates/ProductListingTemplateApiClient'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { ProductListingTemplate } from '@/types/product-listing-templates/productListingTemplate.types'
import type { Product } from '@/types/products/product.types'

function getMissingTemplateFields(template: ProductListingTemplate, product: Product) {
  const fitment = product.primaryFitment
  const generation = fitment?.carGeneration
  const values = new Map<string, string | number | null | undefined>([
    ['customName', product.customName],
    ['carGeneration', generation?.id],
    ['carBrand', fitment?.carBrand?.name ?? generation?.carModel.carBrand.name],
    ['carModel', fitment?.carModel?.name ?? generation?.carModel.name],
    ['productionYears', generation?.startProduction],
    ['sideLabel', product.side],
    ['sideTitleLabel', product.side],
    ['sku', product.sku],
    ['ean', product.ean],
    ['OEM', product.oem.join(', ')],
    ['price', product.price],
    ['quantity', product.quantity],
    ['weight', product.weight],
    ['length', product.length],
    ['width', product.width],
    ['height', product.height],
    ['warehouseLocation', product.warehouseLocation],
    ['department', product.department?.name],
    ['departmentShortcut', product.department?.shortcut],
    ['producer', product.producer?.name],
  ])
  const content = [template.titleTemplate, template.summaryTemplate, template.descriptionTemplate].join('\n')
  const usedFields = new Set(Array.from(content.matchAll(/{{\s*([^{}]+?)\s*}}/g), (match) => match[1].trim()))

  return [...usedFields].filter((field) => {
    const value = values.get(field)
    return value == null || (typeof value === 'string' && !value.trim())
  })
}

export function MarketplaceListingCreateDialog({ account, product }: {
  account: MarketplaceIntegrationListItem
  product: Product
}) {
  const fieldId = useId()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'manual' | 'template'>('manual')
  const [templateId, setTemplateId] = useState('')
  const { requirePrivilege } = useAccess()
  const canReadTemplates = requirePrivilege(`${ENTITIES.PRODUCT_LISTING_TEMPLATE}:${ACTIONS.READ}`)
  const showTemplates = open && mode === 'template' && canReadTemplates
  const templatesQuery = useQuery({
    queryKey: ['product-listing-templates'],
    queryFn: ({ signal }) => productListingTemplateApiClient.list(signal),
    enabled: showTemplates,
    retry: false,
  })
  const placeholdersQuery = useQuery({
    queryKey: ['listing-template-placeholders'],
    queryFn: ({ signal }) => productListingTemplateApiClient.placeholders(signal),
    enabled: showTemplates,
  })
  const templates = templatesQuery.data?.filter((template) =>
    !template.department || template.department.id === product.department?.id,
  ) ?? []
  const selectedTemplate = templates.find((template) => template.id === templateId)
  const missingFields = selectedTemplate ? getMissingTemplateFields(selectedTemplate, product) : []
  const missingLabels = missingFields.map((field) =>
    placeholdersQuery.data?.find((placeholder) => placeholder.name === field)?.label ?? field,
  )

  function onOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen) {
      setMode('manual')
      setTemplateId('')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger aria-label={`Uzupełnij ofertę na koncie ${account.name}`}
        render={<Button type="button" variant="outline" size="sm" />}>Uzupełnij ofertę</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="pr-8">
          <DialogTitle>Uzupełnij ofertę</DialogTitle>
          <DialogDescription>{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[account.channel]} · {account.name}</DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">Sposób przygotowania ogłoszenia</legend>
          <label className="flex items-center gap-2 rounded-lg border p-3 has-checked:border-primary">
            <input type="radio" name={fieldId} checked={mode === 'manual'} onChange={() => setMode('manual')} className="accent-primary" />
            Utwórz ogłoszenie ręcznie
          </label>
          <label className="flex items-center gap-2 rounded-lg border p-3 has-checked:border-primary has-disabled:opacity-60">
            <input type="radio" name={fieldId} checked={mode === 'template'} onChange={() => setMode('template')}
              disabled={!canReadTemplates} className="accent-primary" />
            Wykorzystaj szablon ogłoszenia
          </label>
          {!canReadTemplates && <p className="text-muted-foreground">Brak uprawnienia do odczytu szablonów.</p>}
        </fieldset>
        {showTemplates && (
          <div className="space-y-2">
            {templatesQuery.isPending && <p role="status" className="text-muted-foreground">Wczytywanie szablonów…</p>}
            {templatesQuery.isError && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-destructive">Nie udało się wczytać szablonów.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => { void templatesQuery.refetch() }}>Ponów</Button>
              </div>
            )}
            {templatesQuery.isSuccess && templates.length === 0 && <p className="text-muted-foreground">Brak szablonów dostępnych dla tego produktu.</p>}
            {templates.length > 0 && (
              <>
                <label htmlFor={`${fieldId}-template`} className="font-medium">Szablon ogłoszenia</label>
                <NativeSelect id={`${fieldId}-template`} className="w-full" value={templateId}
                  onChange={(event) => setTemplateId(event.target.value)}>
                  <NativeSelectOption value="">Wybierz szablon</NativeSelectOption>
                  {templates.map((template) => (
                    <NativeSelectOption key={template.id} value={template.id}>{template.name} · {template.department?.name ?? 'Globalny'}</NativeSelectOption>
                  ))}
                </NativeSelect>
                <div role="status">
                  {selectedTemplate && (missingLabels.length > 0 ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                      <p className="font-medium">Brakujące dane produktu używane w szablonie</p>
                      <p className="mt-1 wrap-anywhere">{missingLabels.join(', ')}</p>
                    </div>
                  ) : <p className="text-muted-foreground">Produkt ma wszystkie dane używane w szablonie.</p>)}
                </div>
              </>
            )}
          </div>
        )}
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
