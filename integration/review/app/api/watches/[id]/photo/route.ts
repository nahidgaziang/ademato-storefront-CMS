import sharp from "sharp"
import { getWatch } from "@/lib/inventory/provider"

// Resolve from an inventory ID instead of accepting arbitrary image URLs.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const watch = await getWatch((await params).id)
  if (!watch?.primaryImage?.startsWith(process.env.R2_PUBLIC_BASE + "/"))
    return new Response(null, { status: 404 })
  try {
    const upstream = await fetch(watch.primaryImage, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    })
    if (!upstream.ok || !upstream.headers.get("content-type")?.startsWith("image/"))
      return new Response(null, { status: 502 })
    const photo = await sharp(await upstream.arrayBuffer(), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1200, withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer()
    return new Response(new Uint8Array(photo), { headers: { "Content-Type": "image/jpeg" } })
  } catch {
    return new Response(null, { status: 502 })
  }
}
