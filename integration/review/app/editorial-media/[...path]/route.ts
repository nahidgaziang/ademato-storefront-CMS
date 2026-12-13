import { read } from "../../content"

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path
  const source = parts.join("/")
  if (parts.length !== 3 || !/^(journal|placements)\/[a-z0-9-]{1,120}\/[a-f0-9]{32}$/.test(source))
    return new Response(null, { status: 404 })
  const result = await read(source).catch(() => null)
  if (!result) return new Response(null, { status: 503 })
  const mime = result.headers.get("content-type") || ""
  if (!result.ok || !/^image\/(jpeg|png|webp|avif)$/.test(mime))
    return new Response(null, { status: 404 })
  return new Response(result.body, {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
