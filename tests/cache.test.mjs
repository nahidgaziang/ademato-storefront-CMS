import { test } from "node:test"
import assert from "node:assert/strict"
import { deliver } from "../src/cache/delivery.ts"
import { validTag, dataTag, edgeTags, slotsByPage } from "../src/cache/policy.ts"
import { slots } from "../src/placementCatalog.ts"

test("Reader accepts only authenticated, bounded editorial invalidations", async (t) => {
  const viewer = process.env.STOREFRONT_TEST_ORIGIN
  const key = process.env.CMS_REVALIDATION_SECRET
  if (!viewer || !key) return t.skip("Set the test reader and its revalidation secret.")
  assert.match(viewer, /^http:\/\/127\.0\.0\.1:\d+$/)
  const url = viewer + "/api/revalidate"
  const page = await fetch(viewer + "/journal")
  assert.equal(page.status, 200)
  assert.equal(page.headers.get("x-content-type-options"), "nosniff")
  assert.equal(page.headers.get("x-frame-options"), "DENY")
  assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/)
  await page.body?.cancel()
  const post = async (tags, token = key) =>
    (
      await fetch(url, {
        method: "POST",
        redirect: "error",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ tags }),
      })
    ).status
  assert.equal((await fetch(url)).status, 405)
  assert.equal(await post(["cms-journal"], process.env.STOREFRONT_READ_TOKEN ?? "wrong"), 401)
  for (const tags of [
    [],
    ["cms-journal", "r2:inventory"],
    ["cms-*"],
    Array(26).fill("cms-journal"),
  ])
    assert.equal(await post(tags), 400)
  assert.equal(await post(["cms-journal"]), 204)
})

test("All 24 slots have targeted page and asset tags", () => {
  assert.deepEqual(
    [...Object.values(slotsByPage).flat(), "editorial-menu"].sort(),
    slots.map((s) => s.key).sort()
  )
  for (const [page, keys] of Object.entries(slotsByPage)) {
    for (const key of keys) {
      const tag = "cms-slot-" + key
      assert.ok(edgeTags(page).includes(tag))
      assert.deepEqual(edgeTags("/editorial-media/placements/" + key + "/image"), [tag])
      for (const other of Object.keys(slotsByPage))
        if (other !== page) assert.ok(!edgeTags(other).includes(tag))
    }
  }
  assert.ok(edgeTags("/journal/test").includes("cms-slot-editorial-menu"))
  assert.ok(!edgeTags("/shop").includes("cms-journal"))
  assert.deepEqual(edgeTags("/sitemap.xml"), ["cms-sitemap"])
  for (const [path, page] of [
    ["journal?curated=1&page=2", "/journal"],
    ["journal?category=market&page=3", "/journal/market"],
    ["journal?category=market&subcategory=news", "/journal/market/news"],
    ["journal/rolex", "/journal/rolex"],
  ]) {
    assert.ok(edgeTags(page).includes(dataTag(path)))
  }
  for (const tag of [
    "r2:inventory",
    "cms-*",
    "cms-slot-unknown",
    "cms-post-../",
    "cms-post-" + "a".repeat(121),
    null,
  ])
    assert.equal(validTag(tag), false)
})

const env = {
  CMS_REVALIDATE_ORIGIN: "http://127.0.0.1:3101",
  CMS_REVALIDATION_SECRET: "a".repeat(64),
  CMS_CF_ZONE_ID: "b".repeat(32),
  CMS_CF_API_TOKEN: "test-only",
}
const tags = ["cms-placements", "cms-slot-home-hero", "cms-featured", "cms-post-one"]
test("Next expires first, dry run never calls the edge, live mode sends only specific tags", async () => {
  const calls = []
  const send = async (url, opts) => {
    assert.equal(opts.redirect, "error")
    assert.equal(opts.method, "POST")
    calls.push([url, opts.headers.Authorization, JSON.parse(opts.body)])
    return url.startsWith("http:")
      ? new Response(null, { status: 204 })
      : Response.json({ success: true })
  }
  await deliver(tags, env, send)
  assert.deepEqual(calls, [
    [
      env.CMS_REVALIDATE_ORIGIN + "/api/revalidate",
      "Bearer " + env.CMS_REVALIDATION_SECRET,
      { tags },
    ],
  ])
  await deliver(tags, { ...env, CMS_CF_MODE: "live" }, send)
  assert.equal(calls.length, 3)
  assert.deepEqual(calls[2], [
    "https://api.cloudflare.com/client/v4/zones/" + env.CMS_CF_ZONE_ID + "/purge_cache",
    "Bearer test-only",
    { tags: ["cms-slot-home-hero", "cms-post-one"] },
  ])
})
test("Invalid destinations, reader failures and negative edge acknowledgements fail delivery", async () => {
  const live = { ...env, CMS_CF_MODE: "live" }
  let requests = 0
  const send = async () => {
    requests++
    return new Response(null, { status: 503 })
  }
  await assert.rejects(
    deliver(tags, { ...live, CMS_REVALIDATE_ORIGIN: "https://example.org" }, send)
  )
  assert.equal(requests, 0)
  await assert.rejects(deliver(tags, live, send))
  assert.equal(requests, 1)
  await assert.rejects(
    deliver(tags, live, async (url) =>
      url.startsWith("http:")
        ? new Response(null, { status: 204 })
        : Response.json({ success: false })
    )
  )
})
