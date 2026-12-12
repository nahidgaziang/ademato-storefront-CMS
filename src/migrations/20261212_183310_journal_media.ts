import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE "posts_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "media_id" integer
  );

  CREATE TABLE "_posts_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "media_id" integer
  );

  CREATE TABLE "media" (
    "id" serial PRIMARY KEY NOT NULL,
    "alt" varchar NOT NULL,
    "caption" varchar,
    "credit" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "url" varchar,
    "thumbnail_u_r_l" varchar,
    "filename" varchar,
    "mime_type" varchar,
    "filesize" numeric,
    "width" numeric,
    "height" numeric,
    "focal_x" numeric,
    "focal_y" numeric,
    "sizes_preview_url" varchar,
    "sizes_preview_width" numeric,
    "sizes_preview_height" numeric,
    "sizes_preview_mime_type" varchar,
    "sizes_preview_filesize" numeric,
    "sizes_preview_filename" varchar,
    "sizes_thumbnail_url" varchar,
    "sizes_thumbnail_width" numeric,
    "sizes_thumbnail_height" numeric,
    "sizes_thumbnail_mime_type" varchar,
    "sizes_thumbnail_filesize" numeric,
    "sizes_thumbnail_filename" varchar,
    "sizes_cover_url" varchar,
    "sizes_cover_width" numeric,
    "sizes_cover_height" numeric,
    "sizes_cover_mime_type" varchar,
    "sizes_cover_filesize" numeric,
    "sizes_cover_filename" varchar,
    "sizes_editorial_url" varchar,
    "sizes_editorial_width" numeric,
    "sizes_editorial_height" numeric,
    "sizes_editorial_mime_type" varchar,
    "sizes_editorial_filesize" numeric,
    "sizes_editorial_filename" varchar,
    "sizes_desktop_hero_url" varchar,
    "sizes_desktop_hero_width" numeric,
    "sizes_desktop_hero_height" numeric,
    "sizes_desktop_hero_mime_type" varchar,
    "sizes_desktop_hero_filesize" numeric,
    "sizes_desktop_hero_filename" varchar,
    "sizes_mobile_hero_url" varchar,
    "sizes_mobile_hero_width" numeric,
    "sizes_mobile_hero_height" numeric,
    "sizes_mobile_hero_mime_type" varchar,
    "sizes_mobile_hero_filesize" numeric,
    "sizes_mobile_hero_filename" varchar,
    "sizes_inline_url" varchar,
    "sizes_inline_width" numeric,
    "sizes_inline_height" numeric,
    "sizes_inline_mime_type" varchar,
    "sizes_inline_filesize" numeric,
    "sizes_inline_filename" varchar
  );

  ALTER TABLE "posts" ADD COLUMN "cover_image_id" integer;
  ALTER TABLE "_posts_v" ADD COLUMN "version_cover_image_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "media_id" integer;
  ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v_rels" ADD CONSTRAINT "_posts_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_posts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v_rels" ADD CONSTRAINT "_posts_v_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "posts_rels_order_idx" ON "posts_rels" USING btree ("order");
  CREATE INDEX "posts_rels_parent_idx" ON "posts_rels" USING btree ("parent_id");
  CREATE INDEX "posts_rels_path_idx" ON "posts_rels" USING btree ("path");
  CREATE INDEX "posts_rels_media_id_idx" ON "posts_rels" USING btree ("media_id");
  CREATE INDEX "_posts_v_rels_order_idx" ON "_posts_v_rels" USING btree ("order");
  CREATE INDEX "_posts_v_rels_parent_idx" ON "_posts_v_rels" USING btree ("parent_id");
  CREATE INDEX "_posts_v_rels_path_idx" ON "_posts_v_rels" USING btree ("path");
  CREATE INDEX "_posts_v_rels_media_id_idx" ON "_posts_v_rels" USING btree ("media_id");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "media_sizes_preview_sizes_preview_filename_idx" ON "media" USING btree ("sizes_preview_filename");
  CREATE INDEX "media_sizes_thumbnail_sizes_thumbnail_filename_idx" ON "media" USING btree ("sizes_thumbnail_filename");
  CREATE INDEX "media_sizes_cover_sizes_cover_filename_idx" ON "media" USING btree ("sizes_cover_filename");
  CREATE INDEX "media_sizes_editorial_sizes_editorial_filename_idx" ON "media" USING btree ("sizes_editorial_filename");
  CREATE INDEX "media_sizes_desktop_hero_sizes_desktop_hero_filename_idx" ON "media" USING btree ("sizes_desktop_hero_filename");
  CREATE INDEX "media_sizes_mobile_hero_sizes_mobile_hero_filename_idx" ON "media" USING btree ("sizes_mobile_hero_filename");
  CREATE INDEX "media_sizes_inline_sizes_inline_filename_idx" ON "media" USING btree ("sizes_inline_filename");
  ALTER TABLE "posts" ADD CONSTRAINT "posts_cover_image_id_media_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v" ADD CONSTRAINT "_posts_v_version_cover_image_id_media_id_fk" FOREIGN KEY ("version_cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "posts_cover_image_idx" ON "posts" USING btree ("cover_image_id");
  CREATE INDEX "_posts_v_version_version_cover_image_idx" ON "_posts_v" USING btree ("version_cover_image_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "posts" DROP COLUMN "cover_image_id";
    ALTER TABLE "_posts_v" DROP COLUMN "version_cover_image_id";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "media_id";
    DROP TABLE "posts_rels";
    DROP TABLE "_posts_v_rels";
    DROP TABLE "media";
  `)
}
