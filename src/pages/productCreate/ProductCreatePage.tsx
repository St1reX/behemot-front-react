import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { productApiClient } from '@/api/products/ProductApiClient'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import type { ProductCreateFitment, ProductCreateListingInput } from '@/types/products/product.types'
import type { ProductCreateDetails } from '@/types/products/product.schema'
import { ProductCreateDetailsStep } from './components/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from './components/ProductCreateFitmentsStep'
import { ProductCreateListingsStep } from './components/ProductCreateListingsStep'

export function ProductCreatePage() {
  const heading = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [step, setStep] = useState<'fitments' | 'details' | 'listings'>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>([])
  const [primaryId, setPrimaryId] = useState<string>()
  const [details, setDetails] = useState<ProductCreateDetails>()
  const [includePhotosInDescription, setIncludePhotosInDescription] = useState(false)
  const mainFitmentId = fitments.find(({ id }) => id === primaryId)?.id ?? fitments[0]?.id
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
      <ProductCreateFitmentsStep active={step === 'fitments'} fitments={fitments} setFitments={setFitments}
        primaryId={mainFitmentId} setPrimaryId={setPrimaryId} onNext={() => changeStep('details')} />
      <ProductCreateDetailsStep active={step === 'details'} fitments={fitments}
        primaryId={mainFitmentId} includePhotosInDescription={includePhotosInDescription}
        onBack={() => changeStep('fitments')} onNext={(values) => {
          setDetails(values)
          changeStep('listings')
        }} />
      <ProductCreateListingsStep active={step === 'listings'} includePhotosInDescription={includePhotosInDescription}
        onPhotosSettingChange={setIncludePhotosInDescription} onBack={() => changeStep('details')}
        onSave={(integrations) => save.mutate(integrations)} saving={save.isPending} saveError={save.error?.message} />
    </div>
  )
}
