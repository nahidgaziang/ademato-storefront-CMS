import { type MigrateUpArgs, type MigrateDownArgs, sql } from "@payloadcms/db-postgres"

// Private operational state, deliberately absent from Payload collections and APIs.
export async function up({ db }: MigrateUpArgs) {
  await db.execute(sql`
    CREATE TABLE editorial_cache (
      tag varchar(160) PRIMARY KEY,
      revision uuid NOT NULL,
      attempts integer NOT NULL DEFAULT 0,
      next_attempt timestamptz DEFAULT now()
    );
    CREATE INDEX editorial_cache_due ON editorial_cache(next_attempt) WHERE next_attempt IS NOT NULL;
  `)
}

export async function down({ db }: MigrateDownArgs) {
  await db.execute(sql`DROP TABLE editorial_cache`)
}
