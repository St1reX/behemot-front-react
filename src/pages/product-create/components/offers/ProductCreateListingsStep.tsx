import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { productCreateDetailsSchema, type ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductBolmaPublication, ProductCreateFitment, ProductCreateListingInput, ProductCreateOfferSettings } from '@/types/products/product.types'
import { matchesAllegroParameterCondition, normalizeAllegroParameter } from '@/pages/product-details/components/offers/editing/allegro/allegroListingParameter.utils'
import { getCachedProductCreateListingParameters } from '../../hooks/useProductCreateListingParameters'
import { ProductCreateListingSettings } from './ProductCreateListingSettings'

const emptySettings: ProductCreateOfferSettings = { parameterValues: new Map() }
const bolmaMeasurementsSchema = productCreateDetailsSchema.pick({ length: true, weight: true })

export function ProductCreateListingsStep({ active, integrations, canCreateDrafts, includePhotosInDescription, mainFitment, details, onPhotosSettingChange, onBack, onSave, saving }: {
  active: boolean
  integrations: MarketplaceIntegrationListItem[]
  canCreateDrafts: boolean
  includePhotosInDescription: boolean
  mainFitment?: ProductCreateFitment
  details?: ProductCreateDetails
  onPhotosSettingChange: (value: boolean) => void
  onBack: () => void
  onSave: (integrations: ProductCreateListingInput[], bolmaPublication?: ProductBolmaPublication) => void
  saving: boolean
}) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState(new Map<string, ProductCreateOfferSettings>())
  const [accountOpen, setAccountOpen] = useState(new Map<string, boolean>())
  const [shippingRates, setShippingRates] = useState(new Map<string, string>())
  const [settingsError, setSettingsError] = useState<string>()
  const [publishToBolma, setPublishToBolma] = useState(false)
  const [bolmaSelection, setBolmaSelection] = useState<
    { vehicle: string; brand: string; model: string; categoryId: string } | { vehicle: string; branchId: string }
  >()
  const [bolmaLength, setBolmaLength] = useState<string>()
  const [bolmaWeight, setBolmaWeight] = useState<string>()
  const carModelId = mainFitment?.model.id
  const carGenerationId = mainFitment?.generation?.id
  const vehicle = `${carModelId ?? ''}/${carGenerationId ?? ''}`
  const bolma = useQuery({
    queryKey: ['bolma-categories', carModelId, carGenerationId],
    queryFn: ({ signal }) => productApiClient.getBolmaCategories(carModelId!, carGenerationId, signal),
    enabled: active && canCreateDrafts && publishToBolma && Boolean(carModelId),
    retry: false,
  })
  const branches = new Map(bolma.data?.branches.map(({ id, label }) => [id, label]))
  const categories = bolma.data?.categories.flatMap(({ id, label }) => {
    const type = branches.get(id.slice(0, 6))
    const suffix = ` (${type})`
    if (!type || !label.endsWith(suffix)) return []
    const [brand, ...model] = label.slice(0, -suffix.length).split(' · ')
    if (!brand || !model.length) return []
    return [{ id, label: type, brand, model: model.join(' · ') }]
  }) ?? []
  const matchedCategory = categories.find(({ id }) => id === bolma.data?.matchedCategoryId)
  const selection = bolmaSelection?.vehicle === vehicle ? bolmaSelection : undefined
  const createBolmaCategory = selection !== undefined && 'branchId' in selection
  const brand = createBolmaCategory ? '' : selection?.brand ?? matchedCategory?.brand ?? ''
  const model = createBolmaCategory ? '' : selection?.model ?? matchedCategory?.model ?? ''
  const categoryId = createBolmaCategory ? '' : selection?.categoryId ?? matchedCategory?.id ?? ''
  const brands = [...new Set(categories.map((category) => category.brand))]
  const brandCategories = categories.filter((category) => category.brand === brand)
  const models = [...new Set(brandCategories.map((category) => category.model))]
  const productTypes = brandCategories.filter((category) => category.model === model)
  const length = bolmaLength ?? String(details?.length ?? '')
  const weight = bolmaWeight ?? String(details?.weight ?? '')

  function changeAccountOpen(id: string, open: boolean) {
    setAccountOpen((current) => new Map(current).set(id, open))
  }

  function showAccountError(id: string, message: string) {
    changeAccountOpen(id, true)
    setSettingsError(message)
  }

  function save() {
    setSettingsError(undefined)
    let bolmaPublication: ProductBolmaPublication | undefined
    if (publishToBolma) {
      const category = createBolmaCategory
        ? branches.has(selection.branchId) && { action: 'create' as const, branchId: selection.branchId }
        : productTypes.some(({ id }) => id === categoryId) && { action: 'select' as const, categoryId }
      if (!category || bolma.isError) {
        setSettingsError(createBolmaCategory ? 'Wybierz typ produktu dla nowej kategorii.' : 'Wybierz markę, model i typ produktu w katalogu Bolmy.')
        return
      }
      const measurements = bolmaMeasurementsSchema.safeParse({ length, weight })
      if (!measurements.success) {
        setSettingsError('Podaj prawidłową długość w cm (do dwóch miejsc po przecinku) i wagę w kg (do trzech).')
        return
      }
      bolmaPublication = { category, ...measurements.data }
    }
    const offers: ProductCreateListingInput[] = []
    for (const { id, name, requiresListingShippingRate } of integrations) {
      const { category, parameterValues } = drafts.get(id) ?? emptySettings
      if (!category) {
        showAccountError(id, `Wybierz kategorię oferty dla konta „${name}”.`)
        return
      }
      const shippingRateId = shippingRates.get(id) || undefined
      if (requiresListingShippingRate && !shippingRateId) {
        showAccountError(id, `Wybierz cennik dostawy dla konta „${name}”.`)
        return
      }
      const options = getCachedProductCreateListingParameters(queryClient, id, category.id)
      if (!options) {
        showAccountError(id, `Przed zapisaniem wczytaj parametry kategorii dla konta „${name}”.`)
        return
      }
      const getValue = (id: string) => parameterValues.get(id) ?? null
      const fields = options.parameters.filter((field) =>
        !field.displayedIf || matchesAllegroParameterCondition(field.displayedIf, getValue),
      )
      const missing = fields.find((field) => field.editable
        && (field.required || (field.requiredIf && matchesAllegroParameterCondition(field.requiredIf, getValue)))
        && !normalizeAllegroParameter(getValue(field.id)))
      if (missing) {
        showAccountError(id, `Uzupełnij wymagany parametr „${missing.name}” dla konta „${name}”.`)
        return
      }
      const parameters = fields.flatMap(({ id, editable }) => {
        const value = editable ? normalizeAllegroParameter(getValue(id)) : null
        return value ? [{ id, value }] : []
      })
      const incompleteRange = parameters.find(({ value: { rangeValue } }) => rangeValue && (!rangeValue.from || !rangeValue.to))
      if (incompleteRange) {
        const parameter = fields.find(({ id }) => id === incompleteRange.id)
        showAccountError(id, `Uzupełnij obie granice parametru „${parameter?.name ?? incompleteRange.id}” dla konta „${name}”.`)
        return
      }
      offers.push({ integrationId: id, categoryId: category.id, parameters, shippingRateId })
    }
    onSave(offers, bolmaPublication)
  }

  return (
    <div hidden={!active} className="space-y-4">
      <Card className="gap-0 py-0">
        <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Opcje publikacji</CardTitle></CardHeader>
        <CardContent className="space-y-3 py-4">
          <div className="flex items-start gap-2">
            <Checkbox id="include-photos-in-description" checked={includePhotosInDescription} onCheckedChange={onPhotosSettingChange}
              aria-describedby="include-photos-in-description-hint" className="mt-0.5" />
            <div className="space-y-1">
              <label htmlFor="include-photos-in-description" className="text-sm font-medium">Dołącz wszystkie zdjęcia do opisu</label>
              <p id="include-photos-in-description-hint" className="text-sm text-muted-foreground">
                Na Allegro i ERLI zdjęcia pojawią się pod opisem, jedno po drugim.
              </p>
            </div>
          </div>
          {canCreateDrafts && <div className="flex items-start gap-2">
            <Checkbox id="publish-to-bolma" checked={publishToBolma} disabled={publishToBolma || saving}
              onCheckedChange={(checked) => { if (checked) setPublishToBolma(true) }} />
            <label htmlFor="publish-to-bolma" className="text-sm font-medium">Dodaj produkt do katalogu Bolmy</label>
          </div>}
        </CardContent>
      </Card>
      {publishToBolma && (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Katalog Bolmy</CardTitle></CardHeader>
          <CardContent className="space-y-4 py-4">
            {bolma.isPending && <p role="status">Wczytywanie kategorii Bolmy…</p>}
            {bolma.isError && <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">{bolma.error.message}</p>
              <Button type="button" variant="outline" onClick={() => { void bolma.refetch() }}>Ponów pobieranie</Button>
            </div>}
            {bolma.data && <>
              {!matchedCategory && <p className="text-sm text-muted-foreground">
                Brak jednoznacznego dopasowania. Wybierz markę, model i typ produktu albo utwórz nową kategorię.
              </p>}
              <div className="flex items-center gap-2">
                <Checkbox id="create-bolma-category" checked={createBolmaCategory} disabled={saving}
                  onCheckedChange={(checked) => setBolmaSelection(checked ? { vehicle, branchId: '' } : undefined)} />
                <label htmlFor="create-bolma-category" className="text-sm font-medium">Utwórz nową kategorię z głównego dopasowania</label>
              </div>
              {createBolmaCategory
                ? <SearchableSelect label="Typ produktu" placeholder="Wybierz typ produktu" options={bolma.data.branches}
                    value={selection.branchId} disabled={saving}
                    onChange={(branchId) => setBolmaSelection({ vehicle, branchId })} />
                : <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-1">
                      <label htmlFor="bolma-brand" className="text-sm font-medium">Marka</label>
                      <SearchableSelect id="bolma-brand" placeholder="Wybierz markę" options={brands.map((label) => ({ id: label, label }))}
                        value={brand} disabled={saving} clearable
                        onChange={(brand) => setBolmaSelection({ vehicle, brand, model: '', categoryId: '' })} />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="bolma-model" className="text-sm font-medium">Model</label>
                      <SearchableSelect id="bolma-model" placeholder="Wybierz model" options={models.map((label) => ({ id: label, label }))}
                        value={model} disabled={saving || !brand} clearable
                        onChange={(model) => setBolmaSelection({ vehicle, brand, model, categoryId: '' })} />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="bolma-type" className="text-sm font-medium">Typ produktu</label>
                      <SearchableSelect id="bolma-type" placeholder="Wybierz typ produktu" options={productTypes}
                        value={categoryId} disabled={saving || !model} clearable
                        onChange={(categoryId) => setBolmaSelection({ vehicle, brand, model, categoryId })} />
                    </div>
                  </div>}
            </>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium">Długość (cm)
                <Input inputMode="decimal" value={length} disabled={saving} onChange={(event) => setBolmaLength(event.target.value)} />
              </label>
              <label className="space-y-1 text-sm font-medium">Waga (kg)
                <Input inputMode="decimal" value={weight} disabled={saving} onChange={(event) => setBolmaWeight(event.target.value)} />
              </label>
            </div>
          </CardContent>
        </Card>
      )}
      {!canCreateDrafts && <p className="text-sm text-muted-foreground">Masz możliwość zapisania produktu w Behemocie. Tworzenie szkiców wymaga uprawnień do integracji.</p>}
      {canCreateDrafts && integrations.length === 0 && (
        <p className="text-sm text-muted-foreground">Brak włączonych kont Allegro, ERLI lub eMAG.</p>
      )}
      {integrations.map((integration, index) => (
        <ProductCreateListingSettings key={integration.id} integration={integration} active={active}
          open={accountOpen.get(integration.id) ?? (index === 0)} onOpenChange={(open) => changeAccountOpen(integration.id, open)}
          settings={drafts.get(integration.id) ?? emptySettings} onChange={(value) => setDrafts((current) => new Map(current).set(integration.id, value))}
          shippingRate={shippingRates.get(integration.id) ?? ''}
          onShippingRateChange={(value) => setShippingRates((current) => new Map(current).set(integration.id, value))} />
      ))}
      {settingsError && <p role="alert" className="text-sm text-destructive">{settingsError}</p>}
      <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onBack} disabled={saving}><ArrowLeft aria-hidden="true" /> Wróć do danych produktu</Button>
        <Button type="button" onClick={save} disabled={saving}>
          {saving ? 'Zapisywanie produktu…' : integrations.length ? 'Zapisz produkt i przygotuj szkice' : 'Zapisz produkt'}
        </Button>
      </div>
    </div>
  )
}
