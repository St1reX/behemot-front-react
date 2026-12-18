import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, ChevronDown, Save, Store } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { ProductCreateDetailsStep } from '@/components/shared/product-form/details/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from '@/components/shared/product-form/fitments/ProductCreateFitmentsStep'
import { ProductFormProgress, type ProductFormStep } from '@/components/shared/product-form/ProductFormProgress'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Spinner } from '@/components/ui/spinner'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { MARKETPLACE_INTEGRATION_CHANNEL_LABELS, MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { supportsProductPublication } from '@/pages/product-details/product.utils'
import { productEditDetailsSchema, type ProductCreateDetails, type ProductCreateDetailsForm } from '@/types/products/product.schema'
import type { Product, ProductCreateFitment, ProductExternalListing, ProductUpdateInput } from '@/types/products/product.types'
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
  if (product.data.isLegacy || !product.data.isManagedByBehemot) return <Navigate to={`/products/${id}`} replace />
  const retryListingId = typeof state?.retryListingId === 'string' ? state.retryListingId : undefined
  return <ProductEditForm key={product.data.id} product={product.data} retryListingId={retryListingId} />
}

function ProductEditForm({ product, retryListingId }: { product: Product; retryListingId?: string }) {
  const [original] = useState(product)
  const heading = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<ProductFormStep>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>(() => original.productFitments.flatMap((fitment) =>
    fitment.carModel ? [{ id: fitment.id, model: fitment.carModel, generation: fitment.carGeneration }] : [],
  ))
  const [primaryId, setPrimaryId] = useState(original.primaryFitment?.id)
  const [details, setDetails] = useState<ProductCreateDetails>()
  const [listingChanges, setListingChanges] = useState(new Map<string, { changes: ProductEditListingChange[]; invalid: boolean }>())
  const [catalogueHandled, setCatalogueHandled] = useState(false)
  const [confirmMissingAllegroDraft, setConfirmMissingAllegroDraft] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canEditOffers = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const draftToRetry = canEditOffers && retryListingId ? original.externalListings.find(({ id, externalId, integration, channel, syncStatus }) =>
    id === retryListingId && !externalId && integration.isEnabled && supportsProductPublication(channel)
    && (syncStatus === INTEGRATION_SYNC_STATUSES.FAILED || syncStatus === INTEGRATION_SYNC_STATUSES.PENDING)) : undefined
  const draftInfo = useQuery({
    queryKey: ['product-listing-draft-settings', original.id, draftToRetry?.id],
    queryFn: ({ signal }) => {
      if (!draftToRetry) throw new Error('Szkic jest niedostępny.')
      return productApiClient.getListingDraftSettings(original.id, draftToRetry.id, signal)
    },
    enabled: Boolean(draftToRetry),
    retry: false,
  })
  const retryAfterSave = Boolean(draftToRetry && draftInfo.data?.hasSettings && !draftInfo.isError)
  const listings = canEditOffers ? original.externalListings.filter(({ integration, externalId, channel }) =>
    integration.isEnabled && externalId && channel !== MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) : []
  const listingOptions = useProductEditListings(listings)
  const accounts = new Map<string, { listing: ProductExternalListing; query: (typeof listingOptions)[number] }[]>()
  listings.forEach((listing, index) => {
    const entry = { listing, query: listingOptions[index] }
    const account = accounts.get(listing.integrationId)
    if (account) account.push(entry)
    else accounts.set(listing.integrationId, [entry])
  })
  const lockedIds = new Set(original.productFitments.map(({ id }) => id))
  const brandFitments = original.productFitments.filter(({ carModel }) => !carModel)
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
    mutationFn: async () => {
      if (!details) throw new Error('Uzupełnij dane produktu.')
      if (!catalogueHandled) {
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
        const fitmentsChanged = mainFitmentId !== original.primaryFitment?.id || fitments.some(({ id }) => !lockedIds.has(id))
        if (fitmentsChanged || !initialDetails.success || JSON.stringify(details) !== JSON.stringify(initialDetails.data)) {
          const updated = await productApiClient.update(original.id, {
            ...data, productFitments: fitmentsChanged ? productFitments : undefined, descriptionImagesUrls: original.descriptionImagesUrls,
          }, photos)
          queryClient.setQueryData(['products', original.id], updated)
          void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
        }
        setCatalogueHandled(true)
      }

      const failures: string[] = []
      for (const { changes } of listingChanges.values()) {
        for (const { listing, input } of changes) {
          try {
            const result = await marketplaceOffersApiClient.updateListing(listing.integrationId, listing.id, input)
            queryClient.setQueryData(['marketplace-listing-details', listing.integrationId, listing.id], result)
            void queryClient.invalidateQueries({ queryKey: ['product-edit-listing', listing.integrationId, listing.id], refetchType: 'none' })
            setListingChanges((current) => new Map([...current].map(([key, group]) => [key, {
              ...group, changes: group.changes.filter((change) => change.listing.id !== listing.id),
            }])))
          } catch (error) {
            failures.push(`${listing.integration.name} · ${listing.externalId}: ${error instanceof Error ? error.message : 'Błąd zapisu oferty.'}`)
          }
        }
      }
      if (failures.length) throw new Error(`Nie udało się zapisać poniższych ofert:\n${failures.join('\n')}`)
      if (draftToRetry && retryAfterSave) {
        try {
          const updated = await productApiClient.retryListingDraft(original.id, draftToRetry.id, { confirmMissingAllegroDraft })
          queryClient.setQueryData(['products', original.id], updated)
          void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
          const queued = updated.externalListings.some(({ id, syncStatus }) => id === draftToRetry.id && syncStatus !== INTEGRATION_SYNC_STATUSES.FAILED)
          return { queued }
        } catch (error) {
          return { retryError: error instanceof Error ? error.message : 'Nie udało się ponowić wystawienia szkicu.' }
        }
      }
      return {}
    },
    onSuccess: ({ queued, retryError }) => {
      if (retryError) {
        toast.add({ type: 'error', title: 'Zapisano produkt. Nie udało się ponowić wystawienia.', description: retryError })
      } else {
        toast.add({ type: 'success', title: queued ? 'Zapisano produkt i zlecono ponowienie wystawienia.' : 'Zapisano edycję produktu.' })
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
        <Button type="button" variant="ghost" size="sm" disabled={save.isPending || catalogueHandled}
          onClick={() => changeStep(step === 'listings' ? 'details' : 'fitments')}>
          <ArrowLeft aria-hidden="true" /> {step === 'listings' ? 'Wróć do danych produktu' : 'Wróć do dopasowań'}
        </Button>
      )}
      <div ref={heading} tabIndex={-1} className="outline-none">
        <PageHeader title="Edytuj produkt i oferty" description={original.customName ?? original.title ?? original.sku} />
      </div>
      <ProductFormProgress step={step} />
      <ProductCreateFitmentsStep active={step === 'fitments'} fitments={fitments} setFitments={setFitments}
        primaryId={mainFitmentId} setPrimaryId={setPrimaryId} lockedIds={lockedIds} brandFitments={brandFitments}
        onNext={() => changeStep('details')} />
      <ProductCreateDetailsStep active={step === 'details'} fitments={fitments} primaryId={mainFitmentId}
        initialValues={initialValues} hasEmagIntegrations={false}
        onBack={() => changeStep('fitments')} onNext={(value) => { setDetails(value); changeStep('listings') }} />
      <div hidden={step !== 'listings'} className="space-y-4">
        {draftToRetry && <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
          <p className="font-semibold">Szkic na koncie {draftToRetry.integration.name}</p>
          {draftInfo.isPending ? (
            <p role="status" className="flex items-center gap-2 text-muted-foreground"><Spinner aria-hidden="true" /> Sprawdzanie ustawień szkicu…</p>
          ) : retryAfterSave ? (
            <p className="text-muted-foreground">Po zapisaniu produktu ponowimy wystawienie szkicu z aktualnymi danymi produktu.</p>
          ) : (
            <p className="text-muted-foreground">Możesz zapisać dane produktu. W sprawie ponowienia szkicu poproś administratora o pomoc.</p>
          )}
          {retryAfterSave && draftInfo.data?.allegroReference && <div className="space-y-2 rounded-lg bg-muted/40 p-3">
            <p>Jeśli w Allegro istnieje oferta z sygnaturą <strong>{draftInfo.data.allegroReference}</strong>, zapisz formularz bez zaznaczania potwierdzenia, aby ją powiązać.</p>
            <label className="flex items-start gap-2">
              <Checkbox checked={confirmMissingAllegroDraft} disabled={save.isPending} onCheckedChange={setConfirmMissingAllegroDraft} />
              Sprawdziłem w Allegro, że oferta o tej sygnaturze nie istnieje.
            </label>
          </div>}
        </div>}
        {accounts.size === 0 && <p className="rounded-xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
          {canEditOffers ? 'Brak ofert do edycji na włączonych kontach.' : 'Edycja ustawień ofert wymaga dostępu do integracji.'}
        </p>}
        {details && [...accounts].map(([accountId, entries], index) => {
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
                      <ProductEditListingSettings key={key} offers={offers} saving={save.isPending || catalogueHandled}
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
        <div className="flex flex-wrap justify-between gap-2 rounded-xl border bg-card p-3">
          <Button type="button" variant="outline" onClick={() => changeStep('details')} disabled={save.isPending || catalogueHandled}>
            <ArrowLeft aria-hidden="true" /> Wróć do danych produktu
          </Button>
          <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || listingPending || invalid || Boolean(draftToRetry && draftInfo.isPending)}
            aria-busy={save.isPending}>
            {save.isPending ? <Spinner aria-hidden="true" /> : <Save aria-hidden="true" />}
            {save.isPending ? 'Zapisywanie…' : catalogueHandled ? 'Ponów zapis ofert'
              : retryAfterSave ? 'Zapisz i ponów wystawienie' : 'Zapisz produkt i oferty'}
          </Button>
        </div>
      </div>
    </div>
  )
}
