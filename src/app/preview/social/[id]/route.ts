import config from "@payload-config"
import { getPayload } from "payload"
import { socialImage } from "../../../../storefront/social"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const missing = () => new Response(null, { status: 404 })
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return missing()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user) return missing()
  const media = await payload.findByID({
    collection: "media",
    id: Number(id),
    user,
    overrideAccess: false,
    depth: 0,
    disableErrors: true,
  })
  const bytes = media && (await socialImage(media))
  if (!bytes) return missing()
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  })
}
