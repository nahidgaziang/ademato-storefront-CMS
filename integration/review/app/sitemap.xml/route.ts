import { data } from "../content"
import { site } from "../catalog"
export async function GET() {
  const pages = await data<{ items: { url: string; lastModified: string }[] }>("sitemap")
  if (!pages) return new Response("Journal unavailable", { status: 503 })
  const urls = pages.items.map(({ url, lastModified }) => {
    if (!url.startsWith(site + "/journal/") || !/^[a-z0-9/-]+$/.test(url.slice(site.length)))
      throw Error("Invalid sitemap URL")
    return (
      "<url><loc>" +
      url +
      "</loc><lastmod>" +
      new Date(lastModified).toISOString() +
      "</lastmod></url>"
    )
  })
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
      site +
      "/journal</loc></url>" +
      urls.join("") +
      "</urlset>",
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    }
  )
}
