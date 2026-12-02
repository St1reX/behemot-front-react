import { ApiError } from '@/api/errors'
import { optimaImportEventSchema } from '@/types/imports/imports.types'
import type { OptimaImportCompletion, OptimaImportProgress } from '@/types/imports/imports.types'

export async function readOptimaImportStream(stream: ReadableStream<Uint8Array>,
  onProgress: (progress: OptimaImportProgress) => void): Promise<OptimaImportCompletion> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let completion: OptimaImportCompletion | undefined
  const processLine = (line: string) => {
    if (!line.trim()) return
    const parsed = optimaImportEventSchema.safeParse(JSON.parse(line))
    if (!parsed.success) throw new ApiError('Serwer zwrócił nieprawidłowe dane postępu importu.')
    const event = parsed.data
    if (event.type === 'error') throw new ApiError(event.message)
    if (event.type === 'progress') onProgress(event)
    if (event.type === 'complete') completion = event
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      let end: number
      while ((end = buffer.indexOf('\n')) !== -1) {
        processLine(buffer.slice(0, end))
        buffer = buffer.slice(end + 1)
      }
      if (buffer.length > 65536) throw new ApiError('Przekroczono rozmiar komunikatu postępu importu.')
      if (done) break
    }
    processLine(buffer)
    if (!completion) throw new ApiError('Połączenie przerwano przed potwierdzeniem zakończenia importu. Sprawdź najnowszy raport.')
    return completion
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError('Utracono połączenie lub nie udało się odczytać postępu importu. Sprawdź najnowszy raport.', { cause: error })
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
