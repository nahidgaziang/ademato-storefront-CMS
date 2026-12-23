import { randomUUID } from "node:crypto"
import { readFile, rename, stat, writeFile } from "node:fs/promises"
import { setTimeout as wait } from "node:timers/promises"

const sitemap = "https://www.adematowatches.com/sitemap.xml"
const savedList = "watch-links.json"
const maxAge = 60 * 60 * 1000
const retryDelay = 5 * 60 * 1000

// Only read the public map and its numbered parts. A failed or incomplete
// refresh must leave the previous CMS autocomplete snapshot intact.
export async function watchPaths(fetchMap = fetch) {
  async function read(url: string) {
    const response = await fetchMap(url, { redirect: "error", signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw Error("Sitemap unavailable, HTTP " + response.status)
    return (await response.text()).trim()
  }
  const paths = new Set<string>()
  function add(xml: string) {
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

export async function refreshWatchLinks(file = savedList, fetchMap = fetch) {
  const paths = await watchPaths(fetchMap)
  const tmp = file + "." + randomUUID() + ".tmp"
  await writeFile(tmp, JSON.stringify(paths), { flag: "wx" })
  await rename(tmp, file)
  return paths
}

let refresh: Promise<unknown> | undefined
let retryAt = 0

// The saved list renews itself when staff search, so new watches appear without a command.
// A slow or failed refresh leaves the previous list in use.
export async function watchLinks(
  report: (error: unknown) => void,
  file = savedList,
  fetchMap = fetch
): Promise<string[]> {
  const age = await stat(file).then(
    ({ mtimeMs }) => Date.now() - mtimeMs,
    () => Infinity
  )
  if (age > maxAge && Date.now() >= retryAt) {
    refresh ??= refreshWatchLinks(file, fetchMap)
      .catch((error) => {
        retryAt = Date.now() + retryDelay
        report(error)
      })
      .finally(() => (refresh = undefined))
    await Promise.race([refresh, wait(age === Infinity ? 30000 : 3000)])
  }
  return JSON.parse(await readFile(file, "utf8"))
}
