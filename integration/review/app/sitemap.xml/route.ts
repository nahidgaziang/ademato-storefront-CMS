import { data } from "../content"
import { site } from "../catalog"
import storefrontSitemap from "../../runtime/storefront-sitemap"
import { mergePages, renderSitemap, type JournalEntry } from "../../runtime/sitemap"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const parts = new URL(request.url).searchParams.getAll("part")
  const missing = () => new Response(null, { status: 404 })
  if (parts.length > 1 || (parts.length && !/^[1-9]\d{0,4}$/.test(parts[0]))) return missing()
  const part = parts.length ? Number(parts[0]) : null
  try {
    const [base, journal] = await Promise.all([
      storefrontSitemap(),
      data<{ items: JournalEntry[] }>("sitemap"),
    ])
    if (!journal) throw Error("Journal unavailable")
    const xml = renderSitemap(site, mergePages(site, base, journal.items), part)
    if (!xml) return missing()
    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    })
  } catch {
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" },
    })
  }
}
