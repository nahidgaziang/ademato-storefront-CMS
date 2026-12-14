import type { Payload } from "payload"
import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"
import { deliver } from "./delivery"
import { validTag } from "./policy"

async function drain(payload: Payload) {
  const db = (payload.db as Pick<PostgresAdapter, "drizzle">).drizzle
  // Lease committed work. A crashed process cannot strand the batch.
  const { rows } = await db.execute(sql`
    WITH due AS (
      SELECT tag FROM editorial_cache WHERE next_attempt <= now()
      ORDER BY next_attempt, tag LIMIT 25 FOR UPDATE SKIP LOCKED
    )
    UPDATE editorial_cache AS queue SET next_attempt=now()+interval '30 seconds'
    FROM due WHERE queue.tag=due.tag RETURNING queue.tag,queue.revision
  `)
  if (!rows.length) return
  let success = false
  try {
    const tags = rows.map((row) => row.tag)
    if (!tags.every(validTag)) throw Error("Unknown dependency")
    await deliver(tags, process.env)
    success = true
  } catch {
    payload.logger.warn("Editorial cache delivery failed. Retrying committed revisions.")
  }
  // A concurrent publish gets a new revision. Never acknowledge it on behalf
  // of the previous worker, even when both changes affect the same page.
  await db.execute(sql`
    UPDATE editorial_cache SET
      attempts=CASE WHEN ${success} THEN 0 ELSE attempts+1 END,
      next_attempt=CASE WHEN ${success} THEN NULL ELSE
        now()+interval '2 seconds'*power(2,least(attempts,7)) END
    WHERE revision IN (${sql.join(
      rows.map((row) => sql`${row.revision}::uuid`),
      sql`,`
    )})
  `)
}

let started = false
export function startDelivery(payload: Payload) {
  if (started || !process.env.CMS_REVALIDATE_ORIGIN) return
  started = true
  const run = async () => {
    try {
      await drain(payload)
    } catch {
      payload.logger.error("Editorial cache queue unavailable")
    } finally {
      setTimeout(run, 2000).unref()
    }
  }
  void run()
}
