import { ArrowRight, Car, ListChecks, LockKeyhole, Plus, Trash2 } from 'lucide-react'
import { useState, type Dispatch, type SetStateAction } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Spinner } from '@/components/ui/spinner'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { useProductFitmentCatalog } from '@/hooks/product-form/useProductFitmentCatalog'
import { useAccess } from '@/hooks/useAccess'
import { VehicleEditorDialog } from '@/pages/vehicles/components/VehicleEditorDialog'
import { getVehicleLabel } from '@/pages/vehicles/vehicle.utils'
import type { ProductCreateFitment, ProductFitment } from '@/types/products/product.types'
import type { VehicleEditorState, VehicleRecord } from '@/types/vehicles/vehicle.types'

export function ProductCreateFitmentsStep({ active, fitments, setFitments, primaryId, setPrimaryId, lockedIds, brandFitments = [], onNext }: {
  active: boolean
  fitments: ProductCreateFitment[]
  setFitments: Dispatch<SetStateAction<ProductCreateFitment[]>>
  primaryId?: string
  setPrimaryId: (id: string | undefined) => void
  lockedIds?: ReadonlySet<string>
  brandFitments?: ProductFitment[]
  onNext: () => void
}) {
  const { requirePrivilege } = useAccess()
  const [brandId, setBrandId] = useState('')
  const [modelId, setModelId] = useState('')
  const [production, setProduction] = useState('')
  const [editor, setEditor] = useState<VehicleEditorState | null>(null)
  const { brands, models, generations, canReadModels, canReadGenerations } = useProductFitmentCatalog(brandId, modelId)

  const brand = brands.data?.find(({ id }) => id === brandId)
  const model = models.data?.find(({ id }) => id === modelId)
  const generation = generations.data?.find(({ id }) => id === production)
  const modelFitments = fitments.filter((fitment) => fitment.model.id === modelId)
  const overlap = modelFitments.some((fitment) => !fitment.generation || production === 'all' || fitment.generation.id === production)
  const failedQuery = (brands.isError && brands) || (brandId && models.isError && models)
    || (modelId && canReadGenerations && generations.isError && generations)
  const fitmentCount = fitments.length + brandFitments.length

  function chooseBrand(id: string) {
    setBrandId(id)
    chooseModel('')
  }

  function chooseModel(id: string) {
    setModelId(id)
    setProduction('')
  }

  function selectSavedVehicle(record: VehicleRecord) {
    switch (record.type) {
      case 'brand':
        chooseBrand(record.item.id)
        break
      case 'model':
        chooseModel(record.item.id)
        break
      case 'generation':
        setProduction(record.item.id)
        break
    }
  }

  function addFitment() {
    if (!model || (production !== 'all' && !generation) || overlap) return
    setFitments((current) => [...current, { id: generation?.id ?? model.id, model, generation: generation ?? null }])
    setProduction('')
  }

  return (
    <div hidden={!active} className={active ? 'space-y-4 xl:grid xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:items-start xl:gap-4 xl:space-y-0' : undefined}>
      <Card className="gap-0 py-0">
        <CardHeader className="border-b bg-muted/40 py-3">
          <CardTitle className="flex items-center gap-2 text-base"><Car className="size-4 text-primary" aria-hidden="true" /> Dodaj dopasowanie</CardTitle>
        </CardHeader>
        <CardContent className="@container space-y-4 py-4">
          <p className="max-w-3xl text-sm text-muted-foreground">
            Wybierz markę, model i roczniki, do których pasuje część.
          </p>
          {!canReadModels ? (
            <p role="alert" className="text-sm text-destructive">Do wyboru dopasowań potrzebujesz dostępu do listy marek i modeli.</p>
          ) : (
            <>
              <div className="grid items-start gap-4 @xl:grid-cols-3">
                <div className="space-y-2">
                  <label htmlFor="fitment-brand" className="text-sm font-medium">Marka samochodu</label>
                  <SearchableSelect id="fitment-brand" value={brandId} clearable
                    placeholder="Wpisz nazwę marki"
                    disabled={brands.isPending || (brands.isError && !brands.data)} onChange={chooseBrand}
                    options={(brands.data ?? []).map(({ id, name }) => ({ id, label: name }))} />
                  {brands.isPending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner aria-hidden="true" /> Wczytywanie marek…</p>}
                  {brands.isSuccess && requirePrivilege(`${ENTITIES.CAR_BRAND}:${ACTIONS.CREATE}`) && (
                    <Button type="button" variant="link" size="sm" className="h-auto px-0"
                      onClick={() => setEditor({ type: 'brand' })}>Dodaj brakującą markę</Button>
                  )}
                </div>
                <div className="space-y-2">
                  <label htmlFor="fitment-model" className="text-sm font-medium">Model samochodu</label>
                  <SearchableSelect id="fitment-model" value={modelId} clearable
                    placeholder={brand ? 'Wpisz nazwę modelu' : 'Najpierw wybierz markę'}
                    disabled={!brand || models.isPending || (models.isError && !models.data)} onChange={chooseModel}
                    options={(models.data ?? []).map(({ id, name }) => ({ id, label: name }))} />
                  {brand && models.isPending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner aria-hidden="true" /> Wczytywanie modeli…</p>}
                  {brand && models.isSuccess && requirePrivilege(`${ENTITIES.CAR_MODEL}:${ACTIONS.CREATE}`) && (
                    <Button type="button" variant="link" size="sm" className="h-auto px-0"
                      onClick={() => setEditor({ type: 'model', carBrand: brand })}>Dodaj brakujący model</Button>
                  )}
                </div>
                <div className="space-y-2">
                  <label htmlFor="fitment-production" className="text-sm font-medium">Roczniki, do których pasuje</label>
                  <NativeSelect id="fitment-production" className="w-full" disabled={!model} value={production}
                    onChange={(event) => setProduction(event.target.value)}>
                    <NativeSelectOption value="">{model ? 'Wybierz roczniki' : 'Najpierw wybierz model'}</NativeSelectOption>
                    <NativeSelectOption value="all">Wszystkie roczniki tego modelu</NativeSelectOption>
                    {canReadGenerations && generations.data?.map((item) => (
                      <NativeSelectOption key={item.id} value={item.id}>{getVehicleLabel({ type: 'generation', item })}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {model && canReadGenerations && generations.isPending && (
                    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner aria-hidden="true" /> Wczytywanie roczników…</p>
                  )}
                  {model && canReadGenerations && generations.isSuccess && requirePrivilege(`${ENTITIES.CAR_GENERATION}:${ACTIONS.CREATE}`) && (
                    <Button type="button" variant="link" size="sm" className="h-auto px-0"
                      onClick={() => setEditor({ type: 'generation', carModel: model })}>Dodaj brakujące roczniki</Button>
                  )}
                </div>
              </div>
              {failedQuery && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p role="alert" className="text-sm text-destructive">{failedQuery.error?.message}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => { void failedQuery.refetch() }}>Ponów pobieranie</Button>
                </div>
              )}
              {production && overlap && (
                <p role="status" className="text-sm text-muted-foreground">
                  {production === 'all' && modelFitments.every((fitment) => fitment.generation)
                    ? lockedIds
                      ? 'Na liście są już wybrane roczniki tego modelu. Wybierz inny zakres.'
                      : 'Na liście są już wybrane roczniki tego modelu. Usuń je, jeśli chcesz wskazać wszystkie roczniki.'
                    : 'To dopasowanie jest już uwzględnione na liście.'}
                </p>
              )}
              <Button type="button" variant="outline" disabled={!model || (production !== 'all' && !generation) || overlap} onClick={addFitment}>
                <Plus aria-hidden="true" /> Dodaj dopasowanie
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b bg-muted/40 py-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ListChecks className="size-4 text-primary" aria-hidden="true" /> Wybrane dopasowania ({fitmentCount})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 py-4">
          {lockedIds && lockedIds.size > 0 && (
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Zapisane dopasowania są chronione przed usunięciem ze względu na powiązane oferty.
            </p>
          )}
          {fitmentCount === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Wybierz pojazd, aby dodać pierwsze dopasowanie.</p> : (
            <ul className="divide-y" aria-label="Wybrane dopasowania">
              {brandFitments.map(({ id, carBrand }) => (
                <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <p className="font-medium">{carBrand?.name ?? 'Dopasowanie bez modelu'}</p>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="radio" name="primary-fitment" checked={id === primaryId} onChange={() => setPrimaryId(id)}
                      aria-label={`Ustaw jako główne dopasowanie: ${carBrand?.name ?? 'bez modelu'}`} className="accent-primary" />
                    Główne dopasowanie
                  </label>
                </li>
              ))}
              {fitments.map(({ id, model, generation }) => {
                const name = `${model.carBrand.name} ${model.name}`
                const years = generation ? getVehicleLabel({ type: 'generation', item: generation }) : 'Wszystkie roczniki'
                return (
                  <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 wrap-anywhere">
                      <p className="font-medium">{name}</p>
                      <p className="text-sm text-muted-foreground">{years}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input type="radio" name="primary-fitment" checked={id === primaryId} onChange={() => setPrimaryId(id)}
                          aria-label={`Ustaw jako główne dopasowanie: ${name}, ${years}`} className="accent-primary" />
                        Główne dopasowanie
                      </label>
                      {!lockedIds?.has(id) && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Usuń dopasowanie: ${name}, ${years}`}
                        onClick={() => {
                          setFitments((current) => current.filter((fitment) => fitment.id !== id))
                          if (id === primaryId) setPrimaryId(undefined)
                        }}>
                        <Trash2 aria-hidden="true" />
                      </Button>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="flex justify-end rounded-xl border bg-card p-3 xl:col-span-2">
        <Button type="button" disabled={!lockedIds && fitments.length === 0} onClick={onNext}>
          Dalej do danych produktu <ArrowRight aria-hidden="true" />
        </Button>
      </div>
      {editor && <VehicleEditorDialog editor={editor} onClose={() => setEditor(null)} onSaved={selectSavedVehicle} />}
    </div>
  )
}
