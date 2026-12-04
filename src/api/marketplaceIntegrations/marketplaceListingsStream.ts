import { ApiError } from '@/api/errors'
import { readNdjsonStream } from '@/api/streams/readNdjsonStream'
import { marketplaceListingsSyncEventSchema } from '@/types/marketplaceIntegrations/marketplaceListings.types'
import type { MarketplaceListingsSyncCompletion, MarketplaceListingsSyncProgress } from '@/types/marketplaceIntegrations/marketplaceListings.types'

export async function readMarketplaceListingsStream(stream: ReadableStream<Uint8Array>,
  onProgress: (progress: MarketplaceListingsSyncProgress) => void): Promise<MarketplaceListingsSyncCompletion> {
  let completion: MarketplaceListingsSyncCompletion | undefined
  await readNdjsonStream(stream, (message) => {
    const parsed = marketplaceListingsSyncEventSchema.safeParse(message)
    if (!parsed.success) throw new ApiError('Serwer zwrócił nieprawidłowe dane synchronizacji ofert.')
    const event = parsed.data
    if (event.type === 'error') throw new ApiError(event.message)
    if (event.type === 'progress') onProgress(event)
    if (event.type === 'complete') completion = event
  })
  if (!completion) throw new ApiError('Połączenie przerwano przed potwierdzeniem zakończenia synchronizacji. Zapisane powiązania pozostają w bazie.')
  return completion
}
