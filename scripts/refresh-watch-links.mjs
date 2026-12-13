import { writeFile, rename } from "node:fs/promises"
import { randomUUID } from "node:crypto"

const response = await fetch("https://www.adematowatches.com/sitemap.xml", {
  redirect: "error",
  signal: AbortSignal.timeout(30000),
})
if (!response.ok) throw Error("Sitemap unavailable, HTTP " + response.status)
const xml = await response.text()
const paths = new Set()
for (const match of xml.matchAll(
  /<loc>\s*https:\/\/(?:www\.)?adematowatches\.com(\/watches\/[A-Za-z0-9-]+)\/?\s*<\/loc>/g
)) {
  paths.add(match[1])
}
if (!paths.size || !xml.includes("</urlset>"))
  throw Error("No complete listing sitemap found. Kept the previous snapshot.")
const tmp = "watch-links.json." + randomUUID() + ".tmp"
await writeFile(tmp, JSON.stringify([...paths].sort()), { flag: "wx" })
await rename(tmp, "watch-links.json")
console.log("Refreshed", paths.size, "public watch links")
