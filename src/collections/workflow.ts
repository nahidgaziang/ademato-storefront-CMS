import { randomUUID } from "node:crypto"
import { APIError, type Endpoint, type PayloadRequest, type Where } from "payload"
import { editorial, relationshipID } from "./journal"
import { locked } from "../review"
import { reviewState } from "./reviewStore"
import type { Post } from "../payload-types"
import { validMinutes } from "./readingTime"

export function pendingJobs(id: number): Where {
  return {
    and: [
      { taskSlug: { equals: "schedulePublish" } },
      { "input.doc.relationTo": { equals: "posts" } },
      // Payload's drawer and local jobs may store the same JSON ID with different types.
      { "input.doc.value": { in: [String(id), id] } },
      { completedAt: { exists: false } },
      { hasError: { not_equals: true } },
    ],
  }
}

// Only fetch schedules for articles the dashboard has already authorized.
export async function scheduledArticles(req: PayloadRequest, ids: number[]) {
  const scheduled = new Set<number>()
  if (!ids.length) return scheduled
  const { docs } = await req.payload.find({
    collection: "payload-jobs",
    req,
    overrideAccess: true,
    depth: 0,
    pagination: false,
    select: { input: true },
    where: { or: ids.map(pendingJobs) },
  })
  for (const { input } of docs) {
    if (input && typeof input === "object" && "doc" in input) {
      const target = input.doc
      if (target && typeof target === "object" && "value" in target) {
        const id = relationshipID(target.value)
        if (id) scheduled.add(id)
      }
    }
  }
  return scheduled
}

// Only the workflow endpoints can change archive state. The queue publishes the
// latest saved draft, so contributors cannot change a scheduled article.
export async function checkWorkflow(req: PayloadRequest, data: Partial<Post>, previous?: Post) {
  const change = req.context.archiveAction
  if (previous && editorial({ req }) && (change === "archive" || change === "restore")) {
    data.archivedAt = change === "archive" ? new Date().toISOString() : null
    data._status = "draft"
    await req.payload.db.deleteMany({
      collection: "payload-jobs",
      req,
      where: pendingJobs(previous.id),
    })
    return
  }
  if (previous?.archivedAt) throw new APIError("Restore this article before editing it.", 409)
  data.archivedAt = null
  if (previous?.id && req.user?.role === "contributor") {
    const jobs = await req.payload.count({
      collection: "payload-jobs",
      req,
      where: pendingJobs(previous.id),
      overrideAccess: true,
    })
    if (jobs.totalDocs)
      throw new APIError("This draft is scheduled. Ask an editor to make changes.", 409)
  }
}

function action(name: "copy" | "archive" | "restore"): Endpoint {
  return {
    path: "/:id/" + name,
    method: "post",
    handler: async (req) => {
      if (!req.user || (name !== "copy" && !editorial({ req })))
        throw new APIError("Permission denied.", 403)
      const id = relationshipID(req.routeParams?.id)
      if (!id) throw new APIError("Invalid article.", 400)
      const source = await req.payload.findByID({
        collection: "posts",
        id,
        req,
        overrideAccess: false,
        depth: 0,
        draft: true,
        disableErrors: true,
      })
      if (!source) throw new APIError("Article not found.", 404)
      if (name === "copy") {
        const state = source.publishedAt ? undefined : await reviewState(req, id)
        if (locked(state) || (state && editorial({ req })))
          throw new APIError("This contribution cannot be duplicated during review.", 409)
        const {
          title,
          slug,
          excerpt,
          content,
          author,
          category,
          subcategory,
          coverImage,
          gallery,
        } = source
        const prefix = (slug || "article").slice(0, 105).replace(/-+$/, "")
        const copy = await req.payload.create({
          collection: "posts",
          draft: true,
          req,
          context: { copying: true },
          overrideAccess: false,
          depth: 0,
          data: {
            title: ("Copy of " + (title || "Untitled article")).slice(0, 160),
            slug: prefix + "-copy-" + randomUUID().slice(0, 8),
            excerpt,
            readingMinutes: validMinutes(source.readingMinutes) ? source.readingMinutes : null,
            ...(editorial({ req }) ? { related: source.related } : {}),
            content,
            author,
            category,
            subcategory,
            coverImage,
            gallery,
            _status: "draft",
          },
        })
        return Response.json({ id: copy.id }, { status: 201 })
      }
      if (!!source.archivedAt !== (name === "restore"))
        throw new APIError("Article state changed. Refresh the page.", 409)
      await req.payload.update({
        collection: "posts",
        id,
        req,
        context: { archiveAction: name },
        overrideAccess: false,
        overrideLock: false,
        unpublishAllLocales: true,
        depth: 0,
        data: { _status: "draft" },
      })
      return Response.json({ id })
    },
  }
}

export const articleActions = [action("copy"), action("archive"), action("restore")]
