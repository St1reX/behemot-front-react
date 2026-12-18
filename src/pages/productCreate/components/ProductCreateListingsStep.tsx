import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { productApiClient } from '@/api/products/ProductApiClient'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { productCreateDetailsSchema, type ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductBolmaPublication, ProductCreateFitment, ProductCreateListingInput, ProductCreateOfferSettings } from '@/types/products/product.types'
import { matchesAllegroParameterCondition, normalizeAllegroParameter } from '@/pages/productDetails/components/offers/editing/allegro/allegroListingParameter.utils'
import { getCachedProductCreateListingParameters } from '../hooks/useProductCreateListingParameters'
import { ProductCreateListingSettings } from './ProductCreateListingSettings'

const emptySettings: ProductCreateOfferSettings = { parameterValues: new Map() }
const bolmaMeasurementsSchema = productCreateDetailsSchema.pick({ length: true, weight: true })

export function ProductCreateListingsStep({ active, integrations, canCreateDrafts, includePhotosInDescription, mainFitment, details, onPhotosSettingChange, onBack, onSave, saving, saveError }: {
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
  saveError?: string
}) {
  const queryClient = useQueryClient()
  const [shareWithinChannel, setShareWithinChannel] = useState(true)
  const [drafts, setDrafts] = useState(new Map<string, ProductCreateOfferSettings>())
  const [shippingRates, setShippingRates] = useState(new Map<string, string>())
  const [settingsError, setSettingsError] = useState<string>()
  const [publishToBolma, setPublishToBolma] = useState(false)
  const [bolmaSelection, setBolmaSelection] = useState<{ vehicle: string; category: ProductBolmaPublication['category'] }>()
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
  const matchedCategoryId = bolma.data?.matchedCategoryId
  const selectedCategory = bolmaSelection?.vehicle === vehicle ? bolmaSelection.category : undefined
  const createBolmaCategory = selectedCategory?.action === 'create'
  const categoryId = selectedCategory?.action === 'select' ? selectedCategory.categoryId : matchedCategoryId ?? ''
  const length = bolmaLength ?? String(details?.length ?? '')
  const weight = bolmaWeight ?? String(details?.weight ?? '')
  const byChannelAndMarket = new Map<string, MarketplaceIntegrationListItem[]>()
  for (const integration of integrations) {
    const { channel, market } = integration
    const key = channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG ? `channel:${channel}:${market}` : `channel:${channel}`
    const accounts = byChannelAndMarket.get(key)
    if (accounts) accounts.push(integration)
    else byChannelAndMarket.set(key, [integration])
  }
  const groups = [...byChannelAndMarket].flatMap(([key, accounts]) =>
    shareWithinChannel && accounts.length > 1
      ? [{ key, integrations: accounts }]
      : accounts.map((integration) => ({ key: `account:${integration.id}`, integrations: [integration] })),
  )

  function changeSharing(checked: boolean) {
    if (!checked) {
      setDrafts((current) => {
        const next = new Map(current)
        for (const [key, accounts] of byChannelAndMarket) {
          const shared = current.get(key)
          if (!shared || accounts.length < 2) continue
          for (const { id } of accounts) {
            const accountKey = `account:${id}`
            if (!next.has(accountKey)) next.set(accountKey, shared)
          }
        }
        return next
      })
    }
    setShareWithinChannel(checked)
  }

  function save() {
    setSettingsError(undefined)
    let bolmaPublication: ProductBolmaPublication | undefined
    if (publishToBolma) {
      const selectedBranch = createBolmaCategory ? selectedCategory.branchId : ''
      const category = createBolmaCategory
        ? bolma.data?.branches.some(({ id }) => id === selectedBranch) && { action: 'create' as const, branchId: selectedBranch }
        : bolma.data?.categories.some(({ id }) => id === categoryId) && { action: 'select' as const, categoryId }
      if (!category || bolma.isError) {
        setSettingsError('Wybierz kategorię Bolmy lub gałąź do utworzenia nowej kategorii.')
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
    for (const group of groups) {
      const { category, parameterValues } = drafts.get(group.key) ?? emptySettings
      const accountNames = group.integrations.map(({ name }) => name).join(', ')
      if (!category) {
        setSettingsError(`Wybierz kategorię oferty dla konta: ${accountNames}.`)
        return
      }
      const missingShippingRate = group.integrations.find(({ requiresListingShippingRate, id }) =>
        requiresListingShippingRate && !shippingRates.get(id),
      )
      if (missingShippingRate) {
        setSettingsError(`Wybierz cennik dostawy dla konta „${missingShippingRate.name}”.`)
        return
      }
      const integrationIds = group.integrations.map(({ id }) => id)
      const options = getCachedProductCreateListingParameters(queryClient, integrationIds, category.id)
      if (!options) {
        setSettingsError(`Przed zapisaniem wczytaj parametry kategorii dla konta: ${accountNames}.`)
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
        setSettingsError(`Uzupełnij wymagany parametr „${missing.name}” dla konta: ${accountNames}.`)
        return
      }
      const parameters = fields.flatMap(({ id, editable }) => {
        const value = editable ? normalizeAllegroParameter(getValue(id)) : null
        return value ? [{ id, value }] : []
      })
      const incompleteRange = parameters.find(({ value: { rangeValue } }) => rangeValue && (!rangeValue.from || !rangeValue.to))
      if (incompleteRange) {
        const parameter = fields.find(({ id }) => id === incompleteRange.id)
        setSettingsError(`Uzupełnij obie granice parametru „${parameter?.name ?? incompleteRange.id}” dla konta: ${accountNames}.`)
        return
      }
      offers.push(...integrationIds.map((integrationId) => ({
        integrationId, categoryId: category.id, parameters, shippingRateId: shippingRates.get(integrationId) || undefined,
      })))
    }
    onSave(offers, bolmaPublication)
  }

  return (
    <div hidden={!active} className="space-y-4">
      <Card className="gap-0 py-0">
        <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Opcje publikacji</CardTitle></CardHeader>
        <CardContent className="space-y-3 py-4">
          <div className="flex items-start gap-2">
            <Checkbox id="share-offer-settings" checked={shareWithinChannel} onCheckedChange={changeSharing}
              aria-describedby="share-offer-settings-hint" className="mt-0.5" />
            <div className="space-y-1">
              <label htmlFor="share-offer-settings" className="text-sm font-medium">Ustaw kategorię i parametry tylko raz</label>
              <p id="share-offer-settings-hint" className="text-sm text-muted-foreground">
                Konta w tym samym marketplace użyją wspólnej kategorii i parametrów. W eMAG ustawienia są wspólne w obrębie jednego rynku. Cennik dostawy wybierasz dla każdego konta osobno.
              </p>
            </div>
          </div>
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
              {!matchedCategoryId && <p className="text-sm text-muted-foreground">
                Brak jednoznacznego dopasowania marki, modelu i roczników. Wybierz kategorię z listy albo utwórz nową.
              </p>}
              <div className="flex items-center gap-2">
                <Checkbox id="create-bolma-category" checked={createBolmaCategory} disabled={saving}
                  onCheckedChange={(checked) => setBolmaSelection(checked ? { vehicle, category: { action: 'create', branchId: '' } } : undefined)} />
                <label htmlFor="create-bolma-category" className="text-sm font-medium">Utwórz nową kategorię z głównego dopasowania</label>
              </div>
              {createBolmaCategory
                ? <SearchableSelect label="Gałąź dla nowej kategorii" placeholder="Wybierz gałąź katalogu" options={bolma.data.branches}
                    value={selectedCategory.branchId} disabled={saving}
                    onChange={(branchId) => setBolmaSelection({ vehicle, category: { action: 'create', branchId } })} />
                : <SearchableSelect label="Kategoria Bolmy" placeholder="Szukaj kategorii Bolmy" options={bolma.data.categories}
                    value={categoryId} disabled={saving}
                    onChange={(categoryId) => setBolmaSelection({ vehicle, category: { action: 'select', categoryId } })} />}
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
      {groups.map((group) => (
        <ProductCreateListingSettings key={group.key} integrations={group.integrations} active={active}
          settings={drafts.get(group.key) ?? emptySettings} onChange={(value) => setDrafts((current) => new Map(current).set(group.key, value))}
          shippingRates={shippingRates} onShippingRateChange={(id, value) => setShippingRates((current) => new Map(current).set(id, value))} />
      ))}
      {(settingsError || saveError) && <p role="alert" className="text-sm text-destructive">{settingsError ?? saveError}</p>}
      <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onBack} disabled={saving}><ArrowLeft aria-hidden="true" /> Wróć do danych produktu</Button>
        <Button type="button" onClick={save} disabled={saving}>
          {saving ? 'Zapisywanie produktu…' : integrations.length ? 'Zapisz produkt i przygotuj szkice' : 'Zapisz produkt'}
        </Button>
      </div>
    </div>
  )
}
