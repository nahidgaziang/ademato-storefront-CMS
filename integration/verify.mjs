import assert from "node:assert/strict"
import { slots } from "../src/placementCatalog.ts"
const viewer = "http://127.0.0.1:3100"
const api = "http://127.0.0.1:3001/api/storefront/"
const key = process.env.STOREFRONT_READ_TOKEN
if (!/^[a-f0-9]{64}$/.test(key ?? "")) throw Error("Set STOREFRONT_READ_TOKEN before testing.")
async function get(path) {
  const r = await fetch(api + path, {
    headers: { authorization: "Bearer " + key },
    redirect: "manual",
  })
  assert.equal(r.status, 200, path)
  return r.json()
}
const decode = (s) =>
  s
    .replaceAll("&amp;", "&")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
async function page(path, expected = 200) {
  const r = await fetch(viewer + path, { redirect: "manual" })
  assert.equal(r.status, expected, path)
  const html = await r.text()
  assert.ok(!html.includes(key))
  if (expected !== 200) return r
  assert.match(r.headers.get("x-robots-tag") || "", /noindex/)
  assert.doesNotMatch(
    html,
    /temporarily unavailable|googletagmanager\.com|connect\.facebook\.net|\/api\/subscribe/
  )
  return html
}
assert.equal((await fetch(api + "journal")).status, 401)
const topics = (await get("categories")).items
const list = await get("journal?curated=1")
assert.ok(topics.length && list.lead, "Import and publish the Journal before running this check.")
const home = await page("/journal")
assert.ok(home.includes('href="/journal/' + list.lead.slug + '"'))
const all = []
for (let i = 1; i <= Math.max(1, list.totalPages); i++) {
  const result = i === 1 ? list : await get("journal?curated=1&page=" + i)
  const index = i === 1 ? home : await page("/journal?page=" + i)
  const stories = result.lead ? [result.lead, ...result.items] : result.items
  for (const { slug } of stories) {
    assert.ok(index.includes('href="/journal/' + slug + '"'), slug)
    all.push(slug)
  }
}
assert.equal(new Set(all).size, all.length)
assert.equal(all.length, (await get("journal")).total)
for (const c of topics) {
  for (const sub of [null, ...c.subcategories]) {
    const path = "/journal/" + c.slug + (sub ? "/" + sub.slug : "")
    const query = "journal?category=" + c.slug + (sub ? "&subcategory=" + sub.slug : "")
    for (let pageNo = 1; ; pageNo++) {
      const listing = await get(query + "&page=" + pageNo)
      const html = await page(path + (pageNo > 1 ? "?page=" + pageNo : ""))
      assert.ok(decode(html).includes((sub ?? c).name))
      const main = html.split("<main")[1].split("</main>")[0]
      const links = [...main.matchAll(/href="\/journal\/([a-z0-9-]+)"/g)]
        .map((m) => m[1])
        .filter((s) => all.includes(s))
      assert.deepEqual(links.sort(), listing.items.map((it) => it.slug).sort(), path)
      if (pageNo >= listing.totalPages) break
    }
  }
}
let covers = 0
for (const slug of all) {
  const doc = await get("journal/" + slug)
  const html = await page("/journal/" + slug)
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])[
    "@graph"
  ]
  assert.equal(graph[0]["@type"], "BlogPosting")
  assert.equal(graph[0].headline, doc.title)
  assert.equal(graph[0].mainEntityOfPage, doc.seo.canonical)
  assert.equal(graph[1].itemListElement.at(-1).item, doc.seo.url)
  assert.ok(decode(html).includes("<title>" + doc.seo.title + "</title>"), slug)
  assert.ok(decode(html).includes('rel="canonical" href="' + doc.seo.canonical + '"'))
  assert.ok(decode(html).includes('property="og:title" content="' + doc.seo.socialTitle + '"'))
  assert.ok(decode(html).includes('name="description" content="' + doc.seo.description + '"'))
  assert.match(html, /<article\b/)
  for (const story of doc.related) assert.ok(html.includes('href="/journal/' + story.slug + '"'))
  for (const src of new Set(
    [doc.cover?.src, doc.seo.socialImage?.src, ...doc.gallery.map((g) => g.src)].filter(Boolean)
  )) {
    const image = await fetch(viewer + src)
    assert.equal(image.status, 200)
    assert.match(image.headers.get("content-type"), /^image\//)
    assert.ok((await image.arrayBuffer()).byteLength > 100)
    covers++
  }
}
const map = await page("/sitemap.xml")
const entries = await get("sitemap")
assert.equal(map.match(/<loc>/g).length, entries.items.length + 1)
for (const item of entries.items) assert.ok(map.includes("<loc>" + item.url + "</loc>"))
for (const slug of [
  "rolex-daytona-investment-guide",
  "patek-philippe-nautilus-history",
  "audemars-piguet-royal-oak-collectors",
  "how-to-authenticate-a-luxury-watch",
  "care-and-maintenance-protecting-your-timepiece",
]) {
  const r = await page("/journal/" + slug, 308)
  assert.equal(r.headers.get("location"), "/journal")
}
for (const path of [
  "/journal/unknown-journal-path",
  "/journal/" + topics[0].slug + "/missing-sub",
  "/journal?page=0",
  "/journal?page=100000",
  "/editorial-media/journal/missing/invalid",
])
  await page(path, 404)
// Check the catalog against the actual server-rendered templates. The desktop
// menu is inserted when opened, so its interaction is covered by browser QA.
const locations = {
  "/": ["home-hero", "home-network", "home-standard"],
  "/about": [
    "about-difference",
    "journey-1",
    "journey-2",
    "journey-3",
    "journey-4",
    "team-alex",
    "team-nathan",
    "team-ariel",
    "team-menachem",
    "team-mark",
    "team-gabe",
  ],
  "/journal": ["journal-lead"],
  "/wholesale": ["wholesale-hero", "wholesale-portal"],
  "/shop": ["shop-hero"],
  "/archive": ["archive-hero"],
  "/contact": ["contact-hero"],
  "/authenticity": ["authenticity"],
  "/careers": ["careers"],
  "/press": ["press"],
}
assert.deepEqual(
  [...Object.values(locations).flat(), "editorial-menu"].sort(),
  slots.map((s) => s.key).sort()
)
const live = (await get("placements")).items
assert.equal(new Set(live.map((p) => p.slot)).size, live.length)
for (const [url, keys] of Object.entries(locations)) {
  const html = await page(url)
  const tags = [...html.matchAll(/<img\b[^>]*data-placement="([^"]+)"[^>]*>/g)]
  for (const name of keys) {
    const match = tags.filter((t) => t[1] === name)
    const record = live.find((p) => p.slot === name)
    const original = slots.find((s) => s.key === name)
    if (name === "journal-lead" && !list.lead.cover && (!record?.image || record.image.original))
      continue
    assert.equal(match.length, 1, name)
    const src = match[0][0].match(/\ssrc="([^"]+)"/)?.[1]
    if (
      name === "journal-lead" &&
      (!record?.image || record.image.original) &&
      src === list.lead.cover?.src
    )
      continue
    assert.equal(src, record?.image?.src ?? original.file, name)
    if (record?.mobileImage)
      assert.ok(
        html.includes('srcSet="' + record.mobileImage.src + '"') ||
          html.includes('srcset="' + record.mobileImage.src + '"'),
        name
      )
  }
}
for (const item of slots) {
  const record = live.find((p) => p.slot === item.key)
  const fallback = await fetch(viewer + item.file)
  assert.equal(fallback.status, 200, item.key)
  assert.match(fallback.headers.get("content-type"), /^image\/avif/)
  await fallback.body.cancel()
  if (!record) continue
  assert.ok(record.image && typeof record.image.original === "boolean", item.key)
  if (!item.mobile) assert.equal(record.mobileImage, null)
  for (const img of [record.image, record.mobileImage].filter(Boolean)) {
    assert.ok(img.src.startsWith("/editorial-media/placements/" + item.key + "/"))
    const file = await fetch(viewer + img.src)
    assert.equal(file.status, 200, item.key)
    assert.match(file.headers.get("cache-control"), /no-store/)
    assert.match(file.headers.get("content-type"), /^image\//)
    assert.ok((await file.arrayBuffer()).byteLength > 100)
  }
}
console.log({
  websiteLocations: slots.length,
  publishedLocations: live.length,
  articles: all.length,
  images: covers,
  categories: topics.length,
  subcategories: topics.flatMap((c) => c.subcategories).length,
  sitemap: entries.items.length + 1,
  redirects: 5,
  missing: 5,
})
