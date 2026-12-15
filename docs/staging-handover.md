# Engineering staging handover

The CMS branch contains the CMS, migrations and the isolated storefront integration for source revision `3e641c4`. Start review from the final branch head and use the storefront snapshot for the demo. The current reader expects loopback CMS and revalidation origins. Engineering must provision and approve the staging topology, including any HTTPS service-to-service wiring, before using the integration on a hosted storefront.

## Prepare and seed staging

1. Provision a separate PostgreSQL database, durable private storage for `uploads/`, a CMS hostname with HTTPS and a storefront behind staging access control. Record the two deployed revisions. Keep both hosts excluded from indexing.
2. Use `.env.example` as the field reference. Store the CMS secret, read token and revalidation secret separately in the platform secret store. Keep the CMS database credentials and Cloudflare token on the CMS host. Set `CMS_ORIGIN` to the actual staff-facing HTTPS origin. Start cache delivery in dry-run mode.
3. Capture a PostgreSQL backup and a matching copy of the uploads directory before changes. Pause editorial writes and scheduled jobs when capturing or restoring paired snapshots. For a managed PostgreSQL database, test recovery into a separate database with the platform backup or a PostgreSQL custom-format dump and `pg_restore`. [PostgreSQL backup instructions](https://www.postgresql.org/docs/17/backup-dump.html)
4. Run `npm ci`, `npm run build` and `npm run migrate` from the CMS checkout. Create the first administrator with `npm run create-admin` and save the generated credentials privately. Invite staff through the CMS and confirm the assigned roles.
5. Point `JOURNAL_STOREFRONT` at the verified storefront checkout and set `JOURNAL_ADMIN_EMAIL` to the staging administrator. Run `npm run seed:staging` with `JOURNAL_APPLY` unset, then apply with `JOURNAL_APPLY=1`. Run `npm run import:placements` with `PLACEMENTS_APPLY` unset, then apply with `PLACEMENTS_APPLY=1`. Clear both flags after import. A fresh staging import should produce 10 source articles, 3 categories, 9 subcategories and 24 placements. A second run should create no duplicate entries. See the [import instructions](../README.md#import-the-existing-journal).

## Staging acceptance

The local rehearsal on 16 December 2026 applied all 10 migrations to a fresh PostgreSQL 17 database and created a separate administrator. Both dry runs left the content unchanged. Apply runs created 10 articles and 24 image placements. The second runs matched all 10 articles and retained all 24 placements. They created no articles or placements and uploaded no files. A cold PostgreSQL copy and matching uploads copy restored into separate directories. The recovered database matched the expected counts and all 234 media file hashes matched.

The cold copy exercised local recovery. Run the restore procedure for the chosen staging database and media storage as part of staging acceptance.

| Area | Evidence Engineering should capture |
| --- | --- |
| Editorial | An editor drafts, previews, publishes, schedules and withdraws a sample. Staff history shows the actor. Anonymous requests receive no draft or staff preview. |
| Media | Replace a desktop and mobile image. Verify the named placement, focal point and selected browser image size. The withdrawn version becomes unavailable and an unrelated page stays warm. |
| Inventory and commerce | Verify available, reserved and sold actions. Confirm the chosen staging recipient and exercise deliveries end to end with test data. Local form tests use simulated services. |
| Cloudflare | Warm one affected page and one unrelated page. After a fresh publish or withdrawal, confirm targeted Next.js invalidation and purge-by-tag on the approved staging zone. Check all image width variants share the article or placement tag. [Cloudflare purge-by-tag documentation](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-tags/) |
| Search | Check the public-metadata configuration, canonical host, article directives, sharing images, BlogPosting, BreadcrumbList and the combined XML sitemap. Confirm staging remains blocked. After release approval, use Search Console on the public host. |
| Performance | Repeat the Lighthouse comparison on a stable host. Review mobile article LCP and blocking time with representative content. Compare field metrics once enough visits are available. |
| Recovery | Restore the database and its matching media into separate resources. Check the editorial counts, published image access, stored redirects and pending job state before switching any service. |

## Rollback

Record application revisions, environment configuration and backup identifiers before deployment. If the staged storefront fails acceptance, restore its prior application revision and clear the affected staging caches. If a CMS schema or content migration must be rolled back, restore the matched database and uploads into separate resources, verify the restored pair, and repoint the CMS. Review queued publication jobs before resuming editorial access.

Live staging deployment, live Cloudflare invalidation, real service deliveries, public media and Search Console validation require the Engineering environment and its approved configuration.
