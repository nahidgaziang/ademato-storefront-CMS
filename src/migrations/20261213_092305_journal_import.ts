import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "posts" ADD COLUMN "source_path" varchar;
  ALTER TABLE "posts" ADD COLUMN "reading_minutes" numeric;
  ALTER TABLE "_posts_v" ADD COLUMN "version_source_path" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_reading_minutes" numeric;
  ALTER TABLE "media" ADD COLUMN "source_path" varchar;
  CREATE UNIQUE INDEX "posts_source_path_idx" ON "posts" USING btree ("source_path");
  CREATE INDEX "_posts_v_version_version_source_path_idx" ON "_posts_v" USING btree ("version_source_path");
  CREATE UNIQUE INDEX "media_source_path_idx" ON "media" USING btree ("source_path");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "posts_source_path_idx";
  DROP INDEX "_posts_v_version_version_source_path_idx";
  DROP INDEX "media_source_path_idx";
  ALTER TABLE "posts" DROP COLUMN "source_path";
  ALTER TABLE "posts" DROP COLUMN "reading_minutes";
  ALTER TABLE "_posts_v" DROP COLUMN "version_source_path";
  ALTER TABLE "_posts_v" DROP COLUMN "version_reading_minutes";
  ALTER TABLE "media" DROP COLUMN "source_path";`)
}
