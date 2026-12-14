import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "activity" (
    "id" serial PRIMARY KEY NOT NULL,
    "actor" varchar NOT NULL,
    "action" varchar NOT NULL,
    "resource" varchar NOT NULL,
    "record" varchar NOT NULL,
    "label" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "topic_paths" (
    "id" serial PRIMARY KEY NOT NULL,
    "path" varchar NOT NULL,
    "topic" numeric NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "posts" ADD COLUMN "publication_date" timestamp(3) with time zone;
  ALTER TABLE "_posts_v" ADD COLUMN "version_publication_date" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "activity_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "topic_paths_id" integer;
  CREATE INDEX "activity_actor_idx" ON "activity" USING btree ("actor");
  CREATE INDEX "activity_action_idx" ON "activity" USING btree ("action");
  CREATE INDEX "activity_resource_idx" ON "activity" USING btree ("resource");
  CREATE INDEX "activity_record_idx" ON "activity" USING btree ("record");
  CREATE INDEX "activity_updated_at_idx" ON "activity" USING btree ("updated_at");
  CREATE INDEX "activity_created_at_idx" ON "activity" USING btree ("created_at");
  CREATE UNIQUE INDEX "topic_paths_path_idx" ON "topic_paths" USING btree ("path");
  CREATE INDEX "topic_paths_topic_idx" ON "topic_paths" USING btree ("topic");
  CREATE INDEX "topic_paths_updated_at_idx" ON "topic_paths" USING btree ("updated_at");
  CREATE INDEX "topic_paths_created_at_idx" ON "topic_paths" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_activity_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activity"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_topic_paths_fk" FOREIGN KEY ("topic_paths_id") REFERENCES "public"."topic_paths"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_activity_id_idx" ON "payload_locked_documents_rels" USING btree ("activity_id");
  CREATE INDEX "payload_locked_documents_rels_topic_paths_id_idx" ON "payload_locked_documents_rels" USING btree ("topic_paths_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_activity_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_topic_paths_fk";
  DROP TABLE "activity";
  DROP TABLE "topic_paths";

  DROP INDEX "payload_locked_documents_rels_activity_id_idx";
  DROP INDEX "payload_locked_documents_rels_topic_paths_id_idx";
  ALTER TABLE "posts" DROP COLUMN "publication_date";
  ALTER TABLE "_posts_v" DROP COLUMN "version_publication_date";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "activity_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "topic_paths_id";`)
}
