import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS, type MarketplaceIntegrationChannel } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import type { ProductCreateFitment, ProductCreateListingInput } from '@/types/products/product.types'
import type { ProductCreateDetails } from '@/types/products/product.schema'
import { ProductCreateDetailsStep } from './components/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from './components/ProductCreateFitmentsStep'
import { ProductCreateListingsStep } from './components/ProductCreateListingsStep'

const draftChannels = new Set<MarketplaceIntegrationChannel>([
  MARKETPLACE_INTEGRATION_CHANNELS.ALLEGRO,
  MARKETPLACE_INTEGRATION_CHANNELS.ERLI,
  MARKETPLACE_INTEGRATION_CHANNELS.EMAG,
])

export function ProductCreatePage() {
  const heading = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { requirePrivilege } = useAccess()
  const canCreateDrafts = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`)
    && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const [step, setStep] = useState<'fitments' | 'details' | 'listings'>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>([])
  const [primaryId, setPrimaryId] = useState<string>()
  const [details, setDetails] = useState<ProductCreateDetails>()
  const [includePhotosInDescription, setIncludePhotosInDescription] = useState(false)
  const mainFitmentId = fitments.find(({ id }) => id === primaryId)?.id ?? fitments[0]?.id
  const accounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: canCreateDrafts,
    retry: false,
  })
  const integrations = canCreateDrafts ? (accounts.data ?? []).filter(({ isEnabled, channel }) =>
    isEnabled && draftChannels.has(channel),
  ) : []
  const incompleteAccounts = integrations.filter(({ publicationDefaultsConfigured }) => publicationDefaultsConfigured === false)
  const checkingAccounts = canCreateDrafts && (accounts.isPending || (accounts.isFetching && !accounts.isFetchedAfterMount))
  const accountsError = canCreateDrafts && !checkingAccounts ? accounts.error : null
  const blocked = checkingAccounts || Boolean(accountsError) || incompleteAccounts.length > 0
  const save = useMutation({
    mutationFn: async (integrations: ProductCreateListingInput[]) => {
      if (!details || !mainFitmentId) throw new Error('Uzupełnij dane produktu i dopasowania.')
      const { photos, ...data } = details
      return productApiClient.create({
        ...data,
        productFitments: fitments.map(({ id, model, generation }) => ({
          carBrandId: model.carBrand.id,
          carModelId: model.id,
          carGenerationId: generation?.id ?? null,
          isPrimary: id === mainFitmentId,
        })),
        ...(integrations.length ? { listingCreation: { includePhotosInDescription, integrations } } : {}),
      }, photos)
    },
    onSuccess: (product) => {
      void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
      queryClient.setQueryData(['products', product.id], product)
      void navigate(`/products/${product.id}`, { replace: true })
    },
  })

  function changeStep(nextStep: typeof step) {
    setStep(nextStep)
    heading.current?.focus()
  }

  return (
    <div className="space-y-6">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to="/products" />}>
        <ArrowLeft aria-hidden="true" /> Wróć do produktów
      </Button>
      <div ref={heading} tabIndex={-1} className="outline-none">
        <PageHeader title="Dodaj produkt" />
      </div>
      {blocked ? (
        <Card>
          <CardHeader><CardTitle>Krok 1. Dopasowania produktu</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {checkingAccounts && <p role="status">Sprawdzanie ustawień publikacji ofert…</p>}
            {accountsError && (
              <>
                <p role="alert">{accountsError.message}</p>
                <Button type="button" variant="outline" onClick={() => { void accounts.refetch() }}>Ponów sprawdzanie</Button>
              </>
            )}
            {!checkingAccounts && !accountsError && incompleteAccounts.length > 0 && (
              <>
                <p role="alert">Uzupełnij domyślne ustawienia publikacji na poniższych kontach, aby dodać produkt.</p>
                <ul className="list-disc space-y-1 pl-5">
                  {incompleteAccounts.map(({ id, name }) => (
                    <li key={id}><Link className="underline" to={`/integrations/marketplace/${id}`}>{name}</Link></li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <ProductCreateFitmentsStep active={step === 'fitments'} fitments={fitments} setFitments={setFitments}
            primaryId={mainFitmentId} setPrimaryId={setPrimaryId} onNext={() => changeStep('details')} />
          <ProductCreateDetailsStep active={step === 'details'} fitments={fitments}
            primaryId={mainFitmentId} includePhotosInDescription={includePhotosInDescription}
            onBack={() => changeStep('fitments')} onNext={(values) => {
              setDetails(values)
              changeStep('listings')
            }} />
          <ProductCreateListingsStep active={step === 'listings'} integrations={integrations} canCreateDrafts={canCreateDrafts}
            includePhotosInDescription={includePhotosInDescription}
            onPhotosSettingChange={setIncludePhotosInDescription} onBack={() => changeStep('details')}
            onSave={(listingSettings) => save.mutate(listingSettings)} saving={save.isPending} saveError={save.error?.message} />
        </>
      )}
    </div>
  )
}
