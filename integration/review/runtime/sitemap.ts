import type { MetadataRoute } from "next"

export type JournalEntry = { url: string; lastModified: string }
const opening = '<?xml version="1.0" encoding="UTF-8"?>'
const namespace = ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
const maxUrls = 50000
const maxBytes = 50 * 1024 * 1024
const wrap = (root: string, body: string) =>
  opening + "<" + root + namespace + ">" + body + "</" + root + ">"
const bytes = (value: string) => Buffer.byteLength(value, "utf8")

// Only canonical, path-only URLs enter the XML. The public CMS directory
// already filters private, withdrawn, alternate-canonical and noindex posts.
export function mergePages(site: string, base: MetadataRoute.Sitemap, journal: JournalEntry[]) {
  const pages = new Map<string, string>()
  function append(url: string, date?: string | Date) {
    if (
      url.length >= 2048 ||
      !url.startsWith(site) ||
      !/^(?:\/[a-zA-Z0-9_-]+)*$/.test(url.slice(site.length))
    )
      throw Error("Invalid storefront sitemap URL")
    const modified = date == null ? "" : new Date(date).toISOString()
    if (!pages.has(url) || modified > pages.get(url)!) pages.set(url, modified)
  }
  for (const page of base) append(page.url, page.lastModified)
  if (!pages.has(site + "/journal") || !base.some(({ url }) => url.startsWith(site + "/watches/")))
    throw Error("Incomplete storefront sitemap")
  for (const entry of journal) {
    if (
      !entry.url.startsWith(site + "/journal/") ||
      !/^\/journal(?:\/[a-z0-9-]+){1,2}$/.test(entry.url.slice(site.length)) ||
      !entry.lastModified
    )
      throw Error("Invalid Journal sitemap entry")
    append(entry.url, entry.lastModified)
  }
  return pages
}

// Keep the flat /sitemap.xml used by deployment until partitioning is needed.
// Part URLs stay at the site root, with the same invalidation tag as the index.
export function renderSitemap(site: string, pages: Map<string, string>, part: number | null) {
  const empty = bytes(wrap("urlset", ""))
  let size = empty
  let count = 0
  let number = 1
  const rows: string[] = []
  for (const [url, modified] of pages) {
    const row =
      "<url><loc>" +
      url +
      "</loc>" +
      (modified ? "<lastmod>" + modified + "</lastmod>" : "") +
      "</url>"
    const length = bytes(row)
    if (size + length > maxBytes || count === maxUrls) {
      number++
      if (number > maxUrls) throw Error("Sitemap index too large")
      if (part === null) rows.length = 0
      size = empty
      count = 0
    }
    if (number === (part ?? 1)) rows.push(row)
    count++
    size += length
  }
  if (number === 1) return part === null ? wrap("urlset", rows.join("")) : null
  if (part !== null) return part <= number ? wrap("urlset", rows.join("")) : null
  const index = Array.from(
    { length: number },
    (_, i) => "<sitemap><loc>" + site + "/sitemap.xml?part=" + (i + 1) + "</loc></sitemap>"
  )
  return wrap("sitemapindex", index.join(""))
}
