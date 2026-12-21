import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, ChevronDown, Store } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { productApiClient } from '@/api/products/ProductApiClient'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { ProductCreateDetailsStep } from '@/components/shared/product-form/details/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from '@/components/shared/product-form/fitments/ProductCreateFitmentsStep'
import { ProductFormProgress, type ProductFormStep } from '@/components/shared/product-form/ProductFormProgress'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { ProductConflictForm } from './components/ProductConflictForm'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Spinner } from '@/components/ui/spinner'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { supportsProductPublication } from '@/pages/product-details/product.utils'
import { ProductCreateListingsStep } from '@/pages/product-create/components/offers/ProductCreateListingsStep'
import { productEditDetailsSchema, type ProductCreateDetails, type ProductCreateDetailsForm } from '@/types/products/product.schema'
import type { Product, ProductBolmaPublication, ProductCreateEmagTranslation, ProductCreateFitment, ProductCreateListingInput, ProductCreateOfferSettings, ProductExternalListing, ProductUpdateInput } from '@/types/products/product.types'
import { ProductEditListingSettings } from './components/offers/ProductEditListingSettings'
import { useProductEditListings } from './hooks/useProductEditListings'
import type { ProductEditListingChange, ProductEditListingOptions } from './types/productEditListings.types'

export function ProductEditPage() {
  const { id } = useParams()
  const { state } = useLocation()
  const { requirePrivilege } = useAccess()
  const canEdit = requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.PRODUCT}:${ACTIONS.UPDATE}`)
  const product = useQuery({
    queryKey: ['products', id],
    queryFn: ({ signal }) => productApiClient.get(id!, signal),
    enabled: canEdit && z.uuid().safeParse(id).success,
    retry: false,
  })
  if (!canEdit) return <Navigate to="/forbidden" replace />
  if (!z.uuid().safeParse(id).success) return <p role="alert">Niepoprawny identyfikator produktu.</p>
  if (product.error && !product.data) return <div className="space-y-3">
    <p role="alert" className="text-destructive">{product.error.message}</p>
    <Button type="button" variant="outline" onClick={() => { void product.refetch() }}>Ponów odczyt</Button>
  </div>
  if (!product.data) return <ListSkeleton message="Wczytywanie produktu…" />
  if (product.data.deletionStatus || product.data.isLegacy || !product.data.isManagedByBehemot) return <Navigate to={`/products/${id}`} replace />
  const retryListingId = typeof state?.retryListingId === 'string' ? state.retryListingId : undefined
  const listings = product.data.externalListings
  const failed = product.data.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED
    || listings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)
  if (product.data.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.PENDING
    || (failed && !requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`))
    || listings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)) {
    return <Navigate to={`/products/${id}`} replace />
  }
  if (retryListingId) {
    const target = listings.find(({ id, syncStatus }) => id === retryListingId && syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)
    if (!target?.integration.isEnabled || !supportsProductPublication(target.channel)
      || !requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) || !requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)) {
      return <Navigate to={`/products/${id}`} replace />
    }
    return <ProductConflictForm key={target.id} product={product.data} listing={target} />
  }
  return <ProductEditForm key={product.data.id} product={product.data} retryFailures={failed} />
}

function ProductEditForm({ product, retryFailures }: { product: Product; retryFailures: boolean }) {
  const [original] = useState(product)
  const heading = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<ProductFormStep>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>(() => original.productFitments.flatMap((fitment) =>
    fitment.carModel ? [{ id: fitment.id, model: fitment.carModel, generation: fitment.carGeneration }] : [],
  ))
  const [primaryId, setPrimaryId] = useState(original.primaryFitment?.id)
  const [includePhotosInDescription, setIncludePhotosInDescription] = useState(original.includePhotosInDescription ?? false)
  const [details, setDetails] = useState<ProductCreateDetails>()
  const [translations, setTranslations] = useState<ProductCreateEmagTranslation[]>()
  const [listingChanges, setListingChanges] = useState(new Map<string, { changes: ProductEditListingChange[]; invalid: boolean }>())
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canEditOffers = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const linked = original.externalListings.filter(({ externalId }) => externalId)
  const listings = canEditOffers ? linked.filter(({ integration, channel, syncStatus }) =>
    integration.isEnabled && syncStatus !== INTEGRATION_SYNC_STATUSES.PENDING && channel !== MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) : []
  const listingOptions = useProductEditListings(listings)
  const contentLocked = linked.length !== listings.length
  const priceLocked = contentLocked || listingOptions.some(({ data, isError }, index) =>
    !data?.canEditPrice && !(isError && listings[index].syncStatus === INTEGRATION_SYNC_STATUSES.FAILED))
  const accounts = new Map<string, { listing: ProductExternalListing; query: (typeof listingOptions)[number] }[]>()
  listings.forEach((listing, index) => {
    const entry = { listing, query: listingOptions[index] }
    const account = accounts.get(listing.integrationId)
    if (account) account.push(entry)
    else accounts.set(listing.integrationId, [entry])
  })
  const lockedIds = new Set(original.productFitments.map(({ id }) => id))
  const brandFitments = original.productFitments.filter(({ carModel }) => !carModel)
  const added = fitments.filter(({ id }) => !lockedIds.has(id))
  const linkedToBolma = new Set(original.bolmaListings.flatMap(({ fitmentIds }) => fitmentIds))
  const missingBolma = fitments.filter(({ id }) => !linkedToBolma.has(id))
  const missingModel = brandFitments.some(({ id }) => !linkedToBolma.has(id))
  const availableAccounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: canEditOffers && added.length > 0,
    retry: false,
  })
  const integrations = added.length && canEditOffers
    ? availableAccounts.data?.filter(({ isEnabled, channel }) => isEnabled && supportsProductPublication(channel)) ?? [] : []
  const incomplete = integrations.filter(({ publicationDefaultsConfigured }) => publicationDefaultsConfigured === false)
  const hasEmag = integrations.some(({ channel }) => channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG)
  const checkingAccounts = added.length > 0 && canEditOffers && (availableAccounts.isFetching || !availableAccounts.isSuccess)
  const defaults = new Map<string, ProductCreateOfferSettings>()
  for (const { id } of integrations) {
    const offers = accounts.get(id)?.map(({ query }) => query.data) ?? []
    const first = offers[0]
    if (!first?.category || !offers.every((offer) => offer?.category?.id === first.category?.id)) continue
    const category = first.category
    const parameterValues = new Map(first.parameters.flatMap(({ key, id, value }) => {
      if (!value || !offers.every((offer) => JSON.stringify(offer?.parameters.find((field) => field.key === key)?.value) === JSON.stringify(value))) return []
      return [[id, value] as const]
    }))
    defaults.set(id, { category: { id: category.id, name: category.name ?? category.id, leaf: true }, parameterValues })
  }
  const mainFitmentId = [...fitments, ...brandFitments].some(({ id }) => id === primaryId)
    ? primaryId : fitments[0]?.id ?? brandFitments[0]?.id
  const initialValues: ProductCreateDetailsForm = {
    customName: original.customName ?? '', sku: original.sku, ean: original.ean ?? '', oem: original.oem.join(', '),
    internalNote: original.internalNote ?? '', side: original.side ?? '', price: original.price ?? '',
    quantity: String(original.quantity ?? 0), warehouseId: original.warehouse?.id ?? '',
    warehouseLocation: original.warehouseLocation ?? '', weight: original.weight ?? '', length: original.length ?? '',
    width: original.width ?? '', height: original.height ?? '', producerId: original.producer?.id ?? '',
    departmentId: original.department?.id ?? '', listingTemplateId: original.listingTemplate?.id ?? '', photos: original.imagesUrls,
  }
  const save = useMutation({
    mutationFn: async ({ settings, bolmaPublication }: { settings: ProductCreateListingInput[]; bolmaPublication?: ProductBolmaPublication }) => {
      if (!details) throw new Error('Uzupełnij dane produktu.')
      if (hasEmag && !translations) throw new Error('Wróć do danych produktu i przygotuj tłumaczenia dla nowych dopasowań.')
      const changes = [...listingChanges.values()].flatMap((group) =>
        group.changes.map(({ listing, input }) => ({ listingId: listing.id, input })))
      const { photos, quantity: _quantity, ...data } = details
      const productFitments: ProductUpdateInput['productFitments'] = [
        ...fitments.map(({ id, model, generation }) => ({
          id: lockedIds.has(id) ? id : undefined, carBrandId: model.carBrand.id, carModelId: model.id,
          carGenerationId: generation?.id ?? null, isPrimary: id === mainFitmentId,
        })),
        ...brandFitments.map(({ id, carBrand }) => ({
          id, carBrandId: carBrand?.id ?? null, carModelId: null, carGenerationId: null, isPrimary: id === mainFitmentId,
        })),
      ]
      const initialDetails = productEditDetailsSchema.safeParse(initialValues)
      const fitmentsChanged = mainFitmentId !== original.primaryFitment?.id || added.length > 0
      const photosSettingChanged = includePhotosInDescription !== (original.includePhotosInDescription ?? false)
      if (retryFailures || bolmaPublication || changes.length || fitmentsChanged || photosSettingChanged || !initialDetails.success || JSON.stringify(details) !== JSON.stringify(initialDetails.data)) {
        const updated = await productApiClient.update(original.id, {
          ...data, includePhotosInDescription, listingChanges: changes, productFitments: fitmentsChanged ? productFitments : undefined, descriptionImagesUrls: original.descriptionImagesUrls,
          bolmaPublication, listingCreation: settings.length ? { integrations: settings, emagTranslations: translations } : undefined,
        }, photos)
        queryClient.setQueryData(['products', original.id], updated)
        void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
        return updated
      }
      return original
    },
    onSuccess: (updated) => {
      const updating = updated.externalListings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)
      if (updated.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED) {
        toast.add({ type: 'error', title: 'Zapisano produkt, ale aktualizacja Bolmy nie powiodła się.', description: updated.bolmaLastError ?? undefined })
      } else if (updated.externalListings.some(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.FAILED)) {
        toast.add({ type: 'error', title: 'Zapisano produkt. Sprawdź błędy przy ofertach.' })
      } else if (integrations.length) {
        toast.add({ type: 'success', title: 'Zapisano produkt i zlecono przygotowanie szkiców dla nowych dopasowań.' })
      } else {
        toast.add({ type: 'success', title: updating ? 'Zapisano produkt i zlecono aktualizację ofert.' : 'Zapisano edycję produktu.' })
      }
      void navigate(`/products/${original.id}`, { replace: true })
    },
    retry: false,
  })
  const listingPending = listingOptions.some(({ isPending }) => isPending)
  const invalid = [...listingChanges.values()].some((group) => group.invalid)

  function changeStep(nextStep: ProductFormStep) {
    setStep(nextStep)
    heading.current?.focus()
  }

  return (
    <div className="space-y-5">
      {step === 'fitments' ? (
        <Button nativeButton={false} variant="ghost" size="sm" render={<Link to={`/products/${original.id}`} />}>
          <ArrowLeft aria-hidden="true" /> Wróć do produktu
        </Button>
      ) : (
        <Button type="button" variant="ghost" size="sm" disabled={save.isPending}
          onClick={() => changeStep(step === 'listings' ? 'details' : 'fitments')}>
          <ArrowLeft aria-hidden="true" /> {step === 'listings' ? 'Wróć do danych produktu' : 'Wróć do dopasowań'}
        </Button>
      )}
      <div ref={heading} tabIndex={-1} className="outline-none">
        <PageHeader title="Edytuj produkt i oferty" description={original.customName ?? original.title ?? original.sku} />
      </div>
      {retryFailures && <div role="status" className="space-y-1 rounded-xl border bg-card p-4 text-sm">
        <p className="font-medium">Zapis ponowi również nieudane synchronizacje na włączonych kontach.</p>
        <p className="text-muted-foreground">Popraw dane wspólne w formularzu produktu. Parametry ofert zmienisz w ostatnim kroku.</p>
        {original.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED && <p>Bolma · {original.bolmaLastError}</p>}
        {original.externalListings.filter(({ syncStatus }) => syncStatus === INTEGRATION_SYNC_STATUSES.FAILED).map((listing) => (
          <p key={listing.id} className="wrap-anywhere">{listing.integration.name} · {listing.externalId ?? 'Szkic'} · {listing.lastError}
            {!listing.integration.isEnabled && ' Włącz konto, aby ponowić synchronizację.'}</p>
        ))}
      </div>}
      <ProductFormProgress step={step} />
      <ProductCreateFitmentsStep active={step === 'fitments'} fitments={fitments} setFitments={setFitments}
        primaryId={mainFitmentId} setPrimaryId={setPrimaryId} lockedIds={lockedIds} brandFitments={brandFitments}
        onNext={() => changeStep('details')} />
      {linked.length > 0 && !contentLocked && step === 'details' && (
        <p className="text-sm text-muted-foreground">
          Behemot wygeneruje tytuły i opisy dla każdego dopasowania i wyśle zmiany do powiązanych ofert.
          {original.priceInListingContent && ' Obecny szablon zawiera cenę produktu.'}
        </p>
      )}
      {step !== 'fitments' && checkingAccounts && <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
        {availableAccounts.isError ? <>
          <p role="alert">{availableAccounts.error.message}</p>
          <Button type="button" variant="outline" onClick={() => { void availableAccounts.refetch() }}>Ponów pobieranie kont</Button>
        </> : <p role="status">Sprawdzanie kont dla nowych dopasowań…</p>}
      </div>}
      <ProductCreateDetailsStep active={step === 'details'} fitments={fitments} primaryId={mainFitmentId} checkingAccounts={checkingAccounts}
        initialValues={initialValues} hasEmagIntegrations={hasEmag} emagFitments={added} contentLocked={contentLocked} priceLocked={priceLocked}
        onBack={() => changeStep('fitments')} onNext={(value, translations) => {
          setDetails(value)
          setTranslations(translations)
          changeStep('listings')
        }} />
      <div hidden={step !== 'listings'} className="space-y-4">
        {added.length > 0 && <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
          <h2 className="font-semibold">Nowe dopasowania: {added.length}</h2>
          {!canEditOffers ? <p role="alert">Dodanie dopasowań wymaga uprawnień do integracji.</p>
            : integrations.length ? <p>Powstaną szkice na wszystkich aktywnych kontach Allegro, ERLI i eMAG. Ustawienia konta dotyczą wszystkich nowych dopasowań. Sprawdź wspólne wartości z istniejących ofert i uzupełnij brakujące pola.</p>
              : checkingAccounts ? null
              : <p>Brak aktywnych kont do tworzenia szkiców.</p>}
          {incomplete.length > 0 && <p role="alert" className="text-destructive">Uzupełnij ustawienia publikacji na kontach: {incomplete.map(({ name }) => name).join(', ')}.</p>}
          {listingPending && <p role="status">Wczytywanie ustawień istniejących ofert…</p>}
        </div>}
        {!added.length && accounts.size === 0 && <p className="rounded-xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
          {canEditOffers ? 'Brak ofert do edycji na włączonych kontach.' : 'Edycja ustawień ofert wymaga dostępu do integracji.'}
        </p>}
        {details && (!added.length || listingChanges.size > 0) && [...accounts].map(([accountId, entries], index) => {
          const { integration, channel } = entries[0].listing
          const pending = entries.some(({ query }) => query.isPending)
          const failures = entries.filter(({ query }) => query.isError && !query.data)
          const groups = new Map<string, ProductEditListingOptions[]>()
          for (const { query: { data } } of entries) {
            if (!data) continue
            const key = JSON.stringify([accountId, data.category?.id ?? null, data.category ? null : data.listing.id])
            const group = groups.get(key)
            if (group) group.push(data)
            else groups.set(key, [data])
          }
          return (
            <Card key={accountId} className="gap-0 py-0">
              <Collapsible defaultOpen={index === 0}>
                <CardTitle>
                  <CollapsibleTrigger render={<Button type="button" variant="ghost"
                    className="group/account h-auto min-h-12 w-full justify-start gap-3 rounded-none px-4 py-3 text-left whitespace-normal" />}>
                    <Store className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block wrap-anywhere text-base font-semibold">{MARKETPLACE_INTEGRATION_CHANNEL_LABELS[channel]} · {integration.name}</span>
                      {failures.length > 0 ? <span className="block text-sm text-destructive group-aria-expanded/account:hidden">Błąd pobierania ustawień</span>
                        : pending && <span className="flex items-center gap-2 text-sm text-muted-foreground group-aria-expanded/account:hidden">
                          <Spinner aria-hidden="true" /> Wczytywanie ustawień…
                        </span>}
                    </span>
                    <ChevronDown aria-hidden="true" className="shrink-0 text-muted-foreground group-aria-expanded/account:rotate-180" />
                  </CollapsibleTrigger>
                </CardTitle>
                <CollapsibleContent keepMounted className="border-t">
                  <CardContent className="space-y-3 py-4">
                    {pending && <p role="status" className="flex items-center gap-2 rounded-lg bg-muted/50 p-3 font-medium">
                      <Spinner className="shrink-0 text-primary" aria-hidden="true" /> Wczytywanie ustawień ofert…
                    </p>}
                    {failures.length > 0 && <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                      <div role="alert" className="space-y-2">
                        <p className="flex items-center gap-2 font-semibold text-destructive">
                          <AlertCircle className="size-4 shrink-0" aria-hidden="true" /> Nie udało się wczytać ustawień konta
                        </p>
                        <ul className="space-y-1">
                          {failures.map(({ listing, query }) => <li key={listing.id} className="wrap-anywhere">{listing.externalId} · {query.error?.message}</li>)}
                        </ul>
                        <p className="text-muted-foreground">Możesz zapisać ustawienia pozostałych kont i dane produktu.</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" disabled={save.isPending}
                        onClick={() => { void Promise.all(failures.map(({ query }) => query.refetch())) }}>Ponów pobieranie</Button>
                    </div>}
                    {!pending && !failures.length && [...groups].map(([key, offers]) => (
                      <ProductEditListingSettings key={key} offers={offers} saving={save.isPending}
                        onChange={(changes, invalid) => setListingChanges((current) => new Map(current).set(key, { changes, invalid }))} />
                    ))}
                  </CardContent>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          )
        })}
        {(invalid || save.error) && <div role="alert" className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {invalid && <p>Uzupełnij wymagane wartości i obie granice edytowanych zakresów.</p>}
          {save.error && <p className="whitespace-pre-line wrap-anywhere">{save.error.message}</p>}
        </div>}
        <ProductCreateListingsStep active={step === 'listings'} integrations={integrations} canCreateDrafts={canEditOffers}
          includePhotosInDescription={includePhotosInDescription} onPhotosSettingChange={contentLocked ? undefined : setIncludePhotosInDescription}
          fitments={missingBolma} primaryId={mainFitmentId} details={details} saving={save.isPending}
          edit={{
            reservedCategories: original.bolmaListings.map(({ categoryId }) => categoryId), defaults, missingModel,
            blocked: checkingAccounts || invalid || listingPending || incomplete.length > 0
              || (added.length > 0 && (!canEditOffers || (missingModel && original.bolmaListings.length > 0))),
          }}
          onBack={() => changeStep('details')} onSave={(settings, bolmaPublication) => save.mutate({ settings, bolmaPublication })} />
      </div>
    </div>
  )
}
