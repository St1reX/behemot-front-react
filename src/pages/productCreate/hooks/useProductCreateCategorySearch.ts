import { useEffect, useState } from 'react'
import { marketplaceOffersApiClient } from '@/api/marketplaceIntegrations/offers/MarketplaceOffersApiClient'
import type { MarketplaceIntegrationListItem } from '@/types/marketplaceIntegrations/accounts/accounts.types'
import type { MarketplaceListingCategorySearch } from '@/types/marketplaceIntegrations/offers/offers.types'

export function useProductCreateCategorySearch(
  integrations: MarketplaceIntegrationListItem[], enabled: boolean, search: string, parentId?: string, root?: boolean,
) {
  const accountIds = integrations.map(({ id }) => id).join(',')
  const [attempt, setAttempt] = useState(0)
  const requestKey = JSON.stringify([accountIds, search, parentId, root, attempt])
  const [state, setState] = useState<{ key: string; snapshots: Map<string, MarketplaceListingCategorySearch> }>()

  useEffect(() => {
    if (!enabled || !accountIds) return
    const controller = new AbortController()
    const snapshots = new Map<string, MarketplaceListingCategorySearch>()
    const updateSnapshot = (id: string, snapshot: MarketplaceListingCategorySearch) => {
      if (controller.signal.aborted) return
      snapshots.set(id, snapshot)
      setState({ key: requestKey, snapshots: new Map(snapshots) })
    }

    for (const id of accountIds.split(',')) {
      void marketplaceOffersApiClient.searchListingCreationCategories(id,
        { search: search || undefined, parentId, root: root || undefined }, controller.signal,
      ).then((snapshot) => updateSnapshot(id, snapshot)).catch((error: unknown) => {
        updateSnapshot(id, {
          categories: [],
          indexing: false,
          error: error instanceof Error ? error.message : 'Nie udało się połączyć z katalogiem kategorii.',
        })
      })
    }
    return () => controller.abort()
  }, [accountIds, enabled, parentId, requestKey, root, search])

  const snapshots = state?.key === requestKey ? state.snapshots : undefined
  const results = integrations.flatMap(({ id, name }) => {
    const snapshot = snapshots?.get(id)
    return snapshot ? [{ ...snapshot, name }] : []
  })
  const pending = results.length < integrations.length
  const [first, ...others] = results
  const categoriesByAccount = others.map(({ categories }) => new Map(categories.map((category) => [category.id, category])))
  const categories = pending || !first ? [] : first.categories.flatMap((category) => {
    const matches = categoriesByAccount.map((rows) => rows.get(category.id))
    if (matches.some((match) => !match)) return []
    return [{ ...category, leaf: category.leaf && matches.every((match) => match?.leaf) }]
  })

  return {
    categories,
    loading: pending,
    errors: results.flatMap(({ name, error }) => error ? [integrations.length > 1 ? `${name}: ${error}` : error] : []),
    retry: () => setAttempt((current) => current + 1),
  }
}
