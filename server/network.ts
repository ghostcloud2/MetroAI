export function providerUrl(value: string | undefined): URL | undefined {
  if (!value) return
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error('Provider URLs must use HTTPS and must omit embedded credentials and fragments')
  }
  return url
}

export async function readBounded(response: Response, maximumBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.ok || !response.body) throw new Error('Provider response unavailable')
  const declared = response.headers.get('content-length')
  if (declared && Number(declared) > maximumBytes) throw new Error('Provider response exceeds size limit')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maximumBytes) throw new Error('Provider response exceeds size limit')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
  const output = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }
  return output
}
