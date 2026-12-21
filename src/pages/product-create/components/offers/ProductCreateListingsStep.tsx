import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CircleCheck, CircleDashed } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { SearchableSelect } from '@/components/ui/searchable-select'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import { productCreateDetailsSchema, type ProductCreateDetails } from '@/types/products/product.schema'
import type { ProductBolmaPublication, ProductCreateFitment, ProductCreateListingInput, ProductCreateOfferSettings } from '@/types/products/product.types'
import { matchesAllegroParameterCondition, normalizeAllegroParameter } from '@/pages/product-details/components/offers/editing/allegro/allegroListingParameter.utils'
import { useProductCreateBolma } from '../../hooks/useProductCreateBolma'
import { getCachedProductCreateListingParameters } from '../../hooks/useProductCreateListingParameters'
import { ProductCreateListingSettings } from './ProductCreateListingSettings'

const emptySettings: ProductCreateOfferSettings = { parameterValues: new Map() }
const bolmaMeasurementsSchema = productCreateDetailsSchema.pick({ length: true, weight: true })

export function ProductCreateListingsStep({ active, integrations, canCreateDrafts, includePhotosInDescription, fitments = [],
  primaryId, details, onPhotosSettingChange, onBack, onSave, saving, retrySettings, edit }: {
  active: boolean
  integrations: MarketplaceIntegrationListItem[]
  canCreateDrafts: boolean
  primaryId?: string
  details?: ProductCreateDetails
  onBack: () => void
  onSave: (integrations: ProductCreateListingInput[], bolmaPublication?: ProductBolmaPublication) => void
  saving: boolean
  retrySettings?: ProductCreateListingInput | null
  includePhotosInDescription?: boolean
  fitments?: ProductCreateFitment[]
  onPhotosSettingChange?: (value: boolean) => void
  edit?: {
    reservedCategories: string[]
    defaults: Map<string, ProductCreateOfferSettings>
    blocked: boolean
    missingModel: boolean
  }
}) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState(() => new Map<string, ProductCreateOfferSettings>(retrySettings ? [[retrySettings.integrationId, {
    category: { id: retrySettings.categoryId, name: retrySettings.categoryId, leaf: true },
    parameterValues: new Map(retrySettings.parameters.map(({ id, value }) => [id, value])),
  }]] : []))
  const [accountOpen, setAccountOpen] = useState(new Map<string, boolean>())
  const [shippingRates, setShippingRates] = useState(() => new Map<string, string>(retrySettings?.shippingRateId
    ? [[retrySettings.integrationId, retrySettings.shippingRateId]] : []))
  const [settingsError, setSettingsError] = useState<string>()
  const [addToBolma, setAddToBolma] = useState(false)
  const bolmaEnabled = Boolean(edit?.reservedCategories.length)
  const publishToBolma = canCreateDrafts && (addToBolma || bolmaEnabled) && fitments.length > 0
  const [bolmaLength, setBolmaLength] = useState<string>()
  const [bolmaWeight, setBolmaWeight] = useState<string>()
  const bolma = useProductCreateBolma(fitments, active && publishToBolma, edit?.reservedCategories)
  const entries = bolma.rows.flatMap(({ publication }) => publication ? [publication] : [])
  const incomplete = bolma.rows.find((row) => !row.publication)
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
      if (incomplete || !entries.length) return
      const measurements = bolmaMeasurementsSchema.safeParse({ length, weight })
      if (!measurements.success) {
        setSettingsError('Podaj prawidłową długość w cm (do dwóch miejsc po przecinku) i wagę w kg (do trzech).')
        return
      }
      bolmaPublication = { fitments: entries, ...measurements.data }
    }
    const offers: ProductCreateListingInput[] = []
    for (const { id, name, requiresListingShippingRate } of integrations) {
      const { category, parameterValues } = drafts.get(id) ?? edit?.defaults.get(id) ?? emptySettings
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
      {retrySettings === undefined && (!edit || canCreateDrafts) && <Card className="gap-0 py-0">
        <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Opcje publikacji</CardTitle></CardHeader>
        <CardContent className="space-y-3 py-4">
          {onPhotosSettingChange && <div className="flex items-start gap-2">
            <Checkbox id="include-photos-in-description" checked={includePhotosInDescription} onCheckedChange={onPhotosSettingChange}
              aria-describedby="include-photos-in-description-hint" className="mt-0.5" />
            <div className="space-y-1">
              <label htmlFor="include-photos-in-description" className="text-sm font-medium">Dołącz wszystkie zdjęcia do opisu</label>
              <p id="include-photos-in-description-hint" className="text-sm text-muted-foreground">
                Na Allegro i ERLI zdjęcia pojawią się pod opisem, jedno po drugim.
              </p>
            </div>
          </div>}
          {canCreateDrafts && <div className="flex items-start gap-2">
            <Checkbox id="publish-to-bolma" checked={bolmaEnabled || addToBolma} disabled={saving || bolmaEnabled || !fitments.length || edit?.missingModel}
              onCheckedChange={(checked) => { setAddToBolma(checked); setSettingsError(undefined) }} />
            <label htmlFor="publish-to-bolma" className="text-sm font-medium">{bolmaEnabled ? 'Produkt jest w katalogu Bolmy' : 'Dodaj produkt do katalogu Bolmy'}</label>
          </div>}
          {edit?.missingModel && <p className="text-sm text-muted-foreground">Bolma wymaga modelu dla każdego dopasowania bez wpisu.</p>}
          {edit && publishToBolma && <p className="text-sm text-muted-foreground">Wybierz kategorie dla wszystkich dopasowań bez wpisu. Po zapisaniu nie można wyłączyć Bolmy.</p>}
        </CardContent>
      </Card>}
      {publishToBolma && (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3">
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              Katalog Bolmy
              <span className="text-sm font-medium text-muted-foreground tabular-nums">Gotowe: {entries.length}/{fitments.length}</span>
            </CardTitle>
            <p className="text-sm text-muted-foreground">Każde dopasowanie wymaga osobnej kategorii. Zajęte typy produktu są ukryte.</p>
          </CardHeader>
          <CardContent className="divide-y">
            {bolma.rows.map(({ id, label, query, creating, branches, branchId, brand, brands, modelName, models,
              categoryId, available, automatic, taken, publication }) => (
              <fieldset key={id} className="min-w-0 space-y-3 py-4" aria-label={label}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium wrap-anywhere">{label}</p>
                    {primaryId === id && <p className="text-xs text-muted-foreground">Główne dopasowanie</p>}
                  </div>
                  {publication ? (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
                      <CircleCheck className="size-4" aria-hidden="true" />
                      {creating ? 'Nowa kategoria' : automatic ? 'Dopasowano automatycznie' : 'Wybrano kategorię'}
                    </span>
                  ) : query.isSuccess && (
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CircleDashed className="size-4" aria-hidden="true" /> Wymaga wyboru
                    </span>
                  )}
                </div>
                {query.isPending && <p role="status" className="text-sm">Wczytywanie kategorii Bolmy…</p>}
                {query.isError && <div className="space-y-2">
                  <p role="alert" className="text-sm text-destructive">{query.error.message}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => { void query.refetch() }}>Ponów pobieranie</Button>
                </div>}
                {query.isSuccess && <>
                  {taken && <p className="text-sm text-muted-foreground">
                    Kategoria jest już przypisana do innego pojazdu. Wybierz inną lub utwórz nową.
                  </p>}
                  <div className="flex items-center gap-2">
                    <Checkbox id={`create-bolma-${id}`} checked={creating} disabled={saving}
                      onCheckedChange={(checked) => bolma.select(id, checked ? { branchId: '' } : undefined)} />
                    <label htmlFor={`create-bolma-${id}`} className="text-sm font-medium">Utwórz kategorię dla tego pojazdu</label>
                  </div>
                  {creating ? (
                    <SearchableSelect label="Typ produktu" placeholder="Wybierz typ produktu" options={branches}
                      value={branchId} disabled={saving} onChange={(branchId) => bolma.select(id, { branchId })} />
                  ) : (
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="min-w-0 space-y-1">
                        <label htmlFor={`bolma-brand-${id}`} className="text-sm font-medium">Marka</label>
                        <SearchableSelect id={`bolma-brand-${id}`} placeholder="Wybierz markę" options={brands}
                          value={brand} disabled={saving} clearable
                          onChange={(brand) => bolma.select(id, { brand, model: '', categoryId: '' })} />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <label htmlFor={`bolma-model-${id}`} className="text-sm font-medium">Model</label>
                        <SearchableSelect id={`bolma-model-${id}`} placeholder="Wybierz model" options={models}
                          value={modelName} disabled={saving || !brand} clearable
                          onChange={(model) => bolma.select(id, { brand, model, categoryId: '' })} />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <label htmlFor={`bolma-type-${id}`} className="text-sm font-medium">Typ produktu</label>
                        <SearchableSelect id={`bolma-type-${id}`} placeholder="Wybierz typ produktu" options={available}
                          value={categoryId} disabled={saving || !modelName || !available.length} clearable
                          onChange={(categoryId) => bolma.select(id, { brand, model: modelName, categoryId })} />
                      </div>
                    </div>
                  )}
                </>}
              </fieldset>
            ))}
          </CardContent>
          <CardContent className="space-y-3 border-t py-4">
            <p className="text-sm font-medium">Długość i waga dla {bolmaEnabled ? 'nowych' : 'wszystkich'} wpisów</p>
            {bolmaEnabled && <p className="text-sm text-muted-foreground">
              Jeśli zmieniasz też długość lub wagę w danych produktu, podana tutaj wartość zmienionego pola trafi do wszystkich wpisów w Bolmie.
            </p>}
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
      {!edit && !canCreateDrafts && <p className="text-sm text-muted-foreground">Masz możliwość zapisania produktu w Behemocie. Tworzenie szkiców wymaga uprawnień do integracji.</p>}
      {!edit && canCreateDrafts && integrations.length === 0 && (
        <p className="text-sm text-muted-foreground">Brak włączonych kont Allegro, ERLI lub eMAG.</p>
      )}
      {integrations.map((integration, index) => (
        <ProductCreateListingSettings key={integration.id} integration={integration} active={active}
          open={accountOpen.get(integration.id) ?? (index === 0)} onOpenChange={(open) => changeAccountOpen(integration.id, open)}
          settings={drafts.get(integration.id) ?? edit?.defaults.get(integration.id) ?? emptySettings} onChange={(value) => setDrafts((current) => new Map(current).set(integration.id, value))}
          shippingRate={shippingRates.get(integration.id) ?? ''}
          onShippingRateChange={(value) => setShippingRates((current) => new Map(current).set(integration.id, value))} />
      ))}
      {publishToBolma && incomplete && <p role="status" className="text-sm text-muted-foreground">
        {incomplete.query.isPending ? 'Wczytywanie kategorii Bolmy…' : `Uzupełnij kategorię Bolmy dla pojazdu ${incomplete.label}.`}
      </p>}
      {settingsError && <p role="alert" className="text-sm text-destructive">{settingsError}</p>}
      <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onBack} disabled={saving}><ArrowLeft aria-hidden="true" /> {retrySettings === undefined ? 'Wróć do danych produktu' : 'Wróć do produktu'}</Button>
        <Button type="button" onClick={save} disabled={saving || edit?.blocked || (publishToBolma && (Boolean(incomplete) || !entries.length))}>
          {saving ? 'Zapisywanie…' : retrySettings !== undefined ? 'Zapisz i ponów tworzenie szkicu' : integrations.length ? 'Zapisz produkt i przygotuj szkice' : edit ? 'Zapisz produkt i oferty' : 'Zapisz produkt'}
        </Button>
      </div>
    </div>
  )
}
