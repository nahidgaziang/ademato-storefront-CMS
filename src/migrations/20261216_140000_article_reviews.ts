import { type MigrateUpArgs, type MigrateDownArgs, sql } from "@payloadcms/db-postgres"

// Keep decisions outside article versions so restoring a revision cannot restore approval.
export async function up({ db }: MigrateUpArgs) {
  await db.execute(sql`
    CREATE TABLE article_reviews (
      id serial PRIMARY KEY,
      post_id integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      state text NOT NULL CHECK (state IN ('draft','submitted','changes','approved','rejected')),
      actor text NOT NULL,
      note varchar(2000) NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX article_reviews_latest ON article_reviews (post_id, id DESC);
    INSERT INTO article_reviews(post_id,state,actor)
      SELECT v.parent_id,'draft','contributor #' || u.id
      FROM _posts_v v JOIN users u ON u.id = v.version_created_by_id
      WHERE v.latest AND u.role='contributor' AND v.version_published_at IS NULL
        AND v.version__status='draft';
  `)
}

export async function down({ db }: MigrateDownArgs) {
  await db.execute(sql`DROP TABLE article_reviews`)
}
