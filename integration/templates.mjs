import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { slots } from "../src/placementCatalog.ts"

// The reviewed snapshot supplies the actual storefront components. Only the
// approved routes below enter the reader. No worker, webhook or admin routes.
export function prepareTemplates(snapshot, review) {
  // These imports and the obsolete consent helper are unused in the pinned
  // snapshot. Keep the generated copy compatible with strict reader checks.
  for (const [file, remove, replacement] of [
    ["components/booking/select-date-time-card.tsx", "useMemo, useState", "useMemo"],
    ["components/search-overlay.tsx", "Search, X, Loader2", "Search, Loader2"],
    ["components/shop/shop-top-bar.tsx", /import \{ (Input|Label) \} from "@\/components\/ui\/(input|label)"\r?\n/g, ""],
    ["lib/airtable/queries.ts", "buildSearchFilter, ", ""],
    ["lib/consent.ts", /function isSignal\(value: unknown\)[^}]*\}\r?\n/, ""],
  ]) {
    const path = join(snapshot, "src", file)
    const original = readFileSync(path, "utf8")
    const cleaned = original.replace(remove, replacement)
    if (cleaned !== original) writeFileSync(path, cleaned)
  }
  const read = (file) =>
    readFileSync(join(snapshot, "src", file + ".tsx"), "utf8").replaceAll("\r\n", "\n")
  const save = (name, source) => {
    const file = join(review, name + ".tsx")
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(
      file,
      source
        .replaceAll('from "next/image"', 'from "@review/app/website-image"')
        .replaceAll('from "next/link"', 'from "@review/app/link"')
        .replaceAll(
          'from "@/components/editorial/page-shell"',
          'from "@review/components/editorial/page-shell"'
        )
    )
  }
  const originals = slots.map(({ key, file, alt }) => {
    const output = join(review, "public", file)
    mkdirSync(dirname(output), { recursive: true })
    copyFileSync(join(snapshot, "public", file), output)
    return { key, file, alt }
  })
  writeFileSync(join(review, "media.json"), JSON.stringify(originals))

  for (const name of ["about", "wholesale", "authenticity", "press", "careers"]) {
    const page = "app/" + name + "/page"
    save(page, read(page))
  }
  const shell = "components/editorial/page-shell"
  save(shell, read(shell))
  // Cloudflare's /cdn-cgi/image transform does not exist on localhost.
  const product = read("components/product/product-info")
  const share = "watchShareImageUrl(watch.primaryImage, window.location.origin)"
  if (!product.includes(share)) throw Error("Review the product photo share handler")
  mkdirSync(join(review, "components/product"), { recursive: true })
  writeFileSync(
    join(review, "components/product/product-info.tsx"),
    product
      .replace(
        share,
        'watch.primaryImage ? "/api/watches/" + encodeURIComponent(watch.id) + "/photo" : null'
      )
      .replace("watchShareImageUrl, ", "")
  )
  const panels = [
    "hero-carousel",
    "collectors-circle-hero",
    "editorial-feature",
    "testimonial-slider",
  ]
  let home = read("app/page")
  for (const name of panels) {
    const file = "components/" + name
    let source = read(file)
    // Keep both actions inside short phone banners when the buttons wrap.
    if (name === "hero-carousel")
      source = source.replace(
        'className="absolute"',
        'className="home-banner-copy absolute max-sm:inset-x-5 max-sm:bottom-10"'
      )
    if (name === "editorial-feature")
      source = source
        .replace("import Link", 'import Image from "@review/app/website-image"\nimport Link')
        .replace("<img", "<Image")
    save(file, source)
    home = home.replace('from "@/' + file + '"', 'from "@review/' + file + '"')
  }

  save("app/page", home)
  for (const route of ["shop", "archive", "contact"]) {
    const file = "app/" + route + "/page"
    let source = read(file)
    if (route === "contact") {
      const map = source.indexOf("function ShowroomMap()")
      if (map < 0) throw Error("Review the contact map integration")
      source =
        source.slice(0, map).replace('import { useThirdPartyAllowed } from "@/lib/use-consent"\n', "") +
        'function ShowroomMap(){return <p className="bg-secondary p-6 text-center text-sm">External map disabled in local review.</p>}'
    }
    save(file, source)
  }
  for (const route of [
    "concierge",
    "faq",
    "invoice",
    "invoice/thank-you",
    "privacy",
    "request-price",
    "request-similar",
    "returns",
    "sell",
    "shipping",
    "terms",
    "trade",
    "trade/for-watch",
    "watch/[id]",
    "watches/[slug]",
    "portal",
    "wholesale/signup",
  ]) {
    const file = "app/" + route + "/page"
    mkdirSync(dirname(join(review, file)), { recursive: true })
    if (route === "watches/[slug]") {
      writeFileSync(
        join(review, file + ".tsx"),
        read(file).replace('import { formatPrice } from "@/lib/domain/watch"\n', "").replace(
          "@/components/product/product-info",
          "@review/components/product/product-info"
        )
      )
    } else copyFileSync(join(snapshot, "src", file + ".tsx"), join(review, file + ".tsx"))
  }
  for (const file of ["image placeholder.jpg", "placeholder.jpg", "placeholder.svg"])
    copyFileSync(join(snapshot, "public", file), join(review, "public", file))

  for (const route of [
    "shop",
    "archive",
    "search",
    "watches/[id]",
    "products/interest",
    "orders/b2b",
    "subscribe",
    "leads/appointment",
    "leads/concierge",
    "leads/invoice",
    "leads/sell",
    "leads/sell/photos",
    "leads/trade",
    "leads/[type]",
    "uploads/cloudinary",
    "uploads/cloudinary-delete",
  ]) {
    const file = "app/api/" + route + "/route.ts"
    mkdirSync(dirname(join(review, file)), { recursive: true })
    if (route === "leads/[type]") {
      // Zod 4 requires an explicit record key schema and exposes issues.
      const source = readFileSync(join(snapshot, "src", file), "utf8").replaceAll("\r\n", "\n")
      writeFileSync(
        join(review, file),
        source
          .replace("z.record(z.any())", "z.record(z.string(), z.any())")
          .replace("error.errors", "error.issues")
          .replace("type LeadInput = z.infer<typeof leadSchema>\n", "")
          .replace("function GET(\n    request:", "function GET(\n    _request:")
      )
    } else copyFileSync(join(snapshot, "src", file), join(review, file))
  }

  // Reuse the source's filters and ranking without importing its Airtable fallback.
  const provider = readFileSync(join(snapshot, "src/lib/inventory/provider.ts"), "utf8").replaceAll(
    "\r\n",
    "\n"
  )
  function extract(start, end) {
    const first = provider.indexOf(start)
    const last = provider.indexOf(end, first + start.length)
    if (first < 0 || last < 0) throw Error("Check storefront inventory provider around " + start)
    return provider.slice(first, last)
  }
  mkdirSync(join(review, "runtime"), { recursive: true })
  // Preserve the snapshot's routes and product slug builder. Do not substitute
  // the request time for a missing last modification date.
  const sitemap = readFileSync(join(snapshot, "src/app/sitemap.ts"), "utf8").replaceAll(
    "\r\n",
    "\n"
  )
  const base = sitemap
    .slice(sitemap.indexOf("import type"))
    .replace(
      'import { listWatchItems } from "@/lib/inventory/provider"',
      'import { listSitemapItems as listWatchItems } from "./r2"'
    )
    .replace('process.env.SITE_URL || "https://www.adematowatches.com"', "site")
    .replaceAll("      lastModified: new Date(),\n", "")
    .replace("watch.updatedAt || new Date()", "watch.updatedAt")
  if (
    !base.includes("listSitemapItems") ||
    !base.includes("const siteUrl = site") ||
    !base.includes("buildWatchSlug(") ||
    base.includes("new Date()")
  )
    throw Error("Review the storefront sitemap adapter")
  writeFileSync(
    join(review, "runtime/storefront-sitemap.ts"),
    'import { site } from "../app/catalog"\n' + base
  )
  // The full public index exceeds the Next.js per-entry cache limit. Keep the
  // upstream mappings and status rules, caching each shard separately.
  const r2 = readFileSync(join(snapshot, "src/lib/inventory/r2-direct.ts"), "utf8").replaceAll(
    "\r\n",
    "\n"
  )
  const begin = r2.indexOf("const cachedFetchAll = unstable_cache(")
  const imports = r2.indexOf("import { unstable_cache }")
  const end = r2.indexOf("export function r2InventoryEnabled(", begin)
  if (imports < 0 || begin < imports || end < begin)
    throw Error("Review inventory cache boundaries")
  writeFileSync(
    join(review, "runtime/r2.ts"),
    'import { cache } from "react"\nimport { loadInventoryShard, reconcileAvailability } from "./availability"\n' +
      r2.slice(imports, begin) +
      `
const cachedShard = unstable_cache(
  async (key: string) => loadInventoryShard(() =>
    fetchJson<WatchIndexEntry[]>("/inventory/_all/" + key + ".json")),
  ["review-shard-v2", R2_BASE],
  { revalidate: 60, tags: ["r2:inventory"] }
)
async function fetchShard(key: string) {
  return cachedShard(key).catch(() => null)
}
async function cachedFetchAll() {
  const shards = await Promise.all(INDEX_SHARDS.map(key => fetchShard(key)))
  if (shards.every(items => items === null))
    return fetchJson<WatchIndexEntry[]>("/inventory/_all.json")
  return shards.flatMap(items => items ?? [])
}

// This feed publishes all eleven shards, including an empty x shard.
// A missing shard must not silently remove hundreds of URLs from search.
export async function listSitemapItems() {
  const shards = await Promise.all(INDEX_SHARDS.map(key => fetchShard(key)))
  if (!shards.every(Array.isArray)) throw Error("Incomplete sitemap inventory")
  return shards.flat().filter(entry => !isStolen(entry)).map(indexToWatchListItem)
}

// There is no inventory webhook in review. Deduplicate detail reads within a
// render only, and use the same cached SKU shard as the shop and archive.
async function readDetail(path: string) {
  const detail = await fetchJson<R2WatchPayload>(path)
  if (!detail || detail.stolen) return null
  const key = detail.sku?.match(/[0-9]$/)?.[0] ?? "x"
  const entries = await fetchShard(key)
  return reconcileAvailability(detail, entries)
}
const cachedFetchBySlug = cache((slug: string) =>
  readDetail("/inventory/by-slug/" + encodeURIComponent(slug) + ".json"))
const cachedFetchById = cache((id: string) =>
  readDetail("/inventory/by-id/" + encodeURIComponent(id) + ".json"))

` +
      r2.slice(end)
  )
  writeFileSync(
    join(review, "runtime/ranking.ts"),
    [
      'import type { WatchListItem } from "@/lib/domain/watch"',
      'import { arrivalTime } from "@/lib/inventory/shop-list-utils"',
      'import { searchScore } from "@/lib/inventory/search-match"',
      "export " + extract("function applyListFilters(", "\n/**"),
      extract("export function rankSearchResults(", "\n/**"),
    ].join("\n")
  )
}
