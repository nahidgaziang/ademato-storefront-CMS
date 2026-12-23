import config from "@payload-config"
import { getPayload } from "payload"
import { destination } from "../../../editorialLinks"
import { watchLinks } from "../../../watchLinks"

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user) return new Response(null, { status: 401 })
  const query = new URL(request.url).searchParams.get("q")?.trim().toLowerCase() || ""
  if (query.length < 2 || query.length > 100) return Response.json({ items: [] })
  const words = query.split(/[^a-z0-9]+/).filter(Boolean)
  try {
    const paths = await watchLinks(() =>
      payload.logger.warn("Watch list refresh failed. Using the saved list.")
    )
    const items = paths
      .filter(
        (p) =>
          words.length &&
          words.every((word) => p.toLowerCase().includes(word)) &&
          destination(p, true) === p
      )
      .slice(0, 10)
    return Response.json({ items }, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return new Response(null, { status: 503 })
  }
}
