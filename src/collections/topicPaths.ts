import {
  APIError,
  type CollectionConfig,
  type Payload,
  type PayloadRequest,
  type Where,
} from "payload"
import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"

// Store complete historical paths by stable record ID. This preserves child
// links across parent renames without creating redirect chains or guessing
// combinations of slugs that never existed.
export const topicPaths: CollectionConfig = {
  slug: "topic-paths",
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: "path", type: "text", required: true, unique: true },
    { name: "topic", type: "number", required: true, index: true },
  ],
}

export async function lockTopics(req: PayloadRequest) {
  const db = req.payload.db as Pick<PostgresAdapter, "sessions">
  const tx = req.transactionID && db.sessions[await req.transactionID]?.db
  if (tx && "execute" in tx) await tx.execute(sql`SELECT pg_advisory_xact_lock(2422, 1)`)
}

async function history(payload: Payload, path: string, req?: PayloadRequest) {
  return (
    await payload.find({
      collection: "topic-paths",
      req,
      overrideAccess: true,
      depth: 0,
      limit: 1,
      where: { path: { equals: path } },
    })
  ).docs[0]
}

export async function reserveTopic(
  req: PayloadRequest,
  path: string,
  id?: number,
  remember = false
) {
  const entry = await history(req.payload, path, req)
  if (entry && entry.topic !== id)
    throw new APIError("This address is reserved for a previous Journal topic.", 409)
  if (remember && !entry && id)
    await req.payload.create({
      collection: "topic-paths",
      req,
      overrideAccess: true,
      data: { path, topic: id },
    })
}

export async function renameCategory(
  req: PayloadRequest,
  id: number,
  before: string,
  after: string
) {
  if (before === after) return
  await reserveTopic(req, before, id, true)
  const children = await req.payload.find({
    collection: "subcategories",
    req,
    depth: 0,
    pagination: false,
    where: { category: { equals: id } },
  })
  for (const child of children.docs) {
    await reserveTopic(req, before + "/" + child.slug, child.id, true)
    await reserveTopic(req, after + "/" + child.slug, child.id)
  }
}

export async function childPath(req: PayloadRequest, category: number, slug: string) {
  const parent = await req.payload.findByID({
    collection: "categories",
    id: category,
    req,
    depth: 0,
  })
  return parent.slug + "/" + slug
}

export async function destination(payload: Payload, path: string, published: Where) {
  const entry = await history(payload, path)
  if (!entry) return
  const child = path.includes("/")
  // An empty, deleted or withdrawn topic must never reveal private material.
  const post = (
    await payload.find({
      collection: "posts",
      draft: false,
      depth: 1,
      limit: 1,
      select: { category: true, subcategory: true },
      where: {
        and: [published, { [child ? "subcategory" : "category"]: { equals: entry.topic } }],
      },
    })
  ).docs[0]
  if (!post?.category || typeof post.category !== "object") return
  let current = post.category.slug
  if (child) {
    if (!post.subcategory || typeof post.subcategory !== "object") return
    current += "/" + post.subcategory.slug
  }
  if (path !== current) return "/journal/" + current
}
