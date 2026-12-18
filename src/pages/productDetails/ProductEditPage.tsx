import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { ListSkeleton } from '@/components/common/ListSkeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import { toast } from '@/lib/toast'
import { ProductCreateDetailsStep } from '@/pages/productCreate/components/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from '@/pages/productCreate/components/ProductCreateFitmentsStep'
import { ProductFormProgress, type ProductFormStep } from '@/pages/productCreate/components/ProductFormProgress'
import { productEditDetailsSchema, type ProductCreateDetails, type ProductCreateDetailsForm } from '@/types/products/product.schema'
import type { Product, ProductCreateFitment, ProductUpdateInput } from '@/types/products/product.types'
import { ProductEditListingSettings } from './components/offers/ProductEditListingSettings'
import { useProductEditListings } from './hooks/useProductEditListings'
import type { ProductEditListingChange, ProductEditListingOptions } from './types/productEditListings.types'

export function ProductEditPage() {
  const { id } = useParams()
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
  return <ProductEditForm key={product.data.id} product={product.data} />
}

function ProductEditForm({ product }: { product: Product }) {
  const [original] = useState(product)
  const [step, setStep] = useState<ProductFormStep>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>(() => original.productFitments.flatMap((fitment) =>
    fitment.carModel ? [{ id: fitment.id, model: fitment.carModel, generation: fitment.carGeneration }] : [],
  ))
  const [primaryId, setPrimaryId] = useState(original.primaryFitment?.id)
  const [details, setDetails] = useState<ProductCreateDetails>()
  const [listingChanges, setListingChanges] = useState(new Map<string, { changes: ProductEditListingChange[]; invalid: boolean }>())
  const [catalogueHandled, setCatalogueHandled] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canEditOffers = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const listings = canEditOffers ? original.externalListings.filter(({ integration, externalId, channel }) =>
    integration.isEnabled && externalId && channel !== MARKETPLACE_INTEGRATION_CHANNELS.PRESTASHOP) : []
  const listingOptions = useProductEditListings(listings)
  const listingErrors = listingOptions.flatMap((result, index) => result.isError && !result.data
    ? [{ listing: listings[index], error: result.error, refetch: result.refetch }] : [])
  const unavailableAccounts = new Set(listings.flatMap(({ integrationId }, index) =>
    listingOptions[index].data ? [] : [integrationId]))
  const groups = new Map<string, ProductEditListingOptions[]>()
  for (const { data } of listingOptions) {
    if (!data || unavailableAccounts.has(data.listing.integrationId)) continue
    const key = JSON.stringify([data.listing.integrationId, data.category?.id ?? null, data.category ? null : data.listing.id])
    const group = groups.get(key)
    if (group) group.push(data)
    else groups.set(key, [data])
  }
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
    },
    onSuccess: () => {
      toast.add({ type: 'success', title: 'Zapisano edycję produktu.' })
      void navigate(`/products/${original.id}`, { replace: true })
    },
    retry: false,
  })
  const listingPending = listingOptions.some(({ isPending }) => isPending)
  const invalid = [...listingChanges.values()].some((group) => group.invalid)

  return (
    <div className="space-y-5">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to={`/products/${original.id}`} />}>
        <ArrowLeft aria-hidden="true" /> Wróć do produktu
      </Button>
      <PageHeader title="Edytuj produkt i oferty" description={original.customName ?? original.title ?? original.sku} />
      <ProductFormProgress step={step} />
      <ProductCreateFitmentsStep active={step === 'fitments'} fitments={fitments} setFitments={setFitments}
        primaryId={mainFitmentId} setPrimaryId={setPrimaryId} lockedIds={lockedIds} brandFitments={brandFitments}
        onNext={() => setStep('details')} />
      <ProductCreateDetailsStep active={step === 'details'} fitments={fitments} primaryId={mainFitmentId}
        initialValues={initialValues} includePhotosInDescription={original.includePhotosInDescription ?? false} hasEmagIntegrations={false}
        onBack={() => setStep('fitments')} onNext={(value) => { setDetails(value); setStep('listings') }} />
      <div hidden={step !== 'listings'} className="space-y-4">
        {(!canEditOffers || listings.length === 0 || listingPending || listingErrors.length > 0) && (
          <Card className="gap-0 py-0">
            <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Dostępność ofert</CardTitle></CardHeader>
            <CardContent className="space-y-3 py-4">
              {!canEditOffers && <p className="text-muted-foreground">Edycja ustawień ofert wymaga dostępu do integracji.</p>}
              {canEditOffers && listings.length === 0 && <p className="text-muted-foreground">Brak ofert do edycji na włączonych kontach.</p>}
              {listingPending && <ListSkeleton message="Wczytywanie ustawień ofert…" />}
              {listingErrors.length > 0 && <div className="space-y-2">
                <p className="text-muted-foreground">Możesz zapisać dane produktu i zmiany na kontach, których ustawienia udało się wczytać.</p>
                {listingErrors.map(({ listing, error }) => <p key={listing.id} role="alert" className="text-destructive">
                  {listing.integration.name} · {listing.externalId}: {error?.message}
                </p>)}
                <Button type="button" variant="outline" onClick={() => { void Promise.all(listingErrors.map(({ refetch }) => refetch())) }}>Ponów pobieranie</Button>
              </div>}
            </CardContent>
          </Card>
        )}
        {details && [...groups].map(([key, offers]) => (
          <ProductEditListingSettings key={key} offers={offers} saving={save.isPending || catalogueHandled} onChange={(changes, invalid) =>
            setListingChanges((current) => new Map(current).set(key, { changes, invalid }))} />
        ))}
        {invalid && <p role="alert" className="text-sm text-destructive">Uzupełnij wymagane wartości i obie granice edytowanych zakresów.</p>}
        {save.error && <p role="alert" className="text-sm whitespace-pre-line text-destructive">{save.error.message}</p>}
        <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={() => setStep('details')} disabled={save.isPending || catalogueHandled}>Wróć do danych produktu</Button>
          <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || listingPending || invalid}>
            {save.isPending ? 'Zapisywanie…' : catalogueHandled ? 'Ponów zapis ofert' : 'Zapisz produkt i oferty'}
          </Button>
        </div>
      </div>
    </div>
  )
}
