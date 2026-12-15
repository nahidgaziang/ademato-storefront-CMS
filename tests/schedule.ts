import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { setTimeout as wait } from "node:timers/promises"
import { getPayload } from "payload"
import config from "../src/payload.config"

const database = new URL(process.env.DATABASE_URL || "")
const origin = process.env.CMS_TEST_ORIGIN
assert(
  ["localhost", "127.0.0.1"].includes(database.hostname) && database.pathname.endsWith("_test")
)
assert(origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
assert(process.env.CMS_ORIGIN === origin && process.env.STOREFRONT_READ_TOKEN)
const payload = await getPayload({ config, cron: false })
try {
  const [user] = (
    await payload.find({
      collection: "users",
      depth: 0,
      where: { role: { equals: "administrator" } },
      limit: 1,
    })
  ).docs
  const [source] = (
    await payload.find({
      collection: "posts",
      depth: 0,
      where: { sourcePath: { exists: true } },
      limit: 1,
    })
  ).docs
  assert(user && source)
  const { category, subcategory, author, content, excerpt } = source
  const slug = "scheduled-" + randomUUID()
  const doc = await payload.create({
    collection: "posts",
    user,
    overrideAccess: false,
    draft: true,
    depth: 0,
    data: {
      slug,
      title: "Scheduled publishing check",
      category,
      subcategory,
      author,
      content,
      excerpt,
      _status: "draft",
    },
  })
  try {
    const status = async () =>
      (
        await fetch(origin + "/api/storefront/journal/" + slug, {
          headers: { Authorization: "Bearer " + process.env.STOREFRONT_READ_TOKEN },
          redirect: "manual",
        })
      ).status
    assert.equal(await status(), 404)
    for (const type of ["publish", "unpublish"] as const) {
      const expected = type === "publish" ? 200 : 404
      await payload.jobs.queue({
        task: "schedulePublish",
        waitUntil: new Date(Date.now() + 3000),
        input: {
          type,
          doc: { relationTo: "posts", value: doc.id },
          user: { relationTo: "users", value: user.id },
        },
      })
      assert.notEqual(await status(), expected)
      const until = Date.now() + 45000
      while (Date.now() < until && (await status()) !== expected) await wait(1000)
      assert.equal(await status(), expected, "The running CMS must execute scheduled " + type)
      const viewer = process.env.STOREFRONT_TEST_ORIGIN
      if (viewer) {
        assert.match(viewer, /^http:\/\/127\.0\.0\.1:\d+$/)
        const page = await fetch(viewer + "/journal/" + slug)
        assert.equal(page.status, expected, "Scheduled " + type + " must reach the storefront")
      }
      const events = await payload.count({
        collection: "activity",
        where: {
          resource: { equals: "posts" },
          record: { equals: String(doc.id) },
          actor: { equals: "administrator #" + user.id },
          action: { equals: type },
        },
      })
      assert.equal(events.totalDocs, 1)
      console.log("Verified scheduled", type, "and actor history")
    }
  } finally {
    await payload.delete({ collection: "posts", id: doc.id, user, overrideAccess: false })
  }
} finally {
  await payload.destroy()
}
