import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"
import type { PayloadRequest } from "payload"
import { transaction } from "../cache/publication"
import { reviewLabels, type ReviewState } from "../review"
import { actorName } from "./activity"
import { editorial } from "./journal"

export async function connection(req: PayloadRequest) {
  if (req.transactionID) return transaction(req)
  return (req.payload.db as Pick<PostgresAdapter, "drizzle">).drizzle
}

export async function startReview(req: PayloadRequest, id: number) {
  if (req.user?.role !== "contributor") return
  const tx = await transaction(req)
  await tx.execute(sql`INSERT INTO article_reviews(post_id, state, actor)
    VALUES (${id}, 'draft', ${actorName(req.user)})`)
}

export async function reviewState(req: PayloadRequest, id: number) {
  const db = await connection(req)
  const { rows } = await db.execute(sql`SELECT state FROM article_reviews
    WHERE post_id = ${id} ORDER BY id DESC LIMIT 1`)
  return rows[0]?.state as ReviewState | undefined
}

// Both the filter and the list use the same ownership rules. In particular,
// Payload forwards base filter constraints to the browser, including matching IDs.
export async function reviewFilter(req: PayloadRequest) {
  const state = req.query?.review
  if (typeof state !== "string" || !Object.hasOwn(reviewLabels, state)) return null
  const rows = await reviewQueue(req, [], state as ReviewState)
  return { id: { in: rows.length ? rows.map(({ id }) => id) : [0] } }
}

export async function reviewQueue(
  req: PayloadRequest,
  recent: number[],
  filter?: ReviewState | "list"
) {
  if (!req.user) return []
  const db = await connection(req)
  // Apply ownership and draft visibility before returning any titles to the dashboard.
  const visible = recent.length
    ? sql`v.parent_id IN (${sql.join(
        recent.map((id) => sql`${id}`),
        sql`,`
      )})`
    : sql`false`
  const owner = editorial({ req }) ? sql`true` : sql`v.version_created_by_id = ${req.user.id}`
  const access =
    filter === "list"
      ? visible
      : filter
        ? sql`r.state = ${filter}`
        : editorial({ req })
          ? sql`(r.state IN ('submitted','approved') OR ${visible})`
          : sql`r.state <> 'draft'`
  const { rows } = await db.execute(sql`
    SELECT v.parent_id AS id, v.version_title AS title, r.state, r.created_at AS at
    FROM _posts_v v
    JOIN LATERAL (
      SELECT state, created_at FROM article_reviews WHERE post_id=v.parent_id ORDER BY id DESC LIMIT 1
    ) r ON true
    WHERE v.latest AND v.version__status='draft' AND v.version_published_at IS NULL
      AND v.version_archived_at IS NULL AND ${owner} AND ${access}
    ORDER BY r.state='submitted' DESC, r.created_at ASC`)
  return rows as unknown as { id: number; title: string; state: ReviewState; at: Date }[]
}
