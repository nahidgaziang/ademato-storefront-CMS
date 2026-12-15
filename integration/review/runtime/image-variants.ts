import sharp from "sharp"

type Image = { bytes: ArrayBuffer | Uint8Array<ArrayBuffer>; mime: string }
const variants = new Map<string, Image>()
const pending = new Map<string, Promise<Image>>()
const maxBytes = 12 * 1024 * 1024
const maxEntries = 128
let size = 0

// A successful CMS response is required even on a cache hit. Cache only
// encoded bytes and keep the image's publication check on the request path.
export async function imageVariant(key: string, response: Response, mime: string, width: number) {
  const saved = variants.get(key)
  if (saved) {
    variants.delete(key)
    variants.set(key, saved)
    await response.body?.cancel().catch(() => undefined)
    return saved
  }
  const active = pending.get(key)
  if (active) {
    await response.body?.cancel().catch(() => undefined)
    return active
  }
  if (pending.size >= 4) return { bytes: await response.arrayBuffer(), mime }

  const encode = (async () => {
    const bytes = await response.arrayBuffer()
    const source = { bytes, mime }
    try {
      const encoded = await sharp(bytes, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .avif({ quality: 56, effort: 2 })
        .toBuffer()
      if (encoded.byteLength > maxBytes) return source
      for (const [oldKey, old] of variants) {
        if (size + encoded.byteLength <= maxBytes && variants.size < maxEntries) break
        variants.delete(oldKey)
        size -= old.bytes.byteLength
      }
      const variant = { bytes: Uint8Array.from(encoded), mime: "image/avif" }
      variants.set(key, variant)
      size += variant.bytes.byteLength
      return variant
    } catch {
      return source
    }
  })()
  pending.set(key, encode)
  try {
    return await encode
  } finally {
    pending.delete(key)
  }
}
