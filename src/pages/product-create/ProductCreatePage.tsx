import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { PageHeader } from '@/components/common/PageHeader'
import { ProductCreateDetailsStep } from '@/components/shared/product-form/details/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from '@/components/shared/product-form/fitments/ProductCreateFitmentsStep'
import { ProductFormProgress, type ProductFormStep } from '@/components/shared/product-form/ProductFormProgress'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS, type MarketplaceIntegrationChannel } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import type { ProductBolmaPublication, ProductCreateEmagTranslation, ProductCreateFitment, ProductCreateListingInput } from '@/types/products/product.types'
import type { ProductCreateDetails } from '@/types/products/product.schema'
import { ProductCreateListingsStep } from './components/offers/ProductCreateListingsStep'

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
  const [step, setStep] = useState<ProductFormStep>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>([])
  const [primaryId, setPrimaryId] = useState<string>()
  const [draft, setDraft] = useState<{ details: ProductCreateDetails; emagTranslations?: ProductCreateEmagTranslation[] }>()
  const [includePhotosInDescription, setIncludePhotosInDescription] = useState(false)
  const mainFitment = fitments.find(({ id }) => id === primaryId) ?? fitments[0]
  const mainFitmentId = mainFitment?.id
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
  const hasEmagIntegrations = integrations.some(({ channel }) => channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG)
  const checkingAccounts = canCreateDrafts && (accounts.isPending || (accounts.isFetching && !accounts.isFetchedAfterMount))
  const accountsError = canCreateDrafts && !checkingAccounts ? accounts.error : null
  const blocked = checkingAccounts || Boolean(accountsError) || incompleteAccounts.length > 0
  const save = useMutation({
    mutationFn: async ({ listingSettings, bolmaPublication }: { listingSettings: ProductCreateListingInput[]; bolmaPublication?: ProductBolmaPublication }) => {
      if (!draft || !mainFitmentId) throw new Error('Uzupełnij dane produktu i dopasowania.')
      const { photos, ...data } = draft.details
      if (hasEmagIntegrations && !draft.emagTranslations) {
        throw new Error('Wróć do danych produktu i przygotuj tłumaczenia dla eMAG.')
      }
      return productApiClient.create({
        ...data,
        includePhotosInDescription,
        bolmaPublication,
        productFitments: fitments.map(({ id, model, generation }) => ({
          carBrandId: model.carBrand.id,
          carModelId: model.id,
          carGenerationId: generation?.id ?? null,
          isPrimary: id === mainFitmentId,
        })),
        ...(listingSettings.length ? { listingCreation: {
          integrations: listingSettings,
          emagTranslations: hasEmagIntegrations ? draft.emagTranslations : undefined,
        } } : {}),
      }, photos)
    },
    onSuccess: (product) => {
      if (product.bolmaListings.length) void queryClient.invalidateQueries({ queryKey: ['bolma-categories'], refetchType: 'none' })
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
    <div className="space-y-5">
      {step === 'fitments' ? (
        <Button nativeButton={false} variant="ghost" size="sm" render={<Link to="/products" />}>
          <ArrowLeft aria-hidden="true" /> Wróć do produktów
        </Button>
      ) : (
        <Button type="button" variant="ghost" size="sm" disabled={save.isPending}
          onClick={() => changeStep(step === 'listings' ? 'details' : 'fitments')}>
          <ArrowLeft aria-hidden="true" /> {step === 'listings' ? 'Wróć do danych produktu' : 'Wróć do dopasowań'}
        </Button>
      )}
      <div ref={heading} tabIndex={-1} className="outline-none">
        <PageHeader title="Dodaj produkt" />
      </div>
      <ProductFormProgress step={step} />
      {blocked ? (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b bg-muted/40 py-3"><CardTitle>Ustawienia publikacji</CardTitle></CardHeader>
          <CardContent className="space-y-3 py-4">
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
            primaryId={mainFitmentId} hasEmagIntegrations={hasEmagIntegrations}
            onBack={() => changeStep('fitments')} onNext={(details, emagTranslations) => {
              setDraft({ details, emagTranslations })
              changeStep('listings')
            }} />
          <ProductCreateListingsStep active={step === 'listings'} integrations={integrations} canCreateDrafts={canCreateDrafts}
            includePhotosInDescription={includePhotosInDescription} fitments={fitments} primaryId={mainFitmentId} details={draft?.details}
            onPhotosSettingChange={setIncludePhotosInDescription} onBack={() => changeStep('details')}
            onSave={(listingSettings, bolmaPublication) => save.mutate({ listingSettings, bolmaPublication })}
            saving={save.isPending} />
        </>
      )}
      <Dialog open={save.isError} onOpenChange={(open) => { if (!open) save.reset() }}>
        <DialogContent>
          <DialogHeader className="pr-8">
            <DialogTitle>Błąd podczas zapisu produktu</DialogTitle>
            <DialogDescription>Sprawdź komunikat i popraw wskazane dane lub ustawienia integracji przed ponowieniem.</DialogDescription>
          </DialogHeader>
          {save.error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 whitespace-pre-line wrap-anywhere text-destructive">
            {save.error.message}
          </p>}
          <DialogFooter><Button type="button" onClick={() => save.reset()}>Wróć do formularza</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
