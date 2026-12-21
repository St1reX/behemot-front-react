import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import type { ProductFormStep } from '@/components/shared/product-form/ProductFormProgress'
import { ACTIONS } from '@/constants/actions'
import { ENTITIES } from '@/constants/entities'
import { MARKETPLACE_INTEGRATION_CHANNELS, PRODUCT_PUBLICATION_CHANNELS } from '@/constants/marketplaceIntegrations'
import { useAccess } from '@/hooks/useAccess'
import type { ProductFormDetails } from '@/types/products/product.schema'
import type { Product, ProductFitmentEmagTranslation, ProductFormFitment, ProductListingDraftInput } from '@/types/products/product.types'

export function useProductForm(original?: Product) {
  const heading = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<ProductFormStep>('fitments')
  const [draft, setDraft] = useState<{ details: ProductFormDetails; emagTranslations?: ProductFitmentEmagTranslation[] }>()
  const existing = original?.productFitments ?? []
  const [fitments, setFitments] = useState<ProductFormFitment[]>(() => existing.flatMap((fitment) =>
    fitment.carModel ? [{ id: fitment.id, model: fitment.carModel, generation: fitment.carGeneration }] : [],
  ))
  const [primaryId, setPrimaryId] = useState(original?.primaryFitment?.id)
  const [includePhotosInDescription, setIncludePhotosInDescription] = useState(original?.includePhotosInDescription ?? false)
  const lockedIds = new Set(existing.map(({ id }) => id))
  const brandFitments = existing.filter(({ carModel }) => !carModel)
  const added = fitments.filter(({ id }) => !lockedIds.has(id))
  const mainFitmentId = [...fitments, ...brandFitments].some(({ id }) => id === primaryId)
    ? primaryId : fitments[0]?.id ?? brandFitments[0]?.id

  const { requirePrivilege } = useAccess()
  const canEditOffers = requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.READ}`) && requirePrivilege(`${ENTITIES.INTEGRATION}:${ACTIONS.UPDATE}`)
  const needsAccounts = canEditOffers && (!original || added.length > 0)
  const availableAccounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: needsAccounts,
    retry: false,
  })
  const integrations = needsAccounts
    ? availableAccounts.data?.filter(({ isEnabled, channel }) => isEnabled && PRODUCT_PUBLICATION_CHANNELS.has(channel)) ?? [] : []
  const incomplete = integrations.filter(({ publicationDefaultsConfigured }) => publicationDefaultsConfigured === false)
  const hasEmag = integrations.some(({ channel }) => channel === MARKETPLACE_INTEGRATION_CHANNELS.EMAG)

  function changeStep(nextStep: ProductFormStep) {
    setStep(nextStep)
    heading.current?.focus()
  }

  function submitDetails(details: ProductFormDetails, emagTranslations?: ProductFitmentEmagTranslation[]) {
    setDraft({ details, emagTranslations })
    changeStep('listings')
  }

  function prepareSubmission(settings: ProductListingDraftInput[]) {
    if (!draft || (!original && !mainFitmentId)) {
      throw new Error(original ? 'Uzupełnij dane produktu.' : 'Uzupełnij dane produktu i dopasowania.')
    }
    if (hasEmag && !draft.emagTranslations) {
      throw new Error(original
        ? 'Wróć do danych produktu i przygotuj tłumaczenia dla nowych dopasowań.'
        : 'Wróć do danych produktu i przygotuj tłumaczenia dla eMAG.')
    }
    const productFitments = fitments.map(({ id, model, generation }) => ({
      ...(lockedIds.has(id) && { id }),
      carBrandId: model.carBrand.id,
      carModelId: model.id,
      carGenerationId: generation?.id ?? null,
      isPrimary: id === mainFitmentId,
    }))
    const listingCreation = settings.length ? {
      integrations: settings,
      emagTranslations: original || hasEmag ? draft.emagTranslations : undefined,
    } : undefined
    return { details: draft.details, productFitments, listingCreation }
  }

  return {
    heading, step, changeStep, submitDetails, prepareSubmission, hasDetails: Boolean(draft),
    fitments, setFitments, mainFitmentId, setPrimaryId, lockedIds, brandFitments, added,
    includePhotosInDescription, setIncludePhotosInDescription,
    canEditOffers, availableAccounts, integrations, incomplete, hasEmag,
  }
}
