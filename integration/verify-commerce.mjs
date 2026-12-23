import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { createRequire } from "node:module"
import { join, resolve } from "node:path"

// Before sending even synthetic data, verify both the compiled service adapters
// and the running reader. Never follow redirects on a submission.
const root = resolve(process.argv[2] || "")
const server = join(root, "review/.next/server")
const detailChunks = join(root, "review/.next/static/chunks/app/watches/[slug]")
const productScript = readdirSync(detailChunks)
  .filter((file) => file.endsWith(".js"))
  .map((file) => readFileSync(join(detailChunks, file), "utf8"))
  .join("\n")
assert.ok(
  productScript.includes("/api/watches/") && productScript.includes("/photo"),
  "The product share button must use the local photo handler"
)
const bundle = readdirSync(server, { recursive: true })
  .filter((name) => name.endsWith(".js"))
  .map((name) => readFileSync(join(server, name), "utf8"))
  .join("\n")
for (const marker of ["[local review]", "simulated hold", "review.invalid"])
  assert.ok(bundle.includes(marker), "Missing review adapter: " + marker)
assert.doesNotMatch(
  bundle,
  /api\.airtable\.com|api\.cloudinary\.com|AIRTABLE_API_KEY|PORTAL_CONCIERGE_TOKEN/
)
// The forms fail silently in the browser if the resolver cannot read zod's errors.
const installed = createRequire(join(root, "package.json"))
const { z } = installed("zod")
const form = z.object({ name: z.string().min(1, "Name is required") })
const checked = await installed("@hookform/resolvers/zod").zodResolver(form)({ name: "" }, undefined, {
  fields: {},
})
assert.equal(checked.errors.name?.message, "Name is required", "Form errors must reach the page")
const origin = "http://127.0.0.1:3100"
async function request(path, options, status = 200) {
  const r = await fetch(origin + path, {
    ...options,
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
  })
  assert.equal(r.headers.get("x-storefront-mode"), "local-review", path)
  assert.match(r.headers.get("x-robots-tag") || "", /noindex/)
  assert.equal(r.status, status, path)
  return r
}
async function get(path) {
  return (await request("/api/" + path)).json()
}
const page = async (path) => {
  const html = await (await request(path)).text()
  assert.doesNotMatch(
    html,
    /NEXT_HTTP_ERROR_FALLBACK|googletagmanager\.com|connect\.facebook\.net|temporarily unavailable|Application error/i,
    path
  )
  assert.match(html, /Simulated submissions/, path)
  assert.doesNotMatch(html, /<title>Journal \| Ademato<\/title>/, path)
  return html
}
const shop = await get("shop?first=12")
const sold = await get("archive?first=12")
for (const [route, listing] of [
  ["shop", shop],
  ["archive", sold],
]) {
  assert.ok(listing.watches.length && listing.hasNextPage)
  assert.ok(
    listing.watches.every((w) => !w.stolen && (w.status === "SOLD") === (route === "archive"))
  )
  const next = await get(
    route + "?first=12&state=" + encodeURIComponent(JSON.stringify(listing.paginationState))
  )
  assert.ok(
    next.watches.length &&
      next.watches.every((w) => !listing.watches.some((old) => old.id === w.id))
  )
}
const watch = shop.watches.find((w) => w.status === "AVAILABLE")
assert.ok(watch)
const byBrand = await get("shop?brand=" + encodeURIComponent(watch.brand))
assert.ok(
  byBrand.watches.length &&
    byBrand.watches.every((w) => w.brand.toLowerCase() === watch.brand.toLowerCase())
)
const oldest = await get("shop?sort=oldest&first=3")
assert.notEqual(oldest.watches[0].id, shop.watches[0].id)
const matches = await get("search?q=" + encodeURIComponent(watch.sku))
assert.ok(matches.results.some((w) => w.id === watch.id))
assert.deepEqual((await get("search?q=a")).results, [])
assert.equal((await get("watches/" + watch.id)).sku, watch.sku)
const photo = await request("/api/watches/" + watch.id + "/photo")
assert.equal(photo.headers.get("content-type"), "image/jpeg")
assert.equal(Buffer.from(await photo.arrayBuffer()).readUInt16BE(), 0xffd8)
await request("/api/watches/review-missing-watch", undefined, 404)
// A single record can pass even when the next product has stale detail data.
const examples = [
  ...shop.watches.filter((item) => item.status === "AVAILABLE").slice(0, 3),
  ...sold.watches.slice(0, 3),
]
for (const item of examples) {
  const redirect = await request("/watch/" + item.id, undefined, 308)
  const path = redirect.headers.get("location")
  assert.match(path, /^\/watches\/[\w-]+$/)
  const detail = await page(path)
  assert.ok(detail.includes(item.sku))
  const links = [...detail.matchAll(/href="(\/(?:invoice|request-similar)\?[^"]*)"/g)].map(
    (match) => match[1].replaceAll("&amp;", "&")
  )
  const expected =
    item.status === "SOLD"
      ? "/request-similar?watchId=" + item.id
      : "/invoice?intent=b2b&target=" + item.id
  assert.ok(
    links.includes(expected),
    item.sku + " " + item.status + " received " + links.join(", ")
  )
  if (item.status === "SOLD")
    assert.ok(!links.some((link) => link.startsWith("/invoice?")), item.sku + " offers an invoice")
}
console.log("Verified product links for", examples.map((item) => item.sku).join(", "))
for (const path of ["/portal", "/wholesale/signup"]) {
  const res = await request(path, undefined, 307)
  assert.equal(res.headers.get("location"), "https://trade.adematowatches.com/sign-in")
}
for (const path of ["/", "/shop", "/archive"]) assert.match(await page(path), /href="\/watches\//)
const routes = [
  "contact",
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
]
for (const route of routes) await page("/" + route)
for (const route of ["internal/invalidate", "webhooks/airtable"])
  await request("/api/" + route, undefined, 404)
console.log(
  "Inventory, search, pagination, product pages, local routes and portal redirects passed."
)

if (process.argv.includes("--forms")) {
  let checks = 0
  async function post(route, data, status = 201) {
    const options =
      data instanceof FormData
        ? { body: data }
        : {
            body: JSON.stringify(data),
            headers: { "content-type": "application/json" },
          }
    const r = await request("/api/" + route, { method: "POST", ...options }, status)
    const result = await r.json()
    assert.equal(result.success, status < 400, route)
    checks++
    return result
  }
  const visitor = {
    firstName: "Review",
    lastName: "Tester",
    preferredContact: "email",
    email: "review@example.invalid",
    phone: "+12025550123",
  }
  await post("subscribe", { email: "invalid" }, 400)
  await post("subscribe", { email: visitor.email })
  const price = await post("leads/request-price", { ...visitor, notes: { model: "Review" } }, 200)
  assert.match(price.leadId, /^review-/)
  const invalidNotes = await request(
    "/api/leads/request-price",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...visitor, notes: "Invalid notes" }),
    },
    400
  )
  const invalid = await invalidNotes.json()
  assert.equal(invalid.error, "Validation failed")
  assert.deepEqual(invalid.details[0].path, ["notes"])
  checks++
  await post("leads/concierge", { ...visitor, requestType: "other", notes: "Isolated form test" })
  await post("leads/concierge", {}, 400)
  // Trade-ins are the visitor's watch. Inventory records can have no model.
  const tradeIn = {
    ...visitor,
    tradeInBrand: "Rolex",
    tradeInModel: "Datejust",
    tradeInCondition: "Good",
  }
  await post("leads/trade", { ...tradeIn, tradeInModel: "" }, 400)
  await post("leads/trade", tradeIn)
  await post("leads/appointment", {
    ...visitor,
    appointmentType: "viewing",
    appointmentDate: "2030-12-01",
    appointmentTime: "11:00",
    appointmentTimeZone: "UTC",
  })
  await post("leads/invoice", visitor)
  const sale = await post("leads/sell", {
    ...visitor,
    brand: tradeIn.tradeInBrand,
    model: tradeIn.tradeInModel,
    condition: "Good",
  })
  assert.match(sale.leadId, /^review-/)
  const data = new FormData()
  data.append(
    "files",
    new Blob([readFileSync(join(root, "public/placeholder.jpg"))], { type: "image/jpeg" }),
    "review.jpg"
  )
  const photos = await post("uploads/cloudinary", data, 200)
  const asset = photos.assets[0]
  assert.match(asset.url, /^https:\/\/review\.invalid\//)
  await post("leads/sell/photos", { leadId: sale.leadId, photoUrls: [asset.url] }, 200)
  await post("uploads/cloudinary-delete", { publicIds: [asset.publicId] }, 200)
  const order = await post("orders/b2b", {
    customerName: "Review Tester",
    companyName: "Review",
    address: "Local review",
    phone: visitor.phone,
    email: visitor.email,
    itemIds: [watch.id],
  })
  assert.match(order.orderId, /^review-/)
  assert.equal(order.items[0].sku, watch.sku)
  assert.equal(order.onHoldUpdated, 1)
  console.log(checks, "local submission checks passed.")
}
