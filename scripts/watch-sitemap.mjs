const sitemap = "https://www.adematowatches.com/sitemap.xml"

// Only read the public map and its numbered parts. A failed or incomplete
// refresh must leave the previous CMS autocomplete snapshot intact.
export async function watchPaths(fetchMap = fetch) {
  async function read(url) {
    const response = await fetchMap(url, { redirect: "error", signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw Error("Sitemap unavailable, HTTP " + response.status)
    return (await response.text()).trim()
  }
  const paths = new Set()
  function add(xml) {
    if (!xml.includes("<urlset") || !xml.endsWith("</urlset>"))
      throw Error("Incomplete listing sitemap")
    for (const match of xml.matchAll(
      /<loc>\s*https:\/\/(?:www\.)?adematowatches\.com(\/watches\/[A-Za-z0-9-]+)\/?\s*<\/loc>/g
    ))
      paths.add(match[1])
  }
  const xml = await read(sitemap)
  if (xml.includes("<sitemapindex")) {
    if (!xml.endsWith("</sitemapindex>")) throw Error("Incomplete sitemap index")
    const parts = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
    if (parts.length > 50000 || parts.length !== xml.match(/<sitemap>/g)?.length)
      throw Error("Invalid sitemap index")
    for (const [index, part] of parts.entries()) {
      const expected = sitemap + "?part=" + (index + 1)
      if (part[1] !== expected) throw Error("Unexpected sitemap part")
      add(await read(expected))
    }
  } else add(xml)
  if (!paths.size) throw Error("No public watch links found. Kept the previous snapshot.")
  return [...paths].sort()
}
