# Engineering staging handover

The CMS branch contains the CMS, migrations and the isolated storefront integration for source revision `3e641c4`. Start review from the final branch head and use the storefront snapshot for the demo. The current reader expects loopback CMS and revalidation origins. Engineering must provision and approve the staging topology, including any HTTPS service-to-service wiring, before using the integration on a hosted storefront.

See the [architecture](architecture.md) for current boundaries and the [review checklist](engineering-review.md) for evidence and approval. The local rehearsal below is complete. Hosted deployment and approval remain pending.

## Decisions before deployment

| Responsible team | Decision to record |
| --- | --- |
| Engineering | Choose the service boundary. The current CMS start command binds to loopback. A same-host configuration needs an approved HTTPS proxy and private internal connections. Separate hosts require reviewed changes to the reader and callback origin checks. Verify cache invalidation across every reader instance. |
| Platform | Choose a persistent Node.js service, PostgreSQL, durable private uploads, worker supervision, alert recipients and backup retention. Confirm acceptable data loss and time to recover. An editorial R2 adapter would require separate implementation and testing. |
| Storefront | Adopt the editorial reader, image handler, combined sitemap and revalidation endpoint in the staging application. Preserve the approved commerce handlers and existing inventory pipeline. Keep the local simulation isolated. Confirm the staging edge can cache the intended public responses without exposing private routes. |
| Editorial | Name the account administrator, verify a recovery contact and approve imported content, featured selections and image crops. Agree on a content freeze for migration and rollback. |
| Budget owner | Record estimated monthly cost and approval for compute, database and backups, media capacity and transfer, image processing, logging, monitoring and any Cloudflare plan change. Confirm existing allowances before committing spend. As a starting size, the imported Journal and 24 website images used 24 MB of files and an 11 MB database, and the running CMS used 480 to 660 MB of memory. |

## Configuration reference

Provision independent values per environment. Keep secrets in the platform secret store. The [example file](../.env.example) documents CMS variables. Never copy a local database, staff password, generated environment file or review token into staging.

| Variable | Consumer | Purpose and validation |
| --- | --- | --- |
| `DATABASE_URL` | CMS and migration command | Dedicated PostgreSQL connection with permission to manage the CMS schema. |
| `PAYLOAD_SECRET` | CMS | Stable random secret of at least 32 characters. Keep independent of delivery credentials. |
| `CMS_ORIGIN` | CMS | Exact staff-facing origin. Use HTTPS outside local review. Check login, cookies, preview and allowed origins through the proxy. |
| `STOREFRONT_READ_TOKEN` | CMS and reader servers | Independent random 32-byte value encoded as 64 lowercase hexadecimal characters. Used for published reads. |
| `CMS_REVALIDATION_SECRET` | CMS and reader servers | A second independent 64-character lowercase hexadecimal value for the revalidation callback. Rotate both ends together. |
| `CMS_REVALIDATE_ORIGIN` | CMS | Reader callback origin, locally `http://127.0.0.1:3100`. Omitting it disables the delivery worker. |
| `CMS_API_ORIGIN` | Reader | Published API origin, locally `http://127.0.0.1:3001`. Both internal origins currently accept only HTTP on 127.0.0.1 with an explicit port. |
| `REVIEW_ORIGIN` | Review reader | Loopback origin for review sharing images, default `http://127.0.0.1:3100`. Public discovery is a separate integration decision. |
| `R2_PUBLIC_BASE` | Review reader | Public inventory photo origin resolved during snapshot setup. This does not grant editorial upload access. |
| `CMS_CF_MODE` | CMS | Start with `dry-run`. Use `live` only for an approved zone after checking tagging and credentials. Acknowledged dry runs do not replay. |
| `CMS_CF_ZONE_ID` and `CMS_CF_API_TOKEN` | CMS only | Live delivery requires the approved zone ID and a token limited to cache purges for that zone. Leave both unset locally. |

The [isolated setup](../README.md#isolated-storefront-review) writes only the read token, callback secret and public inventory origin into the generated reader environment. Refresh setup and restart local services after rotating keys. Keep one-time import flags out of long-running services.

## Prepare and seed staging

1. Provision a separate PostgreSQL database, durable private storage for `uploads/`, a CMS hostname with HTTPS and a storefront behind staging access control. Record the two deployed revisions. Keep both hosts excluded from indexing.
2. Use `.env.example` as the field reference. Store the CMS secret, read token and revalidation secret separately in the platform secret store. Keep the CMS database credentials and Cloudflare token on the CMS host. Set `CMS_ORIGIN` to the actual staff-facing HTTPS origin. Start cache delivery in dry-run mode.
3. Capture a PostgreSQL backup and a matching copy of the uploads directory before changes. Pause editorial writes and scheduled jobs when capturing or restoring paired snapshots. For a managed PostgreSQL database, test recovery into a separate database with the platform backup or a PostgreSQL custom-format dump and `pg_restore`. [PostgreSQL backup instructions](https://www.postgresql.org/docs/17/backup-dump.html)
4. Run `npm ci`, `npm run build` and `npm run migrate` from the CMS checkout. On an empty user table, create the first administrator with `npm run create-admin` and save the generated credentials privately. An administrator creates additional staff accounts under **Administration → Users**. Confirm the assigned roles and password recovery process.
5. Point `JOURNAL_STOREFRONT` at the verified storefront checkout and set `JOURNAL_ADMIN_EMAIL` to the staging administrator. Run `npm run seed:staging` with `JOURNAL_APPLY` unset, then apply with `JOURNAL_APPLY=1`. Run `npm run import:placements` with `PLACEMENTS_APPLY` unset, then apply with `PLACEMENTS_APPLY=1`. Clear both flags after import. A fresh staging import should produce 10 source articles, 3 categories, 9 subcategories and 24 placements. A second run should create no duplicate entries. See the [import instructions](../README.md#import-the-existing-journal).
6. Verify the imported counts, featured choices, original addresses and upload files before enabling staff edits. Start the approved CMS and reader services with their matching credentials. Verify the scheduler and delivery worker are running. Test a fresh edit and withdrawal before resolving the staging checklist.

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

## Operations and incident response

Monitor publication delays separately from cache delivery. The CMS starts both loops in a persistent Node.js process. The [cache delivery notes](../README.md#editorial-cache-delivery) include timing and tag behavior. Inspect outstanding deliveries with a read-only query against the intended CMS database.

```sql
SELECT tag, attempts, next_attempt
FROM editorial_cache
WHERE next_attempt IS NOT NULL
ORDER BY next_attempt;
```

| Symptom | First checks and recovery |
| --- | --- |
| Scheduled article did not change | Editorial checks the time zone, latest saved version and scheduling account. Platform checks failed jobs, server time, service logs and database access. Reconcile overdue events before scheduling another. |
| CMS shows the new publication but the page is stale | Compare published API data with the reader and edge response. Check pending tags and callback HTTP 204, then the zone and purge result. Fix the failing connection and observe retries. After a dry run, make a fresh controlled edit for live staging evidence. |
| Photograph missing or stale | Confirm the published owner, phone override and requested image key. Check the private volume, generated variants and affected image tag. Keep the private library behind authentication. |
| Journal unavailable or sitemap returns 503 | Check CMS connectivity and the public inventory feed separately. A partial sitemap must stay unavailable. Verify recovery with article, product and complete sitemap requests. |
| Unexpected public draft, unauthorized access or commerce regression | Stop the rollout, restrict access to affected services and notify the release owner. Preserve redacted evidence. Review credentials, caches and data consistency before reopening. |

Record the last successful backup pair and restore exercise. Alert on failed backups, repeated delivery errors, growing job delay, storage pressure and sustained service errors. Agree on thresholds and an on-call owner before release.

## Rollback

Record application revisions, environment configuration and backup identifiers before deployment. If the staged storefront fails acceptance, restore its prior application revision and clear the affected staging caches. If a CMS schema or content migration must be rolled back, restore the matched database and uploads into separate resources, verify the restored pair, and repoint the CMS. Review queued publication jobs before resuming editorial access.

1. Pause staff writes and stop scheduling and delivery processes before switching data. Preserve the current pair so later edits can be reconciled.
2. Validate the restored schema against its matching CMS revision. Compare row counts and file hashes. Check login, a private preview, a published image, a redirect and a withdrawn address in isolation.
3. Reconcile any changes since the backup, including scheduled publications and already delivered cache revisions. Confirm the correct environment and secrets before restarting workers. Invalidate affected tags and verify the reader, sitemap and a commerce route.
4. Record the recovered revisions, timestamps, data loss if any and the release owner's decision before reopening staff access.

Live staging deployment, live Cloudflare invalidation, real service deliveries, public media and Search Console validation require the Engineering environment and its approved configuration.
