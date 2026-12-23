import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { discovery, site } from "../integration/review/runtime/discovery.ts"
import { mergePages, renderSitemap } from "../integration/review/runtime/sitemap.ts"
import { watchLinks, watchPaths } from "../src/watchLinks.ts"

const url = site + "/journal/story"
const date = "2026-10-15T00:00:00.000Z"
const photo = { src: "/editorial-media/journal/story/" + "a".repeat(32), alt: "Blue dial" }
const base = [
  { url: site },
  { url: site + "/journal" },
  { url: site + "/watches/AD-26-1234", lastModified: new Date(date) },
]

test("Public discovery respects editorial indexing and uses canonical, versioned media", () => {
  const live = discovery("public")
  const review = discovery("review")
  const rules = [{ userAgent: "*", allow: "/", disallow: ["/api/", "/_next/"] }]
  assert.deepEqual(live.crawlerRules({ rules }), { rules, sitemap: site + "/sitemap.xml" })
  assert.deepEqual(review.crawlerRules({ rules }), { rules: { userAgent: "*", disallow: "/" } })
  const post = {
    publishedAt: date,
    modifiedAt: date,
    seo: { canonical: url, socialImage: photo, noIndex: false },
  }
  const metadata = live.articleMetadata(post)
  assert.equal(metadata.openGraph.url, url)
  assert.equal(metadata.openGraph.images[0].url, site + photo.src)
  assert.equal(metadata.twitter.images[0].alt, photo.alt)
  assert.deepEqual(metadata.robots, { index: true, follow: true })
  assert.deepEqual(review.articleMetadata(post).robots, { index: false, follow: false })
  assert.match(review.image(photo).url, /^http:\/\/127\.0\.0\.1:\d+\//)
  post.seo.noIndex = true
  assert.deepEqual(live.articleMetadata(post).robots, { index: false, follow: true })
  assert.throws(() => live.image({ src: "/preview/social/1" }))
  post.seo.socialImage = null
  assert.equal(live.articleMetadata(post).twitter.card, "summary")
})

test("Merged sitemap preserves watches, deduplicates URLs and only uses real dates", () => {
  const pages = mergePages(site, base, [
    { url, lastModified: date },
    { url, lastModified: "2025-01-01" },
  ])
  assert.equal(pages.size, 4)
  const xml = renderSitemap(site, pages, null)
  assert.ok(xml.includes("<loc>" + url + "</loc><lastmod>" + date + "</lastmod>"))
  assert.ok(xml.includes("<loc>" + site + "/journal</loc></url>"))
  assert.ok(xml.includes("<loc>" + base[2].url + "</loc><lastmod>" + date + "</lastmod>"))
  assert.equal(renderSitemap(site, pages, 1), null)
  assert.throws(() => mergePages(site, base.slice(0, 2), []))
  assert.throws(() => mergePages(site, base, [{ url, lastModified: "bad-date" }]))
  for (const bad of [
    "/admin",
    "/preview",
    "/journal/a?x",
    "/journal/../admin",
    "/journal/a<b",
    ".invalid/journal/a",
  ])
    assert.throws(() => mergePages(site, base, [{ url: site + bad, lastModified: date }]))
})

test("The CMS watch picker accepts a complete flat or partitioned sitemap only", async () => {
  const root = site + "/sitemap.xml"
  const first = renderSitemap(site, mergePages(site, base, []), null)
  const last = renderSitemap(
    site,
    new Map([
      [site + "/watches/second", date],
      [url, date],
    ]),
    null
  )
  const index =
    "<sitemapindex>" +
    [1, 2].map((n) => "<sitemap><loc>" + root + "?part=" + n + "</loc></sitemap>").join("") +
    "</sitemapindex>"
  const files = new Map([[root, first]])
  const read = async (key) => new Response(files.get(key), { status: files.has(key) ? 200 : 503 })
  assert.deepEqual(await watchPaths(read), ["/watches/AD-26-1234"])
  files.set(root, index)
  files.set(root + "?part=1", first)
  await assert.rejects(watchPaths(read), /503/)
  files.set(root + "?part=2", last.slice(0, -1))
  await assert.rejects(watchPaths(read), /Incomplete/)
  files.set(root + "?part=2", last)
  assert.deepEqual(await watchPaths(read), ["/watches/AD-26-1234", "/watches/second"])
  files.set(root, index.replace(site, "https://example.org"))
  await assert.rejects(watchPaths(read), /Unexpected/)
})

test("The watch picker renews an old list and keeps it when the shop cannot be reached", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "watch-links-"))
  t.after(() => rm(folder, { recursive: true }))
  const file = join(folder, "watch-links.json")
  const xml = renderSitemap(site, mergePages(site, base, []), null)
  let reads = 0
  let online = true
  const read = async () => {
    reads++
    return new Response(xml, { status: online ? 200 : 503 })
  }
  const failures = []
  const list = () => watchLinks((error) => failures.push(error), file, read)
  const current = ["/watches/AD-26-1234"]
  assert.deepEqual(await Promise.all([list(), list()]), [current, current])
  assert.equal(reads, 1)

  await writeFile(file, JSON.stringify(["/watches/old"]))
  assert.deepEqual(await list(), ["/watches/old"])
  assert.equal(reads, 1)
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000)
  await utimes(file, old, old)
  assert.deepEqual(await list(), current)

  await utimes(file, old, old)
  online = false
  assert.deepEqual(await list(), current)
  assert.equal(failures.length, 1)
  const attempts = reads
  assert.deepEqual(await list(), current)
  assert.equal(reads, attempts)
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), current)
})

test("A flat sitemap switches to an index after 50,000 locations without losing boundary rows", () => {
  const pages = new Map()
  for (let i = 1; i <= 50000; i++) pages.set(site + "/watches/" + i, "")
  assert.match(renderSitemap(site, pages, null), /<urlset /)
  pages.set(url, date)
  const index = renderSitemap(site, pages, null)
  assert.match(index, /<sitemapindex /)
  for (const i of [1, 2])
    assert.ok(index.includes("<loc>" + site + "/sitemap.xml?part=" + i + "</loc>"))
  const first = renderSitemap(site, pages, 1)
  assert.equal(first.match(/<url>/g).length, 50000)
  assert.ok(first.includes("/watches/50000</loc>"))
  assert.equal(renderSitemap(site, pages, 2), renderSitemap(site, new Map([[url, date]]), null))
  assert.equal(renderSitemap(site, pages, 3), null)
})

test("Long locations split at the uncompressed byte limit even under 50,000 entries", () => {
  const pages = new Map()
  const prefix = site + "/watches/" + "x".repeat(1900)
  for (let i = 0; i < 27500; i++) pages.set(prefix + i, date)
  const first = renderSitemap(site, pages, 1)
  const last = renderSitemap(site, pages, 2)
  assert.ok(Buffer.byteLength(first) <= 50 * 1024 * 1024)
  assert.equal(first.match(/<url>/g).length + last.match(/<url>/g).length, pages.size)
})
