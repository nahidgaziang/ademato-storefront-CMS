import { read } from "../../content"
import { editorialWidth } from "../../../runtime/image-sizes"
import { imageVariant } from "../../../runtime/image-variants"

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path
  const source = parts.join("/")
  if (parts.length !== 3 || !/^(journal|placements)\/[a-z0-9-]{1,120}\/[a-f0-9]{32}$/.test(source))
    return new Response(null, { status: 404 })
  const width = editorialWidth("/editorial-media/" + source, new URL(request.url).searchParams)
  if (width === undefined) return new Response(null, { status: 400 })
  const result = await read(source).catch(() => null)
  if (!result) return new Response(null, { status: 503 })
  const mime = result.headers.get("content-type") || ""
  if (result.status >= 500) return new Response(null, { status: 503 })
  if (!result.ok || !/^image\/(jpeg|png|webp|avif)$/.test(mime))
    return new Response(null, { status: 404 })
  const image =
    width === null ? null : await imageVariant(source + "?w=" + width, result, mime, width)
  return new Response(image?.bytes ?? result.body, {
    headers: {
      "Content-Type": image?.mime ?? mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
