import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"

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
const login = (email, password) => api("users/login", { method: "POST", data: { email, password } })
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

test("Private routes reject anonymous readers", async () => {
  for (const path of ["authors", "categories", "subcategories"]) {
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

test("Editorial roles, draft ownership and published revisions", async (t) => {
  const admin = await login(email, password)
  const ids = []
  let articleId
  let bylineId
  t.after(async () => {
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
    excerpt: "Journal excerpt",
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
    data: { title: data.title, _status: "draft", createdBy: other.user.id },
  })
  articleId = doc.id
  const path = "posts/" + articleId
  assert.equal(doc._status, "draft")
  assert.equal(doc.createdBy, author.user.id)
  assert.ok(!doc.author && !doc.publishedAt)
  const { doc: assigned } = await api(path + "?draft=true&depth=0", {
    method: "PATCH",
    token: author.token,
    data: { ...data, author: bylineId, _status: "draft" },
  })
  assert.equal(assigned.author, bylineId)
  assert.equal(assigned.subcategory, topic.id)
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
  const { doc: live } = await api(path, {
    method: "PATCH",
    token: editor.token,
    data: { ...data, _status: "published" },
  })
  assert.equal(live._status, "published")
  assert.ok(live.publishedAt)
  await api("authors/" + bylineId, { method: "DELETE", token: editor.token, expected: [409] })
  await api(path + "?draft=true", {
    method: "PATCH",
    token: author.token,
    data: { title: "Changed" },
    expected: denied,
  })
  await api(path + "?draft=true", {
    method: "PATCH",
    token: editor.token,
    data: { _status: "draft", title: "Next revision" },
  })
  assert.equal((await api(path, { token: editor.token })).title, "Field notes")
  assert.equal((await api(path + "?draft=true", { token: editor.token })).title, "Next revision")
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
