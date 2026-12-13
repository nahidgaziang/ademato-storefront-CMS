import path from "node:path"
import sharp from "sharp"
import config from "@payload-config"
import { getPayload } from "payload"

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
  if (!media?.filename || !media.width || !media.height) return missing()
  const file = path.resolve("uploads", path.basename(media.filename))
  const scale = Math.min(media.width / 1200, media.height / 630)
  const width = Math.max(1, Math.round(1200 * scale))
  const height = Math.max(1, Math.round(630 * scale))
  const offset = (space: number, focus: number | null | undefined) =>
    Math.round((space * Math.min(100, Math.max(0, focus ?? 50))) / 100)
  const bytes = await sharp(file, { limitInputPixels: 40_000_000 })
    .extract({
      width,
      height,
      left: offset(media.width - width, media.focalX),
      top: offset(media.height - height, media.focalY),
    })
    .resize(1200, 630)
    .jpeg({ quality: 88 })
    .toBuffer()
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  })
}
