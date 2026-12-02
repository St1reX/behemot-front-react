import { ApiError } from '@/api/errors'

export async function readNdjsonStream(stream: ReadableStream<Uint8Array>, onMessage: (message: unknown) => void): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  const maximumLineLength = 65536
  let buffer = ''
  const processLine = (line: string) => {
    if (line.length > maximumLineLength) throw new ApiError('Przekroczono rozmiar komunikatu strumienia.')
    if (line.trim()) onMessage(JSON.parse(line))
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
      if (buffer.length > maximumLineLength) throw new ApiError('Przekroczono rozmiar komunikatu strumienia.')
      if (done) break
    }
    processLine(buffer)
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError('Utracono połączenie lub nie udało się odczytać strumienia odpowiedzi.', { cause: error })
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
