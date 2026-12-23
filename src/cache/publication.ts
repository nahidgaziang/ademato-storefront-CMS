import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"
import type { PayloadRequest, Payload } from "payload"
import { validTag } from "./policy"

export async function transaction(req: PayloadRequest) {
  const db = req.payload.db as Pick<PostgresAdapter, "sessions">
  const tx = req.transactionID && db.sessions[await req.transactionID]?.db
  if (!tx || !("execute" in tx)) throw Error("Editorial cache requires a transaction")
  return tx
}

type Article = {
  id: number
  slug: string
  category: string | null
  subcategory: string | null
  topics: string
  card: string
  menu: string
  detail: string
  seo: string
  related: number[] | null
  links: (number | string)[] | null
}

// Compare dependency metadata from the public tables only. Draft versions, staff
// data, article bodies and image bytes never enter the invalidation queue.
async function snapshot(tx: Awaited<ReturnType<typeof transaction>>) {
  const { rows } = await tx.execute(sql`
    SELECT p.id,p.slug,c.slug AS category,s.slug AS subcategory,
      json_build_array(c.slug,c.updated_at,s.slug,s.updated_at)::text AS topics,
      json_build_array(p.id,p.slug,p.updated_at,a.updated_at,c.updated_at,s.updated_at,m.updated_at)::text AS card,
      json_build_array(p.slug,p.title,p.excerpt,m.id,m.updated_at)::text AS menu,
      json_build_array(p.slug,p.no_index,p.canonical_u_r_l,coalesce(p.public_modified_at,p.updated_at),
        c.slug,c.updated_at,s.slug,s.updated_at)::text AS seo,
      refs.detail,refs.related,
      (SELECT json_agg(DISTINCT link) FROM jsonb_path_query(p.content,
        '$.**.fields ? (@.linkType == "internal" && @.doc.relationTo == "posts").doc.value') link
      ) AS links
    FROM posts p
    LEFT JOIN authors a ON a.id=p.author_id
    LEFT JOIN categories c ON c.id=p.category_id
    LEFT JOIN subcategories s ON s.id=p.subcategory_id
    LEFT JOIN media m ON m.id=p.cover_image_id
    LEFT JOIN LATERAL (
      SELECT array_agg(r.posts_id ORDER BY r."order") FILTER (WHERE r.posts_id IS NOT NULL) AS related,
        json_agg(json_build_array(i.id,i.updated_at) ORDER BY i.id) FILTER (WHERE i.id IS NOT NULL)::text AS detail
      FROM posts_rels r LEFT JOIN media i ON i.id=r.media_id WHERE r.parent_id=p.id
    ) refs ON true
    WHERE p._status='published' AND p.archived_at IS NULL
    ORDER BY p.published_at DESC,p.id DESC
  `)
  const articles = rows as unknown as Article[]
  const ids = new Map(articles.map((a) => [a.id, a]))
  const {
    rows: [featured],
  } = await tx.execute(sql`SELECT lead_id,menu_id FROM featured LIMIT 1`)
  const lead = ids.get(featured?.lead_id as number)
  const menu = ids.get(featured?.menu_id as number) ?? articles[0]
  const state = new Map<string, string[]>()
  function add(tag: string, ...values: unknown[]) {
    const entries = state.get(tag) ?? []
    entries.push(JSON.stringify(values))
    state.set(tag, entries)
  }
  add("cms-featured", lead?.id, (lead ?? articles[0])?.card, menu?.card)
  add("cms-menu", menu?.menu)
  add("cms-journal", lead?.id, menu?.card)
  const topics = new Set<string>()
  for (const a of articles) {
    const related = a.related?.length
      ? a.related.flatMap((id) => ids.get(id) ?? []).slice(0, 2)
      : articles
          .slice(0, 3)
          .filter((other) => other.id !== a.id)
          .slice(0, 2)
    add(
      "cms-post-" + a.slug,
      a.card,
      a.detail,
      related.map((item) => item.card),
      a.links?.map((id) => ids.get(Number(id))?.slug ?? null)
    )
    add("cms-journal", a.card)
    add("cms-sitemap", a.seo)
    if (a.category) {
      topics.add(a.topics)
      add("cms-topic-" + a.category, a.card)
    }
    if (a.subcategory) add("cms-sub-" + a.subcategory, a.card)
  }
  add("cms-categories", [...topics].sort())
  const placements = await tx.execute(sql`
    SELECT p.slot,p.updated_at AS published,m.updated_at AS desktop,b.updated_at AS mobile
    FROM placements p LEFT JOIN media m ON m.id=p.image_id
    LEFT JOIN media b ON b.id=p.mobile_image_id
    WHERE p._status='published' ORDER BY p.slot
  `)
  for (const row of placements.rows) {
    add("cms-slot-" + row.slot, row)
    add("cms-placements", row)
  }
  return state
}

export async function lockEditorial(req: PayloadRequest) {
  const tx = await transaction(req)
  // Serialize editorial snapshots, including scheduler and bulk operations.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(2423, 1)`)
  return tx
}

export async function beforePublication({ req }: { req: PayloadRequest }) {
  const tx = await lockEditorial(req)
  req.context.publicationState = await snapshot(tx)
}

export async function afterPublication(req: PayloadRequest) {
  const before = req.context.publicationState
  if (!(before instanceof Map)) throw Error("Missing publication state")
  const tx = await transaction(req)
  const after = await snapshot(tx)
  const tags = [...new Set([...before.keys(), ...after.keys()])].filter(
    (tag) => JSON.stringify(before.get(tag)) !== JSON.stringify(after.get(tag))
  )
  if (!tags.length) return
  if (!tags.every(validTag)) throw Error("Invalid publication dependency")
  // A newer change supersedes pending work. Observers only see committed rows.
  await tx.execute(sql`
    INSERT INTO editorial_cache(tag,revision) VALUES
    ${sql.join(
      tags.map((tag) => sql`(${tag},gen_random_uuid())`),
      sql`,`
    )}
    ON CONFLICT(tag) DO UPDATE SET revision=excluded.revision,attempts=0,next_attempt=now()
  `)
}

export async function revisions(payload: Payload) {
  const db = payload.db as Pick<PostgresAdapter, "drizzle">
  const result = await db.drizzle.execute(sql`SELECT tag,revision FROM editorial_cache
    WHERE tag NOT LIKE 'cms-slot-%' AND tag <> 'cms-menu'`)
  return Object.fromEntries(result.rows.map((row) => [row.tag, row.revision]))
}
