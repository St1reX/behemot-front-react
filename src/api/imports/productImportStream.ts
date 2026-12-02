import { ApiError } from '@/api/errors'
import { readNdjsonStream } from '@/api/streams/readNdjsonStream'
import { productImportEventSchema } from '@/types/imports/imports.types'
import type { ProductImportCompletion, ProductImportProgress } from '@/types/imports/imports.types'

export async function readProductImportStream(stream: ReadableStream<Uint8Array>,
  onProgress: (progress: ProductImportProgress) => void): Promise<ProductImportCompletion> {
  let completion: ProductImportCompletion | undefined
  await readNdjsonStream(stream, (message) => {
    const parsed = productImportEventSchema.safeParse(message)
    if (!parsed.success) throw new ApiError('Serwer zwrócił nieprawidłowe dane postępu importu.')
    const event = parsed.data
    if (event.type === 'error') throw new ApiError(event.message)
    if (event.type === 'progress') onProgress(event)
    if (event.type === 'complete') completion = event
  })
  if (!completion) throw new ApiError('Połączenie przerwano przed potwierdzeniem zakończenia importu. Sprawdź najnowszy raport.')
  return completion
}
