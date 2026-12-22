import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"
import sharp from "sharp"

const base = process.env.CMS_TEST_ORIGIN
const email = process.env.CMS_TEST_ADMIN_EMAIL
const password = process.env.CMS_TEST_ADMIN_PASSWORD
if (!base || !email || !password || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) {
  throw new Error(
    "Set CMS_TEST_ORIGIN to a loopback test server and provide CMS_TEST_ADMIN_EMAIL and CMS_TEST_ADMIN_PASSWORD."
  )
}

async function api(path, { token, method = "GET", data, expected = [200, 201] } = {}) {
  const res = await fetch(base + "/api/" + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "JWT " + token } : {}),
    },
    redirect: "error",
    body: data && JSON.stringify(data),
  })
  const json = await res.json()
  assert.ok(
    expected.includes(res.status),
    method + " " + path + " returned " + res.status + " " + (json.errors?.[0]?.message ?? "")
  )
  return json
}

const denied = [401, 403, 404]
async function review(path, token, action, note = "", expected = [200], previous) {
  const route = path + "/review"
  const snapshot = previous || (await api(route, { token }))
  return api(route, {
    token,
    method: "POST",
    expected,
    data: { action, note, event: snapshot.history[0]?.id, updatedAt: snapshot.updatedAt },
  })
}
async function preview(id, token, expected = 200) {
  const response = await fetch(base + "/preview/" + id, {
    headers: token ? { authorization: "JWT " + token } : {},
  })
  assert.equal(response.status, expected)
  assert.match(response.headers.get("x-robots-tag") || "", /noindex/)
  assert.match(response.headers.get("cache-control") || "", /no-store/)
  return response.text()
}
const login = (email, password) => api("users/login", { method: "POST", data: { email, password } })

async function dashboardStatus(token, id, expected) {
  const response = await fetch(base + "/admin", {
    headers: { authorization: "JWT " + token },
    redirect: "error",
  })
  const html = await response.text()
  const row = html.split('href="/admin/collections/posts/' + id + '"')[1]?.split("</a>")[0]
  assert.ok(row, "Missing dashboard row for article " + id)
  assert.ok(row.includes('class="journal-status">' + expected + "</span>"), row)
}
const content = {
  root: {
    type: "root",
    version: 1,
    indent: 0,
    direction: "ltr",
    format: "",
    children: [
      {
        type: "paragraph",
        version: 1,
        indent: 0,
        direction: "ltr",
        format: "",
        children: [
          {
            type: "text",
            version: 1,
            text: "Journal test paragraph",
            detail: 0,
            format: 0,
            mode: "normal",
            style: "",
          },
        ],
      },
    ],
  },
}

test("Staff pages use fresh nonces and private responses cannot be framed", async () => {
  const nonces = new Set()
  for (const path of ["/admin/login", "/admin/login", "/admin/forgot", "/preview/journal", "/api/posts"]) {
    const response = await fetch(base + path, { redirect: "manual" })
    const headers = response.headers
    const policy = headers.get("content-security-policy") ?? ""
    assert.match(policy, /frame-ancestors 'none'/)
    assert.equal(headers.get("x-frame-options"), "DENY")
    assert.equal(headers.get("x-content-type-options"), "nosniff")
    assert.match(headers.get("cache-control") ?? "", /no-store/)
    const html = await response.text()
    if (path.startsWith("/admin/")) {
      const scripts = policy.split(";").find((value) => value.trim().startsWith("script-src"))
      assert.ok(scripts)
      assert.doesNotMatch(scripts, /'unsafe-inline'/)
      const nonce = scripts.match(/'nonce-([^']+)'/)?.[1]
      assert.ok(nonce && !nonces.has(nonce))
      assert.ok(html.includes('nonce="' + nonce + '"'))
      nonces.add(nonce)
    }
  }
})

test("Password help directs staff to an administrator without offering disabled email resets", async () => {
  const help = await fetch(base + "/admin/forgot", { redirect: "error" })
  assert.equal(help.status, 200)
  assert.match(help.headers.get("x-robots-tag") || "", /noindex/)
  const html = await help.text()
  assert.match(html, /Contact a CMS administrator/)
  // Payload can stream this view as a React server component.
  assert.ok(html.includes("/admin/login") && html.includes("Back to sign in"))
  assert.doesNotMatch(html, /<input[^>]+type="email"/)
})

test("Private routes reject anonymous readers", async () => {
  for (const path of [
    "authors",
    "categories",
    "subcategories",
    "placements",
    "activity",
    "topic-paths",
  ]) {
    await api(path, { expected: denied })
  }
  await api("posts?draft=true", { expected: denied })
  await api("users", { expected: denied })
  const admin = await fetch(base + "/admin")
  assert.equal(admin.status, 200)
  assert.match(admin.headers.get("x-robots-tag") || "", /noindex/)
  const posts = await fetch(base + "/api/posts")
  assert.match(posts.headers.get("cache-control") || "", /no-store/)
})

test("Storefront delivery follows publication, revisions, redirects and withdrawal", async (t) => {
  const key = process.env.STOREFRONT_READ_TOKEN
  if (!key) return t.skip("Set STOREFRONT_READ_TOKEN on the disposable test instance.")
  const viewer = process.env.STOREFRONT_TEST_ORIGIN
  if (viewer) assert.match(viewer, /^http:\/\/127\.0\.0\.1:\d+$/)
  const { token } = await login(email, password)
  const endpoint = base + "/api/storefront/"
  const read = async (path, expected = 200) => {
    const res = await fetch(endpoint + path, {
      redirect: "manual",
      headers: { authorization: "Bearer " + key },
    })
    assert.equal(res.status, expected, path)
    assert.match(res.headers.get("cache-control"), /no-store/)
    return res
  }
  const get = async (path) => (await read(path)).json()
  await read("revisions?draft=true", 400)
  assert.equal((await fetch(endpoint + "revisions")).status, 401)
  for (const authorization of ["", "Bearer incorrect", "JWT " + token]) {
    assert.equal((await fetch(endpoint + "journal", { headers: { authorization } })).status, 401)
  }
  assert.equal(
    (
      await fetch(endpoint + "journal", {
        method: "POST",
        headers: { authorization: "Bearer " + key },
      })
    ).status,
    405
  )
  for (const query of ["draft=true", "depth=9", "limit=51", "page=0", "page=1&page=2"]) {
    await read("journal?" + query, 400)
  }
  await read("users", 404)
  const placements = await get("placements")
  if (placements.items.length) {
    const path = placements.items[0].image.src.replace("/editorial-media/", "")
    assert.match((await read(path)).headers.get("content-type"), /^image\//)
  }
  const lookup = async (collection, slug) =>
    (await api(collection + "?where[slug][equals]=" + slug, { token })).docs[0].id
  const slug = "preview-" + randomUUID()
  const title = "Daylight and the blue dial " + slug
  const cover = await upload(
    token,
    await sharp({ create: { width: 720, height: 480, channels: 3, background: "#235" } })
      .png()
      .toBuffer(),
    "png"
  )
  let record
  t.after(async () => {
    if (record) await api(record, { token, method: "DELETE" })
    await api("media/" + cover.id, { token, method: "DELETE" })
  })
  const data = {
    title,
    slug,
    excerpt: "Read the dial in daylight.",
    content,
    coverImage: cover.id,
    author: await lookup("authors", "ademato-editorial"),
    category: await lookup("categories", "the-market"),
    subcategory: await lookup("subcategories", "market-updates"),
    focusKeyword: "internal-keyword",
    _status: "draft",
  }
  const created = await api("posts?draft=true", { method: "POST", token, data })
  record = "posts/" + created.doc.id
  const revise = (data, draft = false) =>
    api(record + (draft ? "?draft=true" : ""), { token, method: "PATCH", data })
  const route = "journal/" + slug
  async function publishedMap() {
    const response = await fetch(viewer + "/sitemap.xml")
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("cache-tag"), "cms-sitemap")
    const xml = await response.text()
    assert.ok(xml.includes("/watches/"))
    return xml
  }
  if (viewer) assert.ok(!(await publishedMap()).includes(slug))
  await read(route, 404)
  assert.ok(!JSON.stringify(await get("journal")).includes(slug))
  await revise({ ...data, _status: "published" })
  const liveState = await get("revisions")
  for (const tag of ["cms-post-" + slug, "cms-topic-the-market", "cms-sub-market-updates", "cms-journal", "cms-sitemap"])
    assert.ok(liveState[tag], tag)
  const cards = await get("journal?category=the-market&subcategory=market-updates&limit=1")
  assert.equal(cards.items[0]?.title, title)
  assert.ok(!("content" in cards.items[0]))
  assert.ok(!(await get("journal?category=know-your-rolex")).items.some((d) => d.slug === slug))
  const featured = await get("featured")
  if (featured.selection === "latest") assert.equal(featured.article.slug, slug)
  else assert.equal(featured.selection, "manual")
  assert.ok((await get("categories")).items.some((d) => d.slug === "the-market"))
  const doc = await get(route)
  const entry = (story) =>
    "<loc>" + story.seo.url + "</loc><lastmod>" + story.modifiedAt + "</lastmod>"
  if (viewer) assert.ok((await publishedMap()).includes(entry(doc)))
  assert.equal(doc.content[0].children[0].text, "Journal test paragraph")
  assert.doesNotMatch(
    JSON.stringify(doc),
    /internal-keyword|createdBy|sourcePath|"id":|\/api\/media|filename|@example.test/
  )
  assert.ok((await get("sitemap")).items.some((d) => d.url.endsWith("/" + slug)))
  const asset = doc.cover.src.replace("/editorial-media/", "")
  assert.match((await read(asset)).headers.get("content-type"), /^image\//)
  await read(asset.slice(0, -32) + "0".repeat(32), 404)
  await revise({ title: "Private revision", slug: slug + "-next", _status: "draft" }, true)
  assert.deepEqual(await get("revisions"), liveState)
  if (viewer) assert.ok((await publishedMap()).includes(entry(doc)))
  assert.equal((await get(route)).title, title)
  await read(route + "-next", 404)
  if (viewer) {
    for (const url of ["/journal", "/" + route]) {
      const page = await fetch(viewer + url)
      assert.equal(page.status, 200)
      const markup = await page.text()
      assert.ok(markup.includes(title))
      assert.ok(!markup.includes(key) && !markup.includes("Private revision"))
      assert.equal(markup.includes("Journal test paragraph"), url !== "/journal")
    }
    assert.equal((await fetch(viewer + doc.cover.src)).status, 200)
    const small = doc.cover.src + "?w=320"
    for (let repeat = 0; repeat < 2; repeat++) {
      const variant = await fetch(viewer + small)
      assert.equal(variant.status, 200)
      assert.match(variant.headers.get("cache-control"), /no-store/)
      assert.equal(variant.headers.get("cache-tag"), "cms-post-" + slug)
      const meta = await sharp(Buffer.from(await variant.arrayBuffer())).metadata()
      assert.equal(meta.width, 320)
      assert.equal(meta.height, 213)
    }
    assert.equal((await fetch(viewer + doc.cover.src + "?w=321")).status, 400)
  }
  await revise({ title: "New title", slug: slug + "-next", noIndex: true, _status: "published" })
  const movedState = await get("revisions")
  assert.notEqual(movedState["cms-post-" + slug], liveState["cms-post-" + slug])
  assert.ok(movedState["cms-post-" + slug + "-next"])
  assert.equal(movedState["cms-placements"], liveState["cms-placements"])
  if (viewer) {
    const old = await fetch(viewer + "/" + route, { redirect: "manual" })
    assert.equal(old.status, 308)
    const next = await fetch(viewer + "/" + route + "-next")
    assert.match(await next.text(), /New title/)
    assert.ok(next.headers.get("cache-tag").split(",").includes("cms-post-" + slug + "-next"))
    assert.ok(!(await (await fetch(viewer + "/journal")).text()).includes(title))
  }
  assert.equal((await read(route, 308)).headers.get("location"), "/" + route + "-next")
  assert.equal((await get(route + "-next")).seo.noIndex, true)
  assert.ok(!JSON.stringify(await get("sitemap")).includes(slug))
  if (viewer) {
    assert.ok(!(await publishedMap()).includes(slug))
    await revise({ noIndex: false, _status: "published" })
    const currentStory = await get(route + "-next")
    const xml = await publishedMap()
    assert.ok(xml.includes(entry(currentStory)))
    assert.ok(!xml.includes("<loc>" + doc.seo.url + "</loc>"))
    assert.notEqual(currentStory.modifiedAt, doc.modifiedAt)
  }
  await read(asset, 404)
  if (viewer) assert.equal((await fetch(viewer + doc.cover.src + "?w=320")).status, 404)
  const current = (await get(route + "-next")).cover.src
  await api(record + "/archive", { token, method: "POST" })
  await read(route, 404)
  await read(route + "-next", 404)
  await read(current.replace("/editorial-media/", ""), 404)
  if (viewer) {
    assert.ok(!(await publishedMap()).includes(slug))
    assert.equal((await fetch(viewer + current + "?w=320")).status, 404)
    assert.equal((await fetch(viewer + "/" + route + "-next")).status, 404)
    assert.equal((await fetch(viewer + current)).status, 404)
  }
})

test("Editors curate live stories, tables, action buttons and watch links", async (t) => {
  const key = process.env.STOREFRONT_READ_TOKEN
  if (!key) return t.skip("Set the test read token.")
  const { token } = await login(email, password)
  const get = async (route) => {
    const res = await fetch(base + "/api/storefront/" + route, {
      headers: { authorization: "Bearer " + key },
    })
    assert.equal(res.status, 200)
    return res.json()
  }
  const globalPath = "globals/featured"
  await api(globalPath, { expected: denied })
  const initial = await api(globalPath + "?depth=0", { token })
  const select = (lead, menu, expected = [200]) =>
    api(globalPath, { token, method: "POST", data: { lead, menu }, expected })
  const created = []
  t.after(async () => {
    await select(initial.lead ?? null, initial.menu ?? null)
    for (const id of created.reverse()) await api("posts/" + id, { token, method: "DELETE" })
  })
  const bySlug = async (name, slug) =>
    (await api(name + "?where[slug][equals]=" + slug, { token })).docs[0].id
  const template = {
    title: "Reference guide",
    excerpt: "Collectors’ notes on blue dials",
    content,
    author: await bySlug("authors", "ademato-editorial"),
    category: await bySlug("categories", "the-market"),
    subcategory: await bySlug("subcategories", "market-updates"),
  }
  async function create(published) {
    const { doc } = await api("posts" + (published ? "" : "?draft=true"), {
      token,
      method: "POST",
      data: {
        ...template,
        slug: "guide-" + randomUUID(),
        _status: published ? "published" : "draft",
      },
    })
    created.push(doc.id)
    return doc
  }
  const a = await create(true),
    b = await create(true),
    c = await create(false)
  await select(c.id, b.id, [400])
  await select(a.id, b.id)
  assert.equal((await get("featured")).menu.slug, b.slug)
  const curated = await get("journal?curated=1")
  assert.equal(curated.lead.slug, a.slug)
  assert.ok(!curated.items.find((item) => item.slug === a.slug))
  const publish = (data, expected = [200]) =>
    api("posts/" + a.id, {
      token,
      method: "PATCH",
      data: { ...data, _status: "published" },
      expected,
    })
  await publish({ related: [a.id] }, [400])
  await publish({ related: [c.id] }, [400])
  const button = (blockType, href) => ({
    type: "block",
    version: 2,
    format: "",
    fields: { blockType, label: "See details", href },
  })
  const body = (...children) => ({ root: { ...content.root, children } })
  await publish({ content: body(button("watchLink", "https://other.example/watches/test")) }, [400])
  await publish({ content: body(button("callToAction", "javascript:alert(1)")) }, [400])
  const cell = {
    type: "tablecell",
    version: 1,
    headerState: 1,
    colSpan: 1,
    rowSpan: 1,
    children: content.root.children,
  }
  const table = {
    type: "table",
    version: 1,
    children: [{ type: "tablerow", version: 1, children: [cell, { ...cell, headerState: 0 }] }],
  }
  const watch = "/watches/rolex-datejust-AD-TEST"
  await publish({
    related: [b.id],
    content: body(
      table,
      button("callToAction", "/shop"),
      button("watchLink", "https://www.adematowatches.com" + watch)
    ),
  })
  const live = await get("journal/" + a.slug)
  assert.deepEqual(
    live.related.map((x) => x.slug),
    [b.slug]
  )
  assert.equal(live.content[0].children[0].children[0].header, true)
  assert.equal(live.content[1].href, "/shop")
  assert.equal(live.content[2].href, watch)
  const views = [await preview(a.id, token)]
  if (process.env.STOREFRONT_TEST_ORIGIN)
    views.push(
      await (await fetch(process.env.STOREFRONT_TEST_ORIGIN + "/journal/" + a.slug)).text()
    )
  for (const [index, page] of views.entries()) {
    // Staff previews link out. The integrated reader keeps shopping local.
    const origin = index === 0 ? "https://www.adematowatches.com" : ""
    assert.match(page, /<table/)
    assert.ok(page.includes('href="' + origin + watch + '"'))
    assert.ok(page.includes('href="' + origin + '/shop"'))
  }
  await api("posts/" + b.id + "/archive", { token, method: "POST" })
  assert.notEqual((await get("featured")).menu?.slug, b.slug)
  assert.ok(!(await get("journal/" + a.slug)).related.some((item) => item.slug === b.slug))
  if (process.env.STOREFRONT_TEST_ORIGIN) {
    const page = await fetch(process.env.STOREFRONT_TEST_ORIGIN + "/journal/" + a.slug)
    assert.equal(page.status, 200)
    assert.ok(!(await page.text()).includes('href="/journal/' + b.slug + '"'))
  }
})

test("Published SEO, private social images, sitemap visibility and redirect history", async (t) => {
  const { token } = await login(email, password)
  const read = (url, signed = true) =>
    fetch(base + "/preview/" + url, {
      redirect: "manual",
      headers: signed ? { authorization: "JWT " + token } : {},
    })
  const sitemap = async () => {
    const res = await read("journal/sitemap.xml")
    assert.equal(res.status, 200)
    assert.match(res.headers.get("content-type"), /application\/xml/)
    return res.text()
  }
  const find = async (collection, slug) =>
    (await api(collection + "?where[slug][equals]=" + slug, { token })).docs[0].id
  const key = randomUUID()
  const title = "Blue dials " + key
  const slug = "blue-dials-" + key
  const url = "https://www.adematowatches.com/journal/" + slug
  const photo = await upload(
    token,
    await sharp({ create: { width: 1300, height: 820, channels: 3, background: "#286080" } })
      .png()
      .toBuffer(),
    "png"
  )
  let path
  t.after(async () => {
    if (path) await api(path, { token, method: "DELETE" })
    await api("media/" + photo.id, { token, method: "DELETE" })
  })
  const data = {
    title,
    excerpt: "Review of blue dials",
    content,
    socialImage: photo.id,
    author: await find("authors", "ademato-editorial"),
    category: await find("categories", "the-market"),
    subcategory: await find("subcategories", "market-updates"),
    _status: "published",
  }
  const { doc } = await api("posts", { token, method: "POST", data })
  path = "posts/" + doc.id
  assert.equal(doc.slug, slug)
  assert.ok(doc.publicModifiedAt)
  const patch = (data, draft = false, expected = [200]) =>
    api(path + (draft ? "?draft=true" : ""), { token, method: "PATCH", data, expected })
  const route = "journal/" + slug
  for (const address of ["journal", route, "journal/sitemap.xml", "social/" + photo.id]) {
    assert.equal((await read(address, false)).status, 404, address)
  }
  await api("journal-paths", { expected: denied })
  await api("media/" + photo.id, { token, method: "DELETE", expected: [409] })
  const picture = await read("social/" + photo.id)
  assert.equal(picture.status, 200)
  const meta = await sharp(Buffer.from(await picture.arrayBuffer())).metadata()
  assert.deepEqual([meta.width, meta.height], [1200, 630])
  const response = await read(route)
  assert.equal(response.status, 200)
  assert.match(response.headers.get("x-robots-tag"), /noindex/)
  const html = await response.text()
  assert.ok(html.includes("<title>" + title + " | Ademato Journal</title>"))
  assert.ok(html.includes('rel="canonical" href="' + url + '"'))
  assert.match(html, /property="og:title" content="Blue dials/)
  assert.match(html, /name="twitter:card" content="summary_large_image"/)
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])[
    "@graph"
  ]
  assert.equal(graph[0]["@type"], "BlogPosting")
  assert.equal(graph[0].author.name, "Ademato Editorial")
  assert.equal(graph[0].datePublished, doc.publishedAt)
  assert.equal(graph[0].dateModified, doc.publicModifiedAt)
  assert.equal(graph[1]["@type"], "BreadcrumbList")
  assert.equal(graph[1].itemListElement.at(-1).item, url)
  const xml = await sitemap()
  assert.ok(xml.includes("<loc>" + url + "</loc><lastmod>" + doc.publicModifiedAt + "</lastmod>"))
  assert.match(xml, /journal\/the-market\/market-updates</)
  await patch({ canonicalURL: "https://example.org/journal/other", _status: "draft" }, true, [400])
  const next = "changed-" + key
  await patch({ slug: next, seoTitle: "Draft only", noIndex: true, _status: "draft" }, true)
  assert.ok((await sitemap()).includes(url))
  assert.equal((await read("journal/" + next)).status, 404)
  assert.ok(!(await (await read(route)).text()).includes("Draft only"))
  await patch({
    slug: next,
    seoTitle: "Revised SEO",
    metaDescription: "Updated snippet",
    socialTitle: "Sharing title",
    socialDescription: "Share this story",
    socialAlt: "Blue watch",
    noIndex: true,
    _status: "published",
  })
  const redirect = await read(route)
  assert.equal(redirect.status, 308)
  assert.equal(new URL(redirect.headers.get("location"), base).pathname, "/preview/journal/" + next)
  const revised = await (await read("journal/" + next)).text()
  assert.match(revised, /<title>Revised SEO<\/title>/)
  assert.match(revised, /property="og:title" content="Sharing title"/)
  assert.match(revised, /name="description" content="Updated snippet"/)
  assert.ok(!(await sitemap()).includes(key))
  await api("categories", {
    token,
    method: "POST",
    data: { name: "Redirect collision", slug },
    expected: [400],
  })
  const last = "final-" + key
  await patch({
    slug: last,
    noIndex: false,
    canonicalURL: "https://www.adematowatches.com/journal/alternate",
    title: "Closing </script><script>alert(1)</script>",
    _status: "published",
  })
  assert.equal(
    new URL((await read(route)).headers.get("location"), base).pathname,
    "/preview/journal/" + last
  )
  assert.ok(!(await sitemap()).includes(key))
  const safe = await (await read("journal/" + last)).text()
  assert.ok(!safe.includes("</script><script>alert(1)</script>"))
  assert.ok(safe.includes("\\u003c/script>"))
  await patch({ canonicalURL: null, _status: "published" })
  assert.ok((await sitemap()).includes(last))
  await api(path + "/archive", { token, method: "POST" })
  assert.equal((await read(route)).status, 404)
  assert.equal((await read("journal/" + last)).status, 404)
  assert.ok(!(await sitemap()).includes(key))
})

test("Topic history, editorial dates, version restore and protected activity", async (t) => {
  const { token } = await login(email, password)
  const create = async (name, data) => {
    const { doc } = await api(name, { token, method: "POST", data })
    return doc
  }
  const change = async (path, data, expected) =>
    (await api(path, { token, method: "PATCH", data, expected })).doc
  const prefix = "history-" + randomUUID()
  let section, child, post
  t.after(async () => {
    for (const path of [
      post && "posts/" + post.id,
      child && "subcategories/" + child.id,
      section && "categories/" + section.id,
    ])
      if (path) await api(path, { token, method: "DELETE" })
  })
  section = await create("categories", { name: prefix, slug: prefix })
  child = await create("subcategories", {
    name: prefix,
    category: section.id,
    slug: prefix + "-sub",
  })
  const author = (await api("authors?where[slug][equals]=ademato-editorial", { token })).docs[0].id
  const date = "2021-01-12T00:00:00.000Z"
  post = await create("posts", {
    title: "First edition",
    excerpt: "First edition of the guide.",
    slug: prefix + "-story",
    content,
    author,
    category: section.id,
    subcategory: child.id,
    publicationDate: date,
    _status: "published",
  })
  const path = "posts/" + post.id
  assert.equal(post.publishedAt, date)
  const revision = (await api("posts/versions?where[parent][equals]=" + post.id, { token })).docs[0]
  await change(path, { publicationDate: "2099-01-01T00:00:00.000Z", _status: "published" }, [400])
  await change(path, { title: "Second edition", _status: "published" })
  await api("posts/versions/" + revision.id, { token, method: "POST" })
  assert.equal((await api(path, { token })).title, "First edition")
  await change("categories/" + section.id, { slug: prefix + "-new" })
  await change("subcategories/" + child.id, { slug: prefix + "-child" })
  await change("categories/" + section.id, { slug: prefix + "-final" })
  await change(path + "?draft=true", { slug: prefix, _status: "draft" }, [409])
  const viewer = process.env.STOREFRONT_TEST_ORIGIN
  if (viewer) {
    assert.match(viewer, /^http:\/\/127\.0\.0\.1:\d+$/)
    for (const old of [prefix, prefix + "/" + child.slug, prefix + "-new/" + child.slug]) {
      const res = await fetch(viewer + "/journal/" + old, { redirect: "manual" })
      const target =
        "/journal/" + prefix + "-final" + (old.includes("/") ? "/" + prefix + "-child" : "")
      assert.equal(res.status, 308, old)
      assert.equal(new URL(res.headers.get("location"), viewer).pathname, target)
      assert.equal((await fetch(viewer + target, { redirect: "manual" })).status, 200)
    }
  }
  await api(path, { token, method: "DELETE" })
  const id = post.id
  post = null
  if (viewer)
    assert.equal((await fetch(viewer + "/journal/" + prefix, { redirect: "manual" })).status, 404)
  const history = await api("activity?where[resource][equals]=posts&where[record][equals]=" + id, {
    token,
  })
  for (const action of ["publish", "restore revision", "delete"])
    assert.ok(
      history.docs.some((entry) => entry.action === action),
      action
    )
  await api("activity/" + history.docs[0].id, { token, method: "DELETE", expected: denied })
  await api("activity", { token, method: "POST", data: { action: "fake" }, expected: denied })
})

test("Concurrent draft edits cannot reserve the same slug", async (t) => {
  const { token } = await login(email, password)
  const ids = []
  t.after(async () => {
    for (const id of ids) await api("posts/" + id, { method: "DELETE", token })
  })
  for (const title of ["First claim", "Second claim"]) {
    const { doc } = await api("posts?draft=true", {
      method: "POST",
      token,
      data: { title, _status: "draft", sourcePath: "/journal/" + randomUUID() },
    })
    ids.push(doc.id)
    assert.ok(!doc.sourcePath)
  }
  const slug = "concurrent-" + randomUUID()
  const claims = await Promise.all(
    ids.map((id) =>
      api("posts/" + id + "?draft=true", {
        method: "PATCH",
        token,
        data: { slug, _status: "draft" },
        expected: [200, 400],
      })
    )
  )
  assert.equal(claims.filter((result) => result.doc?.slug === slug).length, 1)
  assert.match(claims.find((result) => result.errors)?.errors[0].message, /slug is already in use/)
})

test("Editorial roles, draft ownership and published revisions", async (t) => {
  const admin = await login(email, password)
  const ids = []
  let articleId
  let copyId
  let bylineId
  t.after(async () => {
    if (copyId) await api("posts/" + copyId, { method: "DELETE", token: admin.token })
    if (articleId) await api("posts/" + articleId, { method: "DELETE", token: admin.token })
    if (bylineId) await api("authors/" + bylineId, { method: "DELETE", token: editor.token })
    for (const id of ids) await api("users/" + id, { method: "DELETE", token: admin.token })
  })
  async function staff(role) {
    const data = { email: randomUUID() + "@example.test", password: randomUUID(), role }
    const { doc } = await api("users", { method: "POST", token: admin.token, data })
    ids.push(doc.id)
    return login(data.email, data.password)
  }
  const editor = await staff("editor")
  const author = await staff("contributor")
  for (const user of [editor, author])
    await api("activity", { token: user.token, expected: denied })
  await api("globals/featured", { token: author.token, expected: denied })
  await api("globals/featured", {
    token: author.token,
    method: "POST",
    data: { lead: null },
    expected: denied,
  })
  const other = await staff("contributor")
  const lookup = async (collection, slug) => {
    const { docs } = await api(collection + "?depth=0&where[slug][equals]=" + slug, {
      token: author.token,
    })
    assert.equal(docs.length, 1, slug)
    return docs[0]
  }
  const byline = await lookup("authors", "ademato-editorial")
  const category = await lookup("categories", "the-market")
  const topic = await lookup("subcategories", "market-updates")
  const unrelated = await lookup("subcategories", "the-details")
  assert.equal(topic.category, category.id)
  assert.equal(byline.name, "Ademato Editorial")
  assert.ok(!("email" in byline))
  await api("users/" + editor.user.id, { token: author.token, expected: denied })
  const { doc: guest } = await api("authors", {
    method: "POST",
    token: editor.token,
    data: { name: "Guest", slug: "guest-" + randomUUID() },
  })
  bylineId = guest.id
  await api("authors/" + bylineId, {
    method: "PATCH",
    token: editor.token,
    data: { name: "Guest writer" },
  })
  assert.equal((await lookup("authors", guest.slug)).name, "Guest writer")
  for (const path of ["authors", "categories", "subcategories"]) {
    await api(path, {
      method: "POST",
      token: author.token,
      data: { name: "Restricted", slug: "restricted" },
      expected: denied,
    })
  }
  for (const account of [author, editor]) {
    await api("users/" + account.user.id, {
      method: "PATCH",
      token: account.token,
      data: { role: "administrator" },
      expected: denied,
    })
  }
  const data = {
    title: "Field notes",
    slug: "test-" + randomUUID(),
    excerpt: "Journal excerpt for the editorial review",
    content,
    author: byline.id,
    category: category.id,
    subcategory: topic.id,
  }
  for (const invalid of [
    { subcategory: unrelated.id },
    { author: null },
    { category: null, subcategory: null },
    { slug: category.slug },
  ]) {
    await api("posts", {
      method: "POST",
      token: editor.token,
      data: { ...data, ...invalid, _status: "published" },
      expected: [400],
    })
  }
  await api("posts", {
    method: "POST",
    token: editor.token,
    data: { ...data, slug: "bad slug!", _status: "published" },
    expected: [400],
  })
  await api("posts", {
    method: "POST",
    token: author.token,
    data: { ...data, _status: "published" },
    expected: denied,
  })
  const { doc } = await api("posts?draft=true&depth=0", {
    method: "POST",
    token: author.token,
    data: {
      title: data.title,
      _status: "draft",
      createdBy: other.user.id,
      publicationDate: "2020-02-03T00:00:00.000Z",
    },
  })
  articleId = doc.id
  const path = "posts/" + articleId
  assert.equal(doc._status, "draft")
  assert.equal(doc.createdBy, author.user.id)
  assert.ok(!doc.author && !doc.publishedAt && !doc.publicationDate)
  await review(path, author.token, "submitted", "", [400])
  await api(path + "/review", { expected: denied })
  await api(path + "/review", { token: other.token, expected: denied })
  assert.match(await preview(articleId, author.token), /Field notes/)
  assert.doesNotMatch(await preview(articleId, null, 404), /Field notes/)
  assert.doesNotMatch(await preview(articleId, other.token, 404), /Field notes/)
  await api(path + "/copy", { method: "POST", token: other.token, expected: denied })
  await api(path + "/archive", { method: "POST", token: author.token, expected: denied })
  await api(path + "/archive", { method: "POST", token: editor.token })
  await api(path + "?draft=true", { token: author.token, expected: denied })
  await api(path + "/restore", { method: "POST", token: editor.token })
  const { doc: assigned } = await api(path + "?draft=true&depth=0", {
    method: "PATCH",
    token: author.token,
    data: { ...data, author: bylineId, _status: "draft" },
  })
  assert.equal(assigned.author, bylineId)
  assert.equal(assigned.subcategory, topic.id)
  const checkSlug = (token, slug, id, expected = [200]) =>
    api("posts/check-slug", { method: "POST", token, data: { slug, id }, expected })
  await checkSlug(null, data.slug, undefined, denied)
  await checkSlug(author.token, "Not a slug", undefined, [400])
  await checkSlug(other.token, data.slug, articleId, denied)
  assert.deepEqual(await checkSlug(author.token, data.slug, articleId), { available: true })
  assert.deepEqual(await checkSlug(editor.token, data.slug, articleId), { available: true })
  assert.deepEqual(await checkSlug(other.token, "fresh-" + randomUUID()), { available: true })
  for (const slug of [data.slug, category.slug, "rolex-daytona-investment-guide"]) {
    assert.deepEqual(await checkSlug(other.token, slug), { available: false })
  }
  await dashboardStatus(editor.token, articleId, "Draft")
  await api(path + "?draft=true", {
    method: "PATCH",
    token: author.token,
    data: { category: unrelated.category, subcategory: topic.id },
    expected: [400],
  })
  for (const status of ["draft", "published"]) {
    const conflict = await api("posts" + (status === "draft" ? "?draft=true" : ""), {
      method: "POST",
      token: status === "draft" ? other.token : editor.token,
      data: { ...data, _status: status },
      expected: [400],
    })
    assert.match(conflict.errors[0].message, /slug is already in use/)
  }
  await api("authors/" + bylineId, { method: "DELETE", token: editor.token, expected: [409] })
  await api("categories/" + category.id, { method: "DELETE", token: editor.token, expected: [409] })
  await api("subcategories/" + topic.id, {
    method: "PATCH",
    token: editor.token,
    data: { category: unrelated.category },
    expected: [409],
  })
  await api("categories", {
    method: "POST",
    token: editor.token,
    data: { name: "Duplicate route", slug: data.slug },
    expected: [400],
  })
  await api(path + "?draft=true", { token: other.token, expected: denied })
  await api(path + "?draft=true", {
    method: "PATCH",
    token: other.token,
    data: { title: "Other" },
    expected: denied,
  })
  await api(path + "?draft=true", {
    method: "PATCH",
    token: author.token,
    data: { title: "Edited draft", _status: "draft" },
  })
  await api(path, {
    method: "PATCH",
    token: author.token,
    data: { _status: "published" },
    expected: denied,
  })
  await api(path, { method: "DELETE", token: author.token, expected: denied })
  const publish = { method: "PATCH", token: editor.token, data: { _status: "published" } }
  await api(path, { ...publish, expected: [409] })
  const old = await api(path + "/review", { token: author.token })
  await api(path + "?draft=true", {
    method: "PATCH",
    token: author.token,
    data: { ...data, author: bylineId, _status: "draft" },
  })
  await review(path, author.token, "submitted", "", [409], old)
  await review(path, author.token, "submitted", "Check the byline")
  await dashboardStatus(editor.token, articleId, "Pending review")
  await dashboardStatus(author.token, articleId, "Pending review")
  const list = async (token, state) => {
    const page = await fetch(base + "/admin/collections/posts?review=" + state, {
      headers: { authorization: "JWT " + token },
    })
    assert.equal(page.status, 200)
    return (await page.text()).split("<tbody>")[1]?.split("</tbody>")[0] || ""
  }
  const row = 'data-id="' + articleId + '"'
  const submitted = await list(editor.token, "submitted")
  assert.ok(submitted.includes(row) && submitted.includes("Pending review"))
  assert.ok(!(await list(other.token, "submitted")).includes(row))
  assert.ok(!(await list(editor.token, "approved")).includes(row))
  const pending = await api(path + "/review", { token: editor.token })
  assert.equal(pending.history[0].note, "Check the byline")
  await review(path, author.token, "approved", "", [403])
  await review(path, editor.token, "rejected", "No", [403])
  await review(path, admin.token, "rejected", " ", [400])
  await review(path, admin.token, "rejected", "x".repeat(2001), [400])
  await review(path, other.token, "approved", "", denied, pending)
  await review(path, editor.token, "changes", "", [400])
  await review(path, author.token, "submitted", "", [403])
  await api(path, { ...publish, expected: [409] })
  const edit = {
    method: "PATCH",
    token: author.token,
    data: { excerpt: "Revised after the first review", _status: "draft" },
  }
  await api(path + "?draft=true", { ...edit, expected: [409] })
  const decisions = await Promise.all(
    [editor, admin].map(({ token }) =>
      review(path, token, "changes", "Update the excerpt", [200, 409], pending)
    )
  )
  assert.equal(decisions.filter((response) => response.state === "changes").length, 1)
  await review(path, admin.token, "approved", "", [409], pending)
  await dashboardStatus(author.token, articleId, "Changes requested")
  await api(path + "?draft=true", edit)
  await review(path, author.token, "submitted")
  await review(path, admin.token, "rejected", "Outside the brief")
  await dashboardStatus(author.token, articleId, "Rejected")
  assert.ok((await list(author.token, "rejected")).includes(row))
  assert.ok(!(await list(editor.token, "submitted")).includes(row))
  const rejected = await api(path + "/review", { token: author.token })
  assert.equal(rejected.history[0].note, "Outside the brief")
  assert.deepEqual(rejected.actions, [])
  await dashboardStatus(editor.token, articleId, "Rejected")
  for (const account of [author, editor, admin])
    await api(path + "/copy", { method: "POST", token: account.token, expected: [409] })
  const revisions = await api("posts/versions?where[parent][equals]=" + articleId, {
    token: editor.token,
  })
  await api("posts/versions/" + revisions.docs[0].id, {
    method: "POST",
    token: editor.token,
    expected: [409],
  })
  await api(path + "?draft=true", { ...edit, expected: [409] })
  await api(path, { ...publish, expected: [409] })
  await review(path, author.token, "submitted", "", [403])
  await review(path, editor.token, "changes", "Again", [403])
  await api(path + "/archive", { method: "POST", token: admin.token })
  await api(path + "/restore", { method: "POST", token: admin.token })
  await api(path, { ...publish, expected: [409] })
  await review(path, admin.token, "changes", "Revise the scope")
  await review(path, author.token, "submitted")
  await review(path, editor.token, "approved")
  await dashboardStatus(editor.token, articleId, "Approved")
  await api(path + "?draft=true", { ...edit, expected: [409] })
  await api(path, { ...publish, data: { ...publish.data, title: "Swapped" }, expected: [409] })
  await review(path, admin.token, "rejected", "Hold for next issue")
  await review(path, admin.token, "changes", "Now in scope")
  await review(path, author.token, "submitted")
  await review(path, admin.token, "approved")
  const { doc: live } = await api(path, {
    method: "PATCH",
    token: editor.token,
    data: { _status: "published", publishedAt: "2001-01-01T00:00:00.000Z" },
  })
  assert.equal(live.excerpt, "Revised after the first review")
  if (process.env.STOREFRONT_READ_TOKEN) {
    const delivery = await fetch(base + "/api/storefront/journal/" + data.slug, {
      headers: { Authorization: "Bearer " + process.env.STOREFRONT_READ_TOKEN },
    })
    assert.equal(delivery.status, 200)
    assert.doesNotMatch(
      await delivery.text(),
      /Outside the brief|Update the excerpt|Hold for next issue|article_reviews/
    )
  }
  await api(path + "/review", { token: author.token, expected: denied })
  assert.equal(live._status, "published")
  await dashboardStatus(editor.token, articleId, "Published")
  assert.ok(live.publishedAt)
  assert.notEqual(live.publishedAt, "2001-01-01T00:00:00.000Z")
  const events = await api(
    "activity?where[resource][equals]=posts&where[record][equals]=" + articleId + "&limit=100",
    { token: admin.token }
  )
  for (const action of ["Pending review", "Changes requested", "Approved", "Rejected"]) {
    assert.ok(events.docs.some((entry) => entry.action === action))
  }
  assert.ok(events.docs.some((entry) =>
    entry.action === "Rejected" && entry.actor === "administrator #" + admin.user.id
  ))
  assert.doesNotMatch(JSON.stringify(events.docs), /Outside the brief|Hold for next issue/)
  assert.ok(
    events.docs.some(
      (entry) => entry.action === "publish" && entry.actor === "editor #" + editor.user.id
    )
  )
  await api("authors/" + bylineId, { method: "DELETE", token: editor.token, expected: [409] })
  await api(path + "?draft=true", {
    method: "PATCH",
    token: author.token,
    data: { title: "Changed" },
    expected: denied,
  })
  const revisionSlug = "revision-" + randomUUID()
  await api(path + "?draft=true", {
    method: "PATCH",
    token: editor.token,
    data: { _status: "draft", title: "Next revision", slug: revisionSlug },
  })
  await dashboardStatus(editor.token, articleId, "Published · unpublished changes")
  assert.equal((await api(path, { token: editor.token })).title, "Field notes")
  assert.equal((await api(path + "?draft=true", { token: editor.token })).title, "Next revision")
  assert.match(await preview(articleId, editor.token), /Next revision/)
  const copy = await api(path + "/copy", { method: "POST", token: editor.token })
  copyId = copy.id
  for (const slug of [data.slug, revisionSlug]) {
    await api("posts/" + copyId + "?draft=true", {
      method: "PATCH",
      token: editor.token,
      data: { slug, _status: "draft" },
      expected: [400],
    })
  }
  const duplicate = await api("posts/" + copyId + "?draft=true&depth=0", { token: editor.token })
  assert.equal(duplicate.title, "Copy of Next revision")
  assert.notEqual(duplicate.slug, data.slug)
  assert.equal(duplicate._status, "draft")
  assert.equal(duplicate.createdBy, editor.user.id)
  assert.ok(!duplicate.publishedAt && !duplicate.archivedAt)
  await api(path + "/archive", { method: "POST", token: editor.token })
  const archived = await api(path, { token: editor.token })
  await dashboardStatus(editor.token, articleId, "Archived")
  assert.ok(archived.archivedAt)
  assert.equal(archived._status, "draft")
  assert.equal(archived.title, "Next revision")
  await api(path, {
    method: "PATCH",
    token: editor.token,
    data: { _status: "published" },
    expected: [409],
  })
  await api(path + "/restore", { method: "POST", token: editor.token })
  const restored = await api(path, { token: editor.token })
  await dashboardStatus(editor.token, articleId, "Draft")
  assert.ok(!restored.archivedAt)
  assert.equal(restored._status, "draft")
  assert.equal(
    (await api(path + "?draft=true&depth=0", { token: editor.token })).publishedAt,
    live.publishedAt
  )
  const versions = await api("posts/versions?where[parent][equals]=" + articleId, {
    token: editor.token,
  })
  assert.ok(versions.totalDocs >= 2)
  await api("posts/versions", { token: author.token, expected: denied })
  await api(path, { method: "PATCH", token: editor.token, data: { _status: "draft" } })
  assert.equal((await api(path, { token: editor.token }))._status, "draft")
})

async function upload(token, bytes, format, { id, expected = [200, 201], alt = "Blue dial" } = {}) {
  const form = new FormData()
  form.append("file", new Blob([bytes], { type: "image/" + format }), "watch." + format)
  form.append("_payload", JSON.stringify({ alt, caption: "Steel case", credit: "Studio" }))
  const res = await fetch(base + "/api/media" + (id ? "/" + id : ""), {
    method: id ? "PATCH" : "POST",
    headers: { authorization: "JWT " + token },
    body: form,
  })
  const body = await res.text()
  assert.ok(
    expected.includes(res.status),
    "Upload returned " + res.status + " " + body.slice(0, 180)
  )
  return res.ok ? JSON.parse(body).doc : null
}

test("Media access, image processing, placement and revision protection", async (t) => {
  const admin = await login(email, password)
  const images = []
  const accounts = []
  let post
  t.after(async () => {
    if (post) await api("posts/" + post, { method: "DELETE", token: admin.token })
    for (const id of images) await api("media/" + id, { method: "DELETE", token: admin.token })
    for (const id of accounts) await api("users/" + id, { method: "DELETE", token: admin.token })
  })
  async function createRole(role) {
    const data = { email: randomUUID() + "@example.test", password: randomUUID(), role }
    const { doc } = await api("users", { method: "POST", token: admin.token, data })
    accounts.push(doc.id)
    return (await login(data.email, data.password)).token
  }
  const editor = await createRole("editor")
  const contributor = await createRole("contributor")
  const sample = (format, width, height) =>
    sharp({ create: { width, height, channels: 3, background: "#123456" } })
      .toFormat(format)
      .toBuffer()
  const jpg = await sample("jpeg", 2000, 1500)
  const png = await sample("png", 480, 320)
  const webp = await sample("webp", 460, 340)
  await api("media", { expected: denied })
  await upload(contributor, png, "png", { expected: denied })
  await upload(editor, Buffer.from("invalid"), "png", { expected: [400] })
  await upload(editor, png, "jpeg", { expected: [400] })
  await upload(editor, await sample("png", 12001, 2), "png", { expected: [400] })
  await upload(editor, await sample("avif", 32, 32), "avif", { expected: [400] })
  await upload(editor, png, "png", { expected: [400], alt: " " })
  await upload(editor, Buffer.alloc(12 * 1024 * 1024 + 1), "png", { expected: [400, 413] })
  async function add(bytes, format) {
    const doc = await upload(editor, bytes, format)
    images.push(doc.id)
    return doc
  }
  const cover = await add(jpg, "jpeg")
  assert.equal(cover.width, 2000)
  assert.equal(cover.credit, "Studio")
  const readFile = async (file, token) =>
    fetch(base + new URL(file.url, base).pathname, {
      headers: token ? { authorization: "JWT " + token } : {},
    })
  assert.ok(denied.includes((await readFile(cover)).status))
  assert.deepEqual(Buffer.from(await (await readFile(cover, contributor)).arrayBuffer()), jpg)
  const dimensions = {
    preview: [320, 240],
    thumbnail: [1200, 900],
    cover: [1600, 1200],
    editorial: [1600, 1067],
    desktopHero: [1920, 1080],
    mobileHero: [1080, 1440],
    inline: [1600, 1200],
  }
  for (const [key, size] of Object.entries(dimensions)) {
    const variant = cover.sizes[key]
    assert.deepEqual([variant.width, variant.height], size, key)
    const response = await readFile(variant, editor)
    assert.equal(response.status, 200)
    assert.equal(
      response.headers.get("content-type")?.split(";")[0],
      key === "inline" ? "image/avif" : "image/webp"
    )
    const info = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
    assert.deepEqual([info.width, info.height], size)
  }
  await api("media/" + cover.id, { method: "DELETE", token: contributor, expected: denied })
  await api("media/" + cover.id, {
    method: "PATCH",
    token: contributor,
    data: { alt: "Edited" },
    expected: denied,
  })
  const focus = await api(
    "media/" + cover.id + "?uploadEdits[focalPoint][x]=30&uploadEdits[focalPoint][y]=55",
    {
      method: "PATCH",
      token: editor,
      data: { caption: "Crown detail" },
    }
  )
  assert.equal(focus.doc.focalX, 30)
  assert.equal(focus.doc.focalY, 55)
  const inline = await add(png, "png")
  const gallery = await add(webp, "webp")
  const crop = await api(
    "media/" +
      gallery.id +
      "?uploadEdits[crop][x]=0&uploadEdits[crop][y]=0&uploadEdits[crop][unit]=%25&uploadEdits[widthInPixels]=230&uploadEdits[heightInPixels]=170",
    {
      method: "PATCH",
      token: editor,
      data: { caption: "Detail" },
    }
  )
  assert.equal(crop.doc.width, 230)
  assert.equal(crop.doc.height, 170)
  const body = structuredClone(content)
  body.root.children.push({
    type: "upload",
    version: 3,
    relationTo: "media",
    value: inline.id,
    fields: {},
    format: "",
  })
  const { doc } = await api("posts?draft=true&depth=0", {
    method: "POST",
    token: contributor,
    data: {
      title: "Photo study",
      slug: "photo-" + randomUUID(),
      _status: "draft",
      coverImage: cover.id,
      gallery: [gallery.id, cover.id],
      content: body,
    },
  })
  post = doc.id
  assert.deepEqual(doc.gallery, [gallery.id, cover.id])
  assert.equal(doc.coverImage, cover.id)
  assert.equal(doc.content.root.children[1].value, inline.id)
  const page = await preview(post, contributor)
  assert.match(page, /Journal test paragraph/)
  for (const photo of [cover, inline, gallery]) assert.ok(page.includes(photo.filename))
  const locked = async () => {
    for (const id of images)
      await api("media/" + id, { method: "DELETE", token: editor, expected: [409] })
  }
  await locked()
  const replacement = await upload(editor, png, "png", { id: inline.id })
  assert.equal(replacement.id, inline.id)
  assert.notEqual(replacement.url, inline.url)
  assert.equal((await readFile(replacement, contributor)).status, 200)
  await api("posts/" + post + "?draft=true", {
    method: "PATCH",
    token: contributor,
    data: {
      coverImage: null,
      gallery: [],
      content,
      _status: "draft",
      imageReferences: [],
    },
  })
  await locked()
  const lookup = async (collection, slug) =>
    (await api(collection + "?where[slug][equals]=" + slug, { token: editor })).docs[0].id
  await api("posts/" + post + "?draft=true&depth=0", {
    method: "PATCH",
    token: editor,
    data: {
      _status: "draft",
      excerpt: "Photo essay from the workshop",
      author: await lookup("authors", "ademato-editorial"),
      category: await lookup("categories", "the-market"),
      subcategory: await lookup("subcategories", "market-updates"),
      content: body,
      coverImage: cover.id,
      gallery: [gallery.id],
    },
  })
  await review("posts/" + post, contributor, "submitted")
  await review("posts/" + post, editor, "approved")
  const { doc: live } = await api("posts/" + post + "?depth=0", {
    method: "PATCH",
    token: editor,
    data: { _status: "published" },
  })
  assert.equal(live._status, "published")
  await locked()
})

test("Website placements preserve published crops and protect versioned images", async (t) => {
  const admin = await login(email, password)
  const { docs } = await api("placements?depth=1&limit=100", { token: admin.token })
  if (!docs.length) return t.skip("Run import:placements on the test instance first")
  assert.equal(docs.length, 24)
  const hero = docs.find((p) => p.slot === "home-hero")
  const second = docs.find((p) => p.slot === "home-standard")
  const menu = docs.find((p) => p.slot === "editorial-menu")
  const path = "placements/" + hero.id
  const accounts = []
  const original = { image: hero.image.id, mobileImage: hero.mobileImage?.id || null }
  let changed = false
  t.after(async () => {
    if (changed) {
      await api(path, {
        method: "PATCH",
        token: admin.token,
        data: { ...original, _status: "published" },
      })
    }
    for (const id of accounts) await api("users/" + id, { method: "DELETE", token: admin.token })
  })
  const staff = async (role) => {
    const data = { email: randomUUID() + "@example.test", password: randomUUID(), role }
    const { doc } = await api("users", { method: "POST", token: admin.token, data })
    accounts.push(doc.id)
    return (await login(data.email, data.password)).token
  }
  const contributor = await staff("contributor")
  const token = await staff("editor")
  for (const route of ["placements", path + "?draft=true", "placements/versions"]) {
    await api(route, { token: contributor, expected: denied })
  }
  await api(path, { method: "PATCH", token: contributor, data: original, expected: denied })
  await api("placements", { method: "POST", token: admin.token, data: original, expected: denied })
  await api(path, { method: "DELETE", token: admin.token, expected: denied })
  await api(path + "?draft=true", {
    method: "PATCH",
    token,
    data: { image: null },
    expected: [400],
  })
  await api("placements/" + menu.id, {
    method: "PATCH",
    token,
    data: { mobileImage: original.image },
    expected: [400],
  })
  const file = await sharp({
    create: { width: 150, height: 150, channels: 3, background: "#124433" },
  })
    .png()
    .toBuffer()
  await upload(token, file, "png", { id: original.image, expected: [409] })
  await api(
    "media/" + original.image + "?uploadEdits[widthInPixels]=300&uploadEdits[heightInPixels]=200",
    {
      method: "PATCH",
      token,
      data: {},
      expected: [409],
    }
  )
  async function deliveredHero() {
    const res = await fetch(base + "/api/storefront/placements", {
      headers: { authorization: "Bearer " + process.env.STOREFRONT_READ_TOKEN },
    })
    assert.equal(res.status, 200)
    const items = (await res.json()).items
    assert.equal(items.length, 24)
    return items.find((item) => item.slot === "home-hero")
  }
  const viewer = process.env.STOREFRONT_TEST_ORIGIN
  async function checkHome(placement) {
    if (!viewer || !placement) return
    const response = await fetch(viewer + "/")
    assert.equal(response.status, 200)
    const html = await response.text()
    const picture = html.match(
      /<picture[^>]*>(?:<source[^>]*>)*<img[^>]*data-placement="home-hero"[^>]*>/
    )?.[0]
    assert.ok(picture?.includes('src="' + placement.image.src + '"'))
    if (placement.mobileImage) assert.ok(picture.includes(placement.mobileImage.src))
    else assert.ok(!picture.includes("<source"))
  }
  const publishedHero = process.env.STOREFRONT_READ_TOKEN ? await deliveredHero() : null
  const replacement = { image: second.image.id, mobileImage: menu.image.id }
  await api(path + "?draft=true", {
    method: "PATCH",
    token,
    data: { ...replacement, slot: "other", name: "Other", _status: "draft" },
  })
  changed = true
  const draft = await api(path + "?depth=0&draft=true", { token })
  assert.equal(draft.slot, hero.slot)
  assert.equal(draft.name, hero.name)
  assert.equal(draft.image, replacement.image)
  assert.equal(draft.mobileImage, replacement.mobileImage)
  assert.equal((await api(path + "?depth=0", { token })).image, original.image)
  if (publishedHero) assert.deepEqual(await deliveredHero(), publishedHero)
  await checkHome(publishedHero)
  await api(path, { method: "PATCH", token, data: { ...replacement, _status: "published" } })
  const live = await api(path + "?depth=1", { token })
  assert.equal(live.image.id, replacement.image)
  assert.equal(live.mobileImage.id, replacement.mobileImage)
  assert.notEqual(live.image.url, hero.image.url)
  if (publishedHero) {
    const result = await deliveredHero()
    assert.notEqual(result.image.src, publishedHero.image.src)
    assert.equal(result.image.original, false)
    await checkHome(result)
    assert.equal(result.mobileImage.alt, menu.image.alt)
    const withdrawn = await fetch(
      base + publishedHero.image.src.replace("/editorial-media/", "/api/storefront/"),
      {
        headers: { authorization: "Bearer " + process.env.STOREFRONT_READ_TOKEN },
      }
    )
    assert.equal(withdrawn.status, 404)
  }
  // The original is now referenced only by retained revisions.
  await api("media/" + original.image, { method: "DELETE", token, expected: [409] })
  await api("media/" + replacement.mobileImage, { method: "DELETE", token, expected: [409] })
  await api(path, { method: "PATCH", token, data: { ...original, _status: "published" } })
  changed = false
  await checkHome(publishedHero)
})
