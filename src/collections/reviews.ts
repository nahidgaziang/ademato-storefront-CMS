import { isDeepStrictEqual } from "node:util"
import { sql } from "@payloadcms/db-postgres"
import {
  APIError,
  commitTransaction,
  initTransaction,
  killTransaction,
  type Endpoint,
  type PayloadRequest,
} from "payload"
import { lockEditorial } from "../cache/publication"
import type { Post } from "../payload-types"
import { locked, reviewLabels, type Decision, type ReviewEntry, type ReviewState } from "../review"
import { actorName, logAction } from "./activity"
import { editorial, relationshipID } from "./journal"
import { connection, reviewState } from "./reviewStore"
import { pendingJobs } from "./workflow"
import { validateActions, validateAddresses, validateLinks } from "./blocks"
import { minExcerptLength } from "./journal"

// A publish request can include the whole form. Never allow it to replace the approved copy.
function changedField(data: Partial<Post>, previous: Post) {
  const fields = [
    "title",
    "slug",
    "excerpt",
    "content",
    "readingMinutes",
    "author",
    "category",
    "subcategory",
    "coverImage",
    "gallery",
    "related",
    "focusKeyword",
    "secondaryKeywords",
    "seoTitle",
    "metaDescription",
    "canonicalURL",
    "noIndex",
    "socialTitle",
    "socialDescription",
    "socialImage",
    "socialAlt",
    "publicationDate",
  ] as const
  function normalize(key: string, value: unknown) {
    if (key === "noIndex") return Boolean(value)
    if (key === "gallery" || key === "related")
      return Array.isArray(value) ? value.map(relationshipID) : []
    if (["author", "category", "subcategory", "coverImage", "socialImage"].includes(key))
      return relationshipID(value)
    return value === "" ? null : (value ?? null)
  }
  return fields.find(
    (key) =>
      key in data && !isDeepStrictEqual(normalize(key, data[key]), normalize(key, previous[key]))
  )
}

export async function guardReview(req: PayloadRequest, data: Partial<Post>, previous: Post) {
  if (previous.publishedAt) return
  const state = await reviewState(req, previous.id)
  if (!state) return
  if (data._status === "published" && state !== "approved")
    throw new APIError("This contribution needs approval before publication.", 409)
  if (!locked(state)) return
  if (
    state === "approved" &&
    data._status === "published" &&
    editorial({ req }) &&
    req.context.restoring !== "posts" &&
    !changedField(data, previous)
  )
    return
  throw new APIError("This version is locked. Request changes before editing it.", 409)
}

function hasBody(node: unknown): boolean {
  if (!node || typeof node !== "object") return false
  if ("text" in node && typeof node.text === "string" && node.text.trim()) return true
  return "children" in node && Array.isArray(node.children) && node.children.some(hasBody)
}

export function completeArticle(article: Post) {
  const { title, slug, excerpt, content, author, category, subcategory } = article
  return (
    title?.trim() &&
    title.length <= 160 &&
    excerpt &&
    excerpt.trim().length >= minExcerptLength &&
    excerpt.length <= 400 &&
    slug &&
    slug.length <= 120 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    hasBody(content?.root) &&
    author &&
    category &&
    subcategory
  )
}

function decisions(req: PayloadRequest, article: Post, state?: ReviewState): Decision[] {
  if (
    !req.user ||
    !state ||
    article.archivedAt ||
    article.publishedAt ||
    article._status !== "draft"
  )
    return []
  const owner = relationshipID(article.createdBy) === req.user.id
  if (state === "draft" || state === "changes")
    return owner || (!article.createdBy && editorial({ req })) ? ["submitted"] : []
  const admin = req.user.role === "administrator"
  if (state === "rejected") return admin ? ["changes"] : []
  if (!editorial({ req })) return []
  const actions: Decision[] = ["changes"]
  if (state === "submitted" && !owner) actions.unshift("approved")
  if (admin) actions.push("rejected")
  return actions
}

async function review(req: PayloadRequest, write: boolean) {
  if (!req.user) throw new APIError("Sign in to review articles.", 403)
  const id = relationshipID(req.routeParams?.id)
  if (!id) throw new APIError("Invalid article.", 400)
  const input = write ? await req.json?.().catch(() => null) : null
  const started = write && (await initTransaction(req))
  try {
    const db = write ? await lockEditorial(req) : await connection(req)
    const article = await req.payload.findByID({
      collection: "posts",
      id,
      req,
      draft: true,
      depth: 0,
      overrideAccess: false,
      disableErrors: true,
    })
    if (!article) throw new APIError("Article not found.", 404)
    const { rows } = await db.execute(sql`SELECT id, state, actor, note, created_at AS at
      FROM article_reviews WHERE post_id=${id} ORDER BY id DESC`)
    const history = rows as unknown as ReviewEntry[]
    const current = history[0]
    const actions = decisions(req, article, current?.state)
    const updatedAt = article.updatedAt
    const headers = { "Cache-Control": "private, no-store" }
    if (!write) return Response.json({ history, actions, updatedAt }, { headers })
    if (!current || !input || typeof input !== "object" || typeof input.action !== "string")
      throw new APIError("Choose a review action.", 400)
    if (input.event !== current.id || input.updatedAt !== updatedAt)
      throw new APIError("The draft or decision changed. Reload and review it again.", 409)
    const action: Decision = input.action
    if (!actions.includes(action)) throw new APIError("This review action is unavailable.", 403)
    const note = typeof input.note === "string" ? input.note.trim() : ""
    if (note.length > 2000 || (!note && (action === "changes" || action === "rejected")))
      throw new APIError("Give a reason of up to 2,000 characters.", 400)
    if (action === "submitted" || action === "approved") {
      if (!completeArticle(article))
        throw new APIError(
          "Complete the title, slug, excerpt, body text, author, category and subcategory, then save the draft.",
          400
        )
      validateActions(article.content?.root)
      validateAddresses(article.content?.root)
      validateLinks(article.content)
    }
    if (action === "changes" || action === "rejected")
      await req.payload.db.deleteMany({ collection: "payload-jobs", req, where: pendingJobs(id) })
    const actor = actorName(req.user)
    await db.execute(sql`INSERT INTO article_reviews(post_id,state,actor,note)
      VALUES (${id},${action},${actor},${note})`)
    await logAction(req, "posts", reviewLabels[action], { id, title: article.title })
    if (started) await commitTransaction(req)
    return Response.json({ state: action }, { headers })
  } catch (error) {
    if (started) await killTransaction(req)
    throw error
  }
}

export const reviews: Endpoint[] = [
  { path: "/:id/review", method: "get", handler: (req) => review(req, false) },
  { path: "/:id/review", method: "post", handler: (req) => review(req, true) },
]
