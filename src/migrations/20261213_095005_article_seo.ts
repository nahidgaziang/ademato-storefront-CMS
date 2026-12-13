import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "journal_paths" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar NOT NULL,
    "article_id" integer NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "posts" ADD COLUMN "focus_keyword" varchar;
  ALTER TABLE "posts" ADD COLUMN "secondary_keywords" varchar;
  ALTER TABLE "posts" ADD COLUMN "seo_title" varchar;
  ALTER TABLE "posts" ADD COLUMN "meta_description" varchar;
  ALTER TABLE "posts" ADD COLUMN "canonical_u_r_l" varchar;
  ALTER TABLE "posts" ADD COLUMN "no_index" boolean;
  ALTER TABLE "posts" ADD COLUMN "social_title" varchar;
  ALTER TABLE "posts" ADD COLUMN "social_description" varchar;
  ALTER TABLE "posts" ADD COLUMN "social_image_id" integer;
  ALTER TABLE "posts" ADD COLUMN "social_alt" varchar;
  ALTER TABLE "posts" ADD COLUMN "public_modified_at" timestamp(3) with time zone;
  ALTER TABLE "_posts_v" ADD COLUMN "version_focus_keyword" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_secondary_keywords" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_seo_title" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_meta_description" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_canonical_u_r_l" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_no_index" boolean;
  ALTER TABLE "_posts_v" ADD COLUMN "version_social_title" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_social_description" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_social_image_id" integer;
  ALTER TABLE "_posts_v" ADD COLUMN "version_social_alt" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_public_modified_at" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "journal_paths_id" integer;
  ALTER TABLE "journal_paths" ADD CONSTRAINT "journal_paths_article_id_posts_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."posts"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "journal_paths_slug_idx" ON "journal_paths" USING btree ("slug");
  INSERT INTO journal_paths (slug, article_id, created_at)
    SELECT slug, id, COALESCE(published_at, updated_at)
    FROM posts WHERE _status = 'published' AND slug IS NOT NULL;
  INSERT INTO journal_paths (slug, article_id, created_at)
    SELECT v.version_slug, min(v.parent_id), min(v.created_at)
    FROM _posts_v v JOIN posts p ON p.id = v.parent_id
    WHERE v.version__status = 'published' AND v.version_slug IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM categories WHERE slug = v.version_slug)
      AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = v.version_slug AND id <> v.parent_id)
      AND NOT EXISTS (SELECT 1 FROM _posts_v d WHERE d.latest AND d.version_slug = v.version_slug AND d.parent_id <> v.parent_id)
    GROUP BY v.version_slug HAVING count(DISTINCT v.parent_id) = 1
    ON CONFLICT (slug) DO NOTHING;
  CREATE INDEX "journal_paths_article_idx" ON "journal_paths" USING btree ("article_id");
  CREATE INDEX "journal_paths_updated_at_idx" ON "journal_paths" USING btree ("updated_at");
  CREATE INDEX "journal_paths_created_at_idx" ON "journal_paths" USING btree ("created_at");
  ALTER TABLE "posts" ADD CONSTRAINT "posts_social_image_id_media_id_fk" FOREIGN KEY ("social_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v" ADD CONSTRAINT "_posts_v_version_social_image_id_media_id_fk" FOREIGN KEY ("version_social_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_journal_paths_fk" FOREIGN KEY ("journal_paths_id") REFERENCES "public"."journal_paths"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "posts_social_image_idx" ON "posts" USING btree ("social_image_id");
  CREATE INDEX "_posts_v_version_version_social_image_idx" ON "_posts_v" USING btree ("version_social_image_id");
  CREATE INDEX "payload_locked_documents_rels_journal_paths_id_idx" ON "payload_locked_documents_rels" USING btree ("journal_paths_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DELETE FROM "payload_locked_documents_rels" WHERE "journal_paths_id" IS NOT NULL;
  ALTER TABLE "posts" DROP CONSTRAINT "posts_social_image_id_media_id_fk";

  ALTER TABLE "_posts_v" DROP CONSTRAINT "_posts_v_version_social_image_id_media_id_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_journal_paths_fk";
  DROP TABLE "journal_paths";

  DROP INDEX "posts_social_image_idx";
  DROP INDEX "_posts_v_version_version_social_image_idx";
  DROP INDEX "payload_locked_documents_rels_journal_paths_id_idx";
  ALTER TABLE "posts" DROP COLUMN "focus_keyword";
  ALTER TABLE "posts" DROP COLUMN "secondary_keywords";
  ALTER TABLE "posts" DROP COLUMN "seo_title";
  ALTER TABLE "posts" DROP COLUMN "meta_description";
  ALTER TABLE "posts" DROP COLUMN "canonical_u_r_l";
  ALTER TABLE "posts" DROP COLUMN "no_index";
  ALTER TABLE "posts" DROP COLUMN "social_title";
  ALTER TABLE "posts" DROP COLUMN "social_description";
  ALTER TABLE "posts" DROP COLUMN "social_image_id";
  ALTER TABLE "posts" DROP COLUMN "social_alt";
  ALTER TABLE "posts" DROP COLUMN "public_modified_at";
  ALTER TABLE "_posts_v" DROP COLUMN "version_focus_keyword";
  ALTER TABLE "_posts_v" DROP COLUMN "version_secondary_keywords";
  ALTER TABLE "_posts_v" DROP COLUMN "version_seo_title";
  ALTER TABLE "_posts_v" DROP COLUMN "version_meta_description";
  ALTER TABLE "_posts_v" DROP COLUMN "version_canonical_u_r_l";
  ALTER TABLE "_posts_v" DROP COLUMN "version_no_index";
  ALTER TABLE "_posts_v" DROP COLUMN "version_social_title";
  ALTER TABLE "_posts_v" DROP COLUMN "version_social_description";
  ALTER TABLE "_posts_v" DROP COLUMN "version_social_image_id";
  ALTER TABLE "_posts_v" DROP COLUMN "version_social_alt";
  ALTER TABLE "_posts_v" DROP COLUMN "version_public_modified_at";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "journal_paths_id";`)
}
