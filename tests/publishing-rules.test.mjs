import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"
import sharp from "sharp"

const base = process.env.CMS_TEST_ORIGIN
const email = process.env.CMS_TEST_ADMIN_EMAIL
const password = process.env.CMS_TEST_ADMIN_PASSWORD
const key = process.env.STOREFRONT_READ_TOKEN
if (!base || !email || !password || !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
  throw new Error("Set CMS_TEST_ORIGIN to a loopback test server and provide test credentials.")

async function call(path, { token, method = "GET", data, form } = {}) {
  const response = await fetch(base + "/api/" + path, {
    method,
    headers: {
      ...(form ? {} : { "content-type": "application/json" }),
      ...(token ? { authorization: "JWT " + token } : {}),
    },
    body: form ?? (data && JSON.stringify(data)),
  })
  const json = await response.json()
  return { status: response.status, json, doc: json.doc, message: json.errors?.[0]?.message ?? "" }
}
async function ok(path, options) {
  const result = await call(path, options)
  assert.ok(result.status < 300, path + " returned " + result.status + " " + result.message)
  return result
}
async function refused(pattern, path, options) {
  const result = await call(path, options)
  assert.equal(result.status, 400, path + " returned " + result.status)
  assert.match(result.message, pattern)
}
const signIn = async (address, secret) =>
  (await ok("users/login", { method: "POST", data: { email: address, password: secret } })).json.token
const delivery = (path) =>
  fetch(base + "/api/storefront/" + path, {
    headers: { authorization: "Bearer " + key },
    redirect: "manual",
  })
const text = (value) => ({
  type: "text",
  version: 1,
  text: value,
  detail: 0,
  format: 0,
  mode: "normal",
  style: "",
})
const element = (type, children, extra) => ({
  type,
  version: 3,
  indent: 0,
  direction: "ltr",
  format: "",
  children,
  ...extra,
})
const body = (...children) => ({ root: element("root", children) })
const linkTo = (relationTo, value, extra) =>
  element("link", [text("dial guide")], {
    fields: { linkType: "internal", doc: { relationTo, value }, ...extra },
  })

// Remove records in reverse order, because articles must go before their images and author.
function cleaner(t) {
  const steps = []
  t.after(async () => {
    for (const step of steps.reverse()) {
      const { status, message } = await step()
      assert.ok(status < 300, "Cleanup returned " + status + " " + message)
    }
  })
  return (path, token) => steps.push(() => call(path, { token, method: "DELETE" }))
}

async function articles(token, clean) {
  const find = async (name, slug) =>
    (await ok(name + "?where[slug][equals]=" + slug, { token })).json.docs[0].id
  const template = {
    title: "Reference guide",
    excerpt: "Collectors’ notes on blue dials",
    content: body(element("paragraph", [text("Guide text")])),
    author: await find("authors", "ademato-editorial"),
    category: await find("categories", "the-market"),
    subcategory: await find("subcategories", "market-updates"),
  }
  const data = (extra) => ({ ...template, slug: "rules-" + randomUUID(), ...extra })
  async function create(status, extra) {
    const { doc } = await ok("posts" + (status === "draft" ? "?draft=true" : ""), {
      token,
      method: "POST",
      data: data({ _status: status, ...extra }),
    })
    clean("posts/" + doc.id, token)
    return doc
  }
  return { create, data }
}

test("Article links reach readers and cannot point to private records", async (t) => {
  if (!key) return t.skip("Set the test read token.")
  const token = await signIn(email, password)
  const { create, data } = await articles(token, cleaner(t))
  const target = await create("published")
  const draft = await create("draft")
  const paragraph = (node) => body(element("paragraph", [text("See the "), node]))
  const post = (node) => ({
    token,
    method: "POST",
    data: data({ _status: "published", content: paragraph(node) }),
  })
  await refused(/not published/, "posts", post(linkTo("posts", draft.id)))
  const { json } = await ok("users/me", { token })
  await refused(/must point to a Journal article/, "posts", post(linkTo("users", json.user.id)))

  const source = await create("published", {
    content: paragraph(linkTo("posts", target.id, { newTab: true })),
  })
  const link = async () => {
    const story = await (await delivery("journal/" + source.slug)).json()
    return story.content[0].children
  }
  assert.deepEqual((await link())[1], {
    type: "link",
    href: "/journal/" + target.slug,
    newTab: true,
    children: [{ type: "text", text: "dial guide", format: 0 }],
  })
  const revision = async () => (await (await delivery("revisions")).json())["cms-post-" + source.slug]
  const before = await revision()
  assert.ok(before)
  const preview = await fetch(base + "/preview/" + source.id, {
    headers: { authorization: "JWT " + token },
  })
  assert.ok((await preview.text()).includes("/journal/" + target.slug))

  // Withdrawing the target leaves plain text and refreshes the page that linked to it.
  await ok("posts/" + target.id, { token, method: "PATCH", data: { _status: "draft" } })
  assert.equal((await link()).some((node) => node.type === "link"), false)
  assert.notEqual(await revision(), before)
})

test("Web links are kept as written or refused with a reason", async (t) => {
  if (!key) return t.skip("Set the test read token.")
  const token = await signIn(email, password)
  const { create, data } = await articles(token, cleaner(t))
  const web = (url) =>
    body(
      element("paragraph", [
        element("link", [text("Rolex: visit")], { fields: { linkType: "custom", newTab: false, url } }),
      ])
    )
  for (const url of ["www.example.org", "https://", "javascript:alert(1)", "tel:+1 202 555", "//example.org"])
    await refused(/^The link “Rolex visit” has an address/, "posts", {
      token,
      method: "POST",
      data: data({ _status: "published", content: web(url) }),
    })
  for (const url of ["/shop?q=a+b", "/shop?q=a.b", "mailto:sales@example.org", "https://example.org/a_(b)"]) {
    const { slug } = await create("published", { content: web(url) })
    const story = await (await delivery("journal/" + slug)).json()
    assert.equal(story.content[0].children[0].href, url)
  }
})

test("An article can always be withdrawn, edited and restored after its links go", async (t) => {
  const token = await signIn(email, password)
  const { create } = await articles(token, cleaner(t))
  const target = await create("published")
  const content = body(element("paragraph", [linkTo("posts", target.id)]))
  const stories = [
    [await create("published", { content }), /not published/],
    [await create("published", { related: [target.id] }), /published articles only/],
  ]
  const withdraw = (id) => ok("posts/" + id, { token, method: "PATCH", data: { _status: "draft" } })
  await withdraw(target.id)
  for (const [{ id }, reason] of stories) {
    const { docs } = (await ok("posts/versions?limit=1&where[parent][equals]=" + id, { token })).json
    await ok(`posts/${id}?draft=true`, {
      token,
      method: "PATCH",
      data: { title: "Edited guide", _status: "draft" },
    })
    await withdraw(id)
    await ok(`posts/versions/${docs[0].id}?draft=true`, { token, method: "POST", data: {} })
    await ok(`posts/${id}/archive`, { token, method: "POST", data: {} })
    await ok(`posts/${id}/restore`, { token, method: "POST", data: {} })
    await refused(reason, "posts/" + id, { token, method: "PATCH", data: { _status: "published" } })
  }
})

test("A page opened before newer work cannot replace it", async (t) => {
  const token = await signIn(email, password)
  const clean = cleaner(t)
  const { create } = await articles(token, clean)
  // The staff pages send a form. Other clients send JSON.
  const save = (path, data, method = "PATCH") => {
    const form = new FormData()
    form.set("_payload", JSON.stringify(data))
    return call(path, { token, method, form })
  }
  const { id } = await create("published")
  const author = await ok("authors", {
    token,
    method: "POST",
    data: { name: "Review desk", slug: "desk-" + randomUUID() },
  })
  clean("authors/" + author.doc.id, token)
  const pages = [
    ["posts/" + id + "?draft=true", "title"],
    ["authors/" + author.doc.id, "name"],
  ]
  for (const [path, field] of pages) {
    const opened = (await ok(path, { token })).json
    const saved = await save(path, { [field]: "Newer work", updatedAt: opened.updatedAt })
    assert.equal(saved.status, 200)
    const outdated = await save(path, { [field]: "Older page", updatedAt: opened.updatedAt })
    assert.equal(outdated.status, 409)
    assert.match(outdated.message, /out of date/)
    const current = (await ok(path, { token })).json
    assert.equal(current[field], "Newer work")
    assert.equal((await save(path, { [field]: "Next", updatedAt: current.updatedAt })).status, 200)
  }
  // Reverting sends the published copy back, although the draft is newer.
  const published = (await ok(`posts/${id}?depth=0`, { token })).json
  await ok("posts/" + id, { token, method: "PATCH", data: published })
  const { docs } = (await ok("posts/versions?sort=createdAt&where[parent][equals]=" + id, { token }))
    .json
  await ok("posts/versions/" + docs[0].id, { token, method: "POST", data: {} })
  const settings = (await ok("globals/featured?depth=0", { token })).json
  if (settings.updatedAt) {
    const older = new Date(Date.parse(settings.updatedAt) - 1000).toISOString()
    assert.equal((await save("globals/featured", { updatedAt: older }, "POST")).status, 409)
  }
})

test("Drafts and publication reject impossible article details", async (t) => {
  const token = await signIn(email, password)
  const { create, data } = await articles(token, cleaner(t))
  const draft = await create("draft", { readingMinutes: 6 })
  for (const readingMinutes of [-5, 0, 2.5, 999])
    await refused(/whole minutes/, "posts/" + draft.id + "?draft=true", {
      token,
      method: "PATCH",
      data: { readingMinutes, _status: "draft" },
    })
  await refused(/Excerpt/, "posts", {
    token,
    method: "POST",
    data: data({ _status: "published", excerpt: "x" }),
  })
  // Choosing today stores midday UTC, which can still be ahead.
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
  const publicationDate = day(0) + "T23:59:59.000Z"
  const today = await create("published", { publicationDate })
  assert.ok(Date.parse(today.publishedAt) <= Date.now() && today.publishedAt.startsWith(day(0)))
  await refused(/past publication date/, "posts", {
    token,
    method: "POST",
    data: data({ _status: "published", publicationDate: day(2) + "T12:00:00.000Z" }),
  })
  // The form shows each message beside its own field.
  const { json } = await call("posts", {
    token,
    method: "POST",
    data: data({ _status: "published", excerpt: "x", author: null }),
  })
  assert.deepEqual(
    json.errors[0].data.errors.map(({ path }) => path),
    ["excerpt", "author"]
  )
})

test("Lists keep their starting number in delivery", async (t) => {
  if (!key) return t.skip("Set the test read token.")
  const { create } = await articles(await signIn(email, password), cleaner(t))
  const list = element("list", [element("listitem", [text("Third")], { value: 3 })], {
    listType: "number",
    start: 3,
    tag: "ol",
  })
  const doc = await create("published", { content: body(list) })
  const story = await (await delivery("journal/" + doc.slug)).json()
  assert.equal(story.content[0].start, 3)
})

test("Passwords need eight characters and staff names appear in the history", async (t) => {
  const token = await signIn(email, password)
  const account = { email: randomUUID() + "@example.test", role: "editor", name: "Test Editor" }
  for (const weak of ["abc", "7-chars"])
    await refused(/at least 8 characters/, "users", {
      token,
      method: "POST",
      data: { ...account, password: weak },
    })
  const secret = randomUUID().slice(0, 8)
  const { doc } = await ok("users", { token, method: "POST", data: { ...account, password: secret } })
  const clean = cleaner(t)
  clean("users/" + doc.id, token)
  await refused(/at least 8 characters/, "users/" + doc.id, {
    token,
    method: "PATCH",
    data: { password: "short" },
  })
  const editor = await signIn(account.email, secret)
  const { create } = await articles(editor, clean)
  await create("draft")
  const { json } = await ok("activity?limit=5&where[actor][contains]=" + doc.id, { token })
  assert.ok(json.docs.some((entry) => entry.actor === "Test Editor (editor #" + doc.id + ")"))
})

test("Uploads keep the original file, explain refusals and share a 1200 by 630 image", async (t) => {
  if (!key) return t.skip("Set the test read token.")
  const token = await signIn(email, password)
  const clean = cleaner(t)
  const { create } = await articles(token, clean)
  function upload(bytes, name, type) {
    const form = new FormData()
    form.append("file", new Blob([bytes], { type }), name)
    form.append("_payload", JSON.stringify({ alt: "Blue dial" }))
    return { token, method: "POST", form }
  }
  const picture = (width, height) =>
    sharp({ create: { width, height, channels: 3, background: "#254" } })
  const jpeg = await picture(1600, 1200)
    .withIccProfile("p3")
    .jpeg({ quality: 97, chromaSubsampling: "4:4:4" })
    .toBuffer()
  await refused(/is a JPEG.*\.jpg/, "media", upload(jpeg, "dial.png", "image/png"))
  await refused(/damaged/, "media", upload(Buffer.from("no image"), "dial.png", "image/png"))
  await refused(/JPEG, PNG or WebP/, "media", upload(Buffer.from("<svg/>"), "a.svg", "image/svg+xml"))
  await refused(/12001 × 2/, "media", upload(await picture(12001, 2).png().toBuffer(), "a.png", "image/png"))

  const { doc } = await ok("media", upload(jpeg, "dial.jpg", "image/jpeg"))
  clean("media/" + doc.id, token)
  const stored = async ({ id }) => {
    const { json } = await ok("media/" + id, { token })
    const file = await fetch(new URL(json.url, base), { headers: { authorization: "JWT " + token } })
    const bytes = Buffer.from(await file.arrayBuffer())
    assert.equal(json.filesize, bytes.length)
    return bytes
  }
  assert.deepEqual(await stored(doc), jpeg)

  // Payload saves a WebP again on upload, on a copy and when its focal point moves.
  const webp = await sharp(jpeg).webp({ lossless: true }).toBuffer()
  const second = (await ok("media", upload(webp, "dial.webp", "image/webp"))).doc
  clean("media/" + second.id, token)
  assert.deepEqual(await stored(second), webp)
  const focal = "?uploadEdits[focalPoint][x]=20&uploadEdits[focalPoint][y]=40"
  const change = { token, method: "PATCH", data: {} }
  assert.equal((await ok("media/" + second.id + focal, change)).doc.focalX, 20)
  assert.deepEqual(await stored(second), webp)
  await refused(/one image at a time/, "media" + focal + "&where[id][equals]=" + second.id, change)
  const copy = (await ok("media/" + second.id + "/duplicate", { token, method: "POST", data: {} })).doc
  clean("media/" + copy.id, token)
  assert.deepEqual(await stored(copy), webp)

  // Cameras can store a portrait photograph sideways with an orientation flag.
  const sideways = await picture(800, 500).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const turned = (await ok("media", upload(sideways, "portrait.jpg", "image/jpeg"))).doc
  clean("media/" + turned.id, token)
  assert.deepEqual([turned.width, turned.height], [500, 800])

  const article = await create("published", { coverImage: doc.id })
  const { seo } = await (await delivery("journal/" + article.slug)).json()
  assert.deepEqual([seo.socialImage.width, seo.socialImage.height], [1200, 630])
  const shared = await delivery(seo.socialImage.src.replace("/editorial-media/", ""))
  assert.equal(shared.headers.get("content-type"), "image/jpeg")
  const info = await sharp(Buffer.from(await shared.arrayBuffer())).metadata()
  assert.deepEqual([info.format, info.width, info.height], ["jpeg", 1200, 630])
})

test("A photograph's page names the articles that use it to staff who may read them", async (t) => {
  const token = await signIn(email, password)
  const clean = cleaner(t)
  const { create } = await articles(token, clean)
  const form = new FormData()
  const bytes = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#254" } })
    .png()
    .toBuffer()
  form.append("file", new Blob([bytes], { type: "image/png" }), "used.png")
  form.append("_payload", JSON.stringify({ alt: "Blue dial" }))
  const { doc: photo } = await ok("media", { token, method: "POST", form })
  clean("media/" + photo.id, token)
  const title = "Private " + randomUUID()
  const article = await create("draft", { title, coverImage: photo.id })
  const account = { email: randomUUID() + "@example.test", password: "Long-test-password-1" }
  const { doc: contributor } = await ok("users", {
    token,
    method: "POST",
    data: { ...account, name: "Test contributor", role: "contributor" },
  })
  clean("users/" + contributor.id, token)
  const page = async (staff) => {
    const headers = { authorization: "JWT " + staff }
    const response = await fetch(base + "/admin/collections/media/" + photo.id, { headers })
    assert.equal(response.status, 200)
    return response.text()
  }
  const link = "/admin/collections/posts/" + article.id
  const shown = await page(token)
  assert.ok(shown.includes(title) && shown.includes(link))
  const hidden = await page(await signIn(account.email, account.password))
  assert.ok(hidden.includes("Image usage"))
  assert.ok(!hidden.includes(title) && !hidden.includes(link))
})

test("Topics deliver their own search copy", async (t) => {
  if (!key) return t.skip("Set the test read token.")
  const token = await signIn(email, password)
  const { docs } = (await ok("categories?where[slug][equals]=the-market", { token })).json
  const { id, seoTitle, metaDescription } = docs[0]
  const path = "categories/" + id
  t.after(() => call(path, { token, method: "PATCH", data: { seoTitle, metaDescription } }))
  const copy = { seoTitle: "Rolex market reports", metaDescription: "Quarterly notes on prices." }
  await ok(path, { token, method: "PATCH", data: copy })
  const { items } = await (await delivery("categories")).json()
  const topic = items.find((item) => item.slug === "the-market")
  assert.deepEqual([topic.seoTitle, topic.metaDescription], Object.values(copy))
})

test("Failed sign-ins look the same whether or not the account exists", async (t) => {
  const token = await signIn(email, password)
  const known = randomUUID() + "@example.test"
  const secret = randomUUID()
  const account = { email: known, password: secret, role: "editor" }
  const { doc } = await ok("users", { token, method: "POST", data: account })
  cleaner(t)("users/" + doc.id, token)
  const attempt = async (address, value) => {
    const started = Date.now()
    const data = { email: address, password: value }
    const { status, message } = await call("users/login", { method: "POST", data })
    assert.ok(Date.now() - started >= 950)
    return { status, message }
  }
  const unknown = await attempt(randomUUID() + "@example.test", secret)
  assert.equal(unknown.status, 401)
  for (let count = 0; count < 6; count++) assert.deepEqual(await attempt(known, "wrong"), unknown)
  // The account is locked by now, so the right password gets the same answer.
  assert.deepEqual(await attempt(known, secret), unknown)
})

test("Staff details, editing locks and photo measurements stay protected", async (t) => {
  const token = await signIn(email, password)
  const clean = cleaner(t)
  async function staff(role) {
    const data = { email: randomUUID() + "@example.test", password: randomUUID(), role }
    const { doc } = await ok("users", { token, method: "POST", data })
    clean("users/" + doc.id, token)
    return { id: doc.id, email: data.email, token: await signIn(data.email, data.password) }
  }
  const editor = await staff("editor")
  const writer = await staff("contributor")
  for (const field of ["email", "role"]) {
    const queries = [
      "posts?limit=1&sort=createdBy." + field,
      "posts?limit=1&where[createdBy." + field + "][exists]=true",
      "posts/versions?limit=1&sort=version.createdBy." + field,
    ]
    for (const query of queries) {
      await refused(/cannot be queried/, query, { token: editor.token })
      await ok(query, { token })
    }
  }
  const { user } = (await ok("users/me", { token: writer.token })).json
  assert.deepEqual([user.email, user.role], [writer.email, "contributor"])

  const { create } = await articles(token, clean)
  const article = await create("published")
  const holder = (value) => ({ user: { relationTo: "users", value } })
  const lock = { document: { relationTo: "posts", value: article.id }, ...holder(editor.id) }
  for (const account of [writer, editor]) {
    const options = { token: account.token, method: "POST", data: lock }
    assert.equal((await call("payload-locked-documents", options)).status, 403)
  }

  const bytes = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#254" } })
    .jpeg()
    .toBuffer()
  const form = new FormData()
  form.append("file", new Blob([bytes], { type: "image/jpeg" }), "dial.jpg")
  form.append("_payload", JSON.stringify({ alt: "Blue dial" }))
  const photo = (await ok("media", { token: editor.token, method: "POST", form })).doc
  clean("media/" + photo.id, token)
  const data = { caption: "Dial", width: 9, height: 9, filesize: 9, mimeType: "image/png" }
  const saved = (await ok("media/" + photo.id, { token: editor.token, method: "PATCH", data })).doc
  assert.deepEqual(
    [saved.caption, saved.width, saved.height, saved.filesize, saved.mimeType],
    ["Dial", 640, 480, photo.filesize, "image/jpeg"]
  )
  for (const [query, data] of [["", { focalX: "left" }], ["?uploadEdits[focalPoint][x]=left", {}]])
    await refused(/focal point/, "media/" + photo.id + query, {
      token: editor.token,
      method: "PATCH",
      data,
    })
})
