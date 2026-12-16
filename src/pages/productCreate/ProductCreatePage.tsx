import { ArrowLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import type { ProductCreateFitment } from '@/types/products/product.types'
import { ProductCreateDetailsStep } from './components/ProductCreateDetailsStep'
import { ProductCreateFitmentsStep } from './components/ProductCreateFitmentsStep'
import { ProductCreateListingsStep } from './components/ProductCreateListingsStep'

export function ProductCreatePage() {
  const heading = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<'fitments' | 'details' | 'listings'>('fitments')
  const [fitments, setFitments] = useState<ProductCreateFitment[]>([])
  const [primaryId, setPrimaryId] = useState<string>()
  const [includePhotosInDescription, setIncludePhotosInDescription] = useState(false)
  const mainFitmentId = fitments.find(({ id }) => id === primaryId)?.id ?? fitments[0]?.id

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
        onBack={() => changeStep('fitments')} onNext={() => changeStep('listings')} />
      <ProductCreateListingsStep active={step === 'listings'} includePhotosInDescription={includePhotosInDescription}
        onPhotosSettingChange={setIncludePhotosInDescription} onBack={() => changeStep('details')} />
    </div>
  )
}
