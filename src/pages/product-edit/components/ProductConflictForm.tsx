import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { marketplaceAccountsApiClient } from '@/api/marketplaceIntegrations/accounts/MarketplaceAccountsApiClient'
import { productApiClient } from '@/api/products/ProductApiClient'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { INTEGRATION_SYNC_STATUSES } from '@/constants/integrationSyncStatuses'
import { toast } from '@/lib/toast'
import { ProductCreateListingsStep } from '@/pages/product-create/components/offers/ProductCreateListingsStep'
import { productEditDetailsSchema } from '@/types/products/product.schema'
import type { Product, ProductCreateListingInput, ProductExternalListing } from '@/types/products/product.types'
import { useProductEditListings } from '../hooks/useProductEditListings'
import type { ProductEditListingChange } from '../types/productEditListings.types'
import { ProductEditListingSettings } from './offers/ProductEditListingSettings'

export function ProductConflictForm({ product, listing }: { product: Product; listing: ProductExternalListing }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [price, setPrice] = useState(product.price ?? '')
  const [sendCurrentPrice, setSendCurrentPrice] = useState(false)
  const [change, setChange] = useState<ProductEditListingChange>()
  const [invalid, setInvalid] = useState(false)
  const [confirmMissingAllegroDraft, setConfirmMissingAllegroDraft] = useState(false)
  const [options] = useProductEditListings(listing.externalId ? [listing] : [])
  const draft = useQuery({
    queryKey: ['product-listing-draft-settings', product.id, listing.id],
    queryFn: ({ signal }) => productApiClient.getListingDraftSettings(product.id, listing.id, signal),
    enabled: !listing.externalId,
    gcTime: 0,
    retry: false,
  })
  const accounts = useQuery({
    queryKey: ['marketplaceIntegrations'],
    queryFn: ({ signal }) => marketplaceAccountsApiClient.list(signal),
    enabled: !listing.externalId,
    retry: false,
  })
  const account = accounts.data?.find(({ id }) => id === listing.integrationId)
  const priceLocked = product.priceInListingContent && product.externalListings.some(({ externalId }) => externalId)
  const parsed = productEditDetailsSchema.shape.price.safeParse(price)
  const correctedPrice = parsed.success && (sendCurrentPrice || parsed.data !== Number(product.price)) ? parsed.data : undefined
  const back = `/products/${product.id}`
  const save = useMutation({
    mutationFn: async (settings?: ProductCreateListingInput) => {
      if (!parsed.success || parsed.data <= 0) throw new Error('Podaj dodatnią cenę z maksymalnie dwoma miejscami po przecinku.')
      if (listing.externalId) {
        return productApiClient.retryListingUpdate(product.id, listing.id, { price: correctedPrice, input: change?.input })
      }
      return productApiClient.retryListingDraft(product.id, listing.id, { price: correctedPrice, settings, confirmMissingAllegroDraft })
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['products', product.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['products'], exact: true })
      const target = updated.externalListings.find(({ id }) => id === listing.id)
      if (updated.bolmaSyncStatus === INTEGRATION_SYNC_STATUSES.FAILED) {
        toast.add({ type: 'error', title: 'Zapisano korektę, ale aktualizacja Bolmy nie powiodła się.', description: updated.bolmaLastError ?? undefined })
      } else if (target?.syncStatus === INTEGRATION_SYNC_STATUSES.FAILED) {
        toast.add({ type: 'error', title: 'Konflikt nadal występuje.', description: target.lastError ?? undefined })
      } else {
        toast.add({ type: 'success', title: 'Zapisano korektę. Sprawdź status synchronizacji przy ofercie.' })
      }
      void navigate(back, { replace: true })
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey: ['products', product.id] }) },
    retry: false,
  })

  return (
    <div className="space-y-4">
      <Button nativeButton={false} variant="ghost" size="sm" render={<Link to={back} />}>
        <ArrowLeft aria-hidden="true" /> Wróć do produktu
      </Button>
      <PageHeader title="Rozwiąż konflikt" description={`${product.sku} · ${listing.integration.name}`} />
      {listing.lastError && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm whitespace-pre-line wrap-anywhere text-destructive">{listing.lastError}</p>}
      <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
        <label htmlFor="conflict-price" className="font-medium">Cena brutto produktu (PLN)</label>
        <Input id="conflict-price" className="max-w-48" inputMode="decimal" value={price} disabled={priceLocked || save.isPending}
          onChange={(event) => { setPrice(event.target.value); setSendCurrentPrice(false) }} />
        {listing.externalId && parsed.success && parsed.data === Number(product.price) && <label className="flex items-center gap-2">
          <Checkbox checked={sendCurrentPrice} disabled={save.isPending} onCheckedChange={setSendCurrentPrice} />
          Wyślij bieżącą cenę ponownie do tej oferty
        </label>}
        <p className="text-muted-foreground">{priceLocked ? 'Cena jest częścią treści ogłoszenia.'
          : 'Zmiana ceny obejmie wszystkie powiązane oferty. Pozostałe poprawki dotyczą tylko tej oferty.'}</p>
      </div>
      {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
      {listing.externalId ? <>
        {listing.canRetryUpdate && <p className="text-sm text-muted-foreground">
          Formularz pokazuje dane z marketplace. Nowa korekta parametrów lub kategorii zastąpi poprzednie niezapisane zmiany tej oferty. Wprowadź wszystkie potrzebne poprawki.
        </p>}
        {options.isPending && <p role="status">Wczytywanie danych oferty…</p>}
        {options.error && <p role="alert" className="text-sm text-destructive">{options.error.message}</p>}
        {options.data && <ProductEditListingSettings offers={[options.data]} saving={save.isPending}
          onChange={([next], invalid) => { setChange(next); setInvalid(invalid) }} />}
        {invalid && <p role="alert" className="text-sm text-destructive">Uzupełnij wymagane wartości i granice zakresów.</p>}
        <Button disabled={save.isPending || invalid || (!change && correctedPrice === undefined)} onClick={() => save.mutate(undefined)}>
          {save.isPending ? 'Zapisywanie…' : 'Zapisz korektę i synchronizuj'}
        </Button>
      </> : <>
        {(accounts.isPending || draft.isPending) && <p role="status">Wczytywanie ustawień szkicu…</p>}
        {(accounts.error || draft.error || (accounts.isSuccess && !account)) && <p role="alert" className="text-sm text-destructive">
          {accounts.error?.message ?? draft.error?.message ?? 'Konto jest niedostępne.'}
        </p>}
        {draft.data?.allegroReference && <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={confirmMissingAllegroDraft} disabled={save.isPending} onCheckedChange={setConfirmMissingAllegroDraft} />
          Sprawdziłem w Allegro, że oferta o sygnaturze {draft.data.allegroReference} nie istnieje. Pozostaw puste, aby odszukać istniejącą ofertę.
        </label>}
        {draft.data?.settings && correctedPrice === undefined && (
          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(undefined)}>
            Ponów z poprzednimi ustawieniami
          </Button>
        )}
        {draft.data && account && <ProductCreateListingsStep active integrations={[account]} canCreateDrafts
          retrySettings={draft.data.settings}
          onBack={() => navigate(back)} onSave={([settings]) => save.mutate(settings)} saving={save.isPending} />}
      </>}
    </div>
  )
}
