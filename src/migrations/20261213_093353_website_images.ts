import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_placements_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__placements_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "placements" (
    "id" serial PRIMARY KEY NOT NULL,
    "slot" varchar,
    "name" varchar,
    "image_id" integer,
    "mobile_image_id" integer,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_placements_status" DEFAULT 'draft'
  );

  CREATE TABLE "_placements_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_slot" varchar,
    "version_name" varchar,
    "version_image_id" integer,
    "version_mobile_image_id" integer,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__placements_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "placements_id" integer;
  ALTER TABLE "placements" ADD CONSTRAINT "placements_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "placements" ADD CONSTRAINT "placements_mobile_image_id_media_id_fk" FOREIGN KEY ("mobile_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_placements_v" ADD CONSTRAINT "_placements_v_parent_id_placements_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."placements"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_placements_v" ADD CONSTRAINT "_placements_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_placements_v" ADD CONSTRAINT "_placements_v_version_mobile_image_id_media_id_fk" FOREIGN KEY ("version_mobile_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "placements_slot_idx" ON "placements" USING btree ("slot");
  CREATE INDEX "placements_image_idx" ON "placements" USING btree ("image_id");
  CREATE INDEX "placements_mobile_image_idx" ON "placements" USING btree ("mobile_image_id");
  CREATE INDEX "placements_updated_at_idx" ON "placements" USING btree ("updated_at");
  CREATE INDEX "placements_created_at_idx" ON "placements" USING btree ("created_at");
  CREATE INDEX "placements__status_idx" ON "placements" USING btree ("_status");
  CREATE INDEX "_placements_v_parent_idx" ON "_placements_v" USING btree ("parent_id");
  CREATE INDEX "_placements_v_version_version_slot_idx" ON "_placements_v" USING btree ("version_slot");
  CREATE INDEX "_placements_v_version_version_image_idx" ON "_placements_v" USING btree ("version_image_id");
  CREATE INDEX "_placements_v_version_version_mobile_image_idx" ON "_placements_v" USING btree ("version_mobile_image_id");
  CREATE INDEX "_placements_v_version_version_updated_at_idx" ON "_placements_v" USING btree ("version_updated_at");
  CREATE INDEX "_placements_v_version_version_created_at_idx" ON "_placements_v" USING btree ("version_created_at");
  CREATE INDEX "_placements_v_version_version__status_idx" ON "_placements_v" USING btree ("version__status");
  CREATE INDEX "_placements_v_created_at_idx" ON "_placements_v" USING btree ("created_at");
  CREATE INDEX "_placements_v_updated_at_idx" ON "_placements_v" USING btree ("updated_at");
  CREATE INDEX "_placements_v_latest_idx" ON "_placements_v" USING btree ("latest");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_placements_fk" FOREIGN KEY ("placements_id") REFERENCES "public"."placements"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_placements_id_idx" ON "payload_locked_documents_rels" USING btree ("placements_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DELETE FROM "payload_locked_documents_rels" WHERE "placements_id" IS NOT NULL;
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "placements_id";
  DROP TABLE "_placements_v";
  DROP TABLE "placements";
  DROP TYPE "public"."enum_placements_status";
  DROP TYPE "public"."enum__placements_v_version_status";`)
}
