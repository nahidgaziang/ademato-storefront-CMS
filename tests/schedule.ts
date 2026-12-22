import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { setTimeout as wait } from "node:timers/promises"
import { createLocalReq, getAccessResults, getPayload } from "payload"
import { scheduleArticle } from "../src/admin/schedule"
import { reviews } from "../src/collections/reviews"
import { pendingJobs } from "../src/collections/workflow"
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
  const writer = await payload.create({
    collection: "users",
    user,
    overrideAccess: false,
    data: { email: randomUUID() + "@example.invalid", password: randomUUID(), role: "contributor" },
  })
  try {
    const doc = await payload.create({
      collection: "posts",
      user: writer,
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
      const decide = async (action: string) => {
        const req = await createLocalReq({ user: action === "submitted" ? writer : user }, payload)
        req.routeParams = { id: doc.id }
        const current = await (await reviews[0].handler(req)).json()
        req.json = async () => ({
          action,
          note: "Schedule check",
          event: current.history[0].id,
          updatedAt: current.updatedAt,
        })
        const response = await reviews[1].handler(req)
        assert.equal(response.status, 200)
      }
      const schedule = async (type: "publish" | "unpublish", delay: number, id = doc.id) => {
        const req = await createLocalReq({ user }, payload)
        return scheduleArticle({
          type,
          date: new Date(Date.now() + delay),
          doc: { relationTo: "posts", value: String(id) },
          req,
          permissions: await getAccessResults({ req }),
          cookies: new Map(),
          importMap: {},
        })
      }
      const countJobs = async (id = doc.id) =>
        (
          await payload.count({
            collection: "payload-jobs",
            where: pendingJobs(id),
          })
        ).totalDocs
      // A release must not fail later, when nobody is watching.
      const linked = await payload.create({
        collection: "posts",
        user,
        overrideAccess: false,
        draft: true,
        depth: 0,
        data: {
          slug: slug + "-linked",
          title: "Scheduled link check",
          category,
          subcategory,
          author,
          excerpt,
          content: {
            root: {
              type: "root",
              version: 1,
              indent: 0,
              direction: "ltr",
              format: "",
              children: [
                {
                  type: "link",
                  version: 3,
                  fields: { linkType: "internal", doc: { relationTo: "posts", value: doc.id } },
                  children: [{ type: "text", version: 1, text: "coming soon" }],
                },
              ],
            },
          },
          _status: "draft",
        },
      })
      try {
        const refusal = await schedule("publish", 60000, linked.id)
        assert.match(JSON.stringify(refusal), /“coming soon” points to an article that is not published/)
        assert.equal(await countJobs(linked.id), 0)
      } finally {
        await payload.delete({ collection: "posts", id: linked.id, user, overrideAccess: false })
      }
      await decide("submitted")
      assert.match(JSON.stringify(await schedule("publish", 60000)), /Approve this contribution/)
      assert.equal(await countJobs(), 0)
      await decide("approved")
      const scheduled = await schedule("publish", 60000)
      assert.equal("error" in Object(scheduled), false, JSON.stringify(scheduled))
      assert.equal(await countJobs(), 1)
      await payload.jobs.queue({
        task: "schedulePublish",
        waitUntil: new Date(Date.now() + 90000),
        input: {
          type: "publish",
          doc: { relationTo: "posts", value: doc.id },
          user: { relationTo: "users", value: user.id },
        },
      })
      assert.equal(await countJobs(), 2)
      await decide("rejected")
      assert.equal(await countJobs(), 0)
      assert.equal(await status(), 404)
      console.log("Verified review gate and cancellation on rejection")
      await decide("changes")
      await decide("submitted")
      await decide("approved")
      for (const type of ["publish", "unpublish"] as const) {
        const expected = type === "publish" ? 200 : 404
        await schedule(type, 3000)
        assert.equal(await countJobs(), 1)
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
    await payload.delete({ collection: "users", id: writer.id, user, overrideAccess: false })
  }
} finally {
  await payload.destroy()
}
