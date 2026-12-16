# Security and quality verification

Run from the CMS repository root unless the step names another directory. Use the same commit for the CMS, integration scripts and test suite. Record the storefront revision separately. Use [local setup](../README.md#local-setup) and [isolated storefront review](../README.md#isolated-storefront-review) for installation.

## Choose the environment

| Checks | Environment | Expected side effects |
| --- | --- | --- |
| TypeScript, package checks and domain tests | Clean CMS checkout with installed dependencies | Local build artifacts. Dependency auditing queries the configured npm registry. |
| HTTP suite and scheduling | Disposable CMS, database, private uploads and reader with independent credentials | Creates accounts, content, revisions, activity and jobs. Retained history can survive cleanup. |
| Storefront verification | Seeded CMS and compiled isolated reader | Reads published data and public inventory. The optional form checks exercise simulated services. |
| Acceptance | Approved staging hosts | Changes staging records and may deliver to approved test recipients. Follow the [review checklist](engineering-review.md). |

Never run write tests against the staff workspace or an operational database. Do not point test callbacks at a shared reader. Keep Cloudflare in dry-run mode for local checks.

## 1. Inspect the build inputs

1. Verify the branch, clean checkout, Node version, package lock and source revision. Confirm that the deployment diff excludes secrets, credentials, uploads, snapshots and raw test reports.
2. Run `npm ci`, `npm run typecheck` and `npm run build` with private local CMS settings. Check the build output for errors, route conflicts and warnings. Build the reader using the separate [snapshot instructions](../README.md#isolated-storefront-review).
3. Run `npm audit` and `npm audit --omit=dev` for each installed dependency tree. Record the command, registry status and applicable dependency paths. Review fixes in a separate change. A failed registry request leaves dependency review incomplete.
4. For schema changes, inspect generated SQL and test a fresh migration and a representative upgrade. For initial imports, compare dry-run and apply results and repeat both imports. Use the [staging handover](staging-handover.md#prepare-and-seed-staging) for expected counts.

## 2. Run the domain checks

```sh
node --test tests/availability.test.mjs tests/cache.test.mjs tests/discovery.test.mjs
```

These tests cover inventory availability, cache ownership and delivery, search metadata and sitemap boundaries. They use simulated edge responses. A passing test here provides no evidence of a live Cloudflare purge.

## 3. Run the full suite

1. Create a disposable deployment with its own PostgreSQL database ending in `_test`, media directory and test administrator. Import the starter Journal and all website placements. Start the CMS and its matching reader on separate loopback ports.
2. Set `CMS_TEST_ORIGIN` to the running CMS origin, matching `CMS_ORIGIN`. Use the disposable administrator for `CMS_TEST_ADMIN_EMAIL` and `CMS_TEST_ADMIN_PASSWORD`. Set `STOREFRONT_TEST_ORIGIN` to the matching reader. Supply the same test `STOREFRONT_READ_TOKEN` to the CMS, reader and tests. Keep all credentials private.
3. Run `npm test`. Confirm the HTTP suite ran and inspect any skips. A missing token, missing placement or omitted reader can leave part of the integration untested. The full suite includes the domain tests above.
4. With both services running, run `npm run payload -- run tests/schedule.ts` separately. Confirm publication, withdrawal and activity records. Inspect the worker logs for retries and failed jobs.

## 4. Verify the integrated review

The published verifier expects the CMS at `127.0.0.1:3001` and the reader at `127.0.0.1:3100`. Run it against the intended review pair with the corresponding private environment. Never run a second instance on occupied ports.

```sh
node --env-file=.env integration/verify.mjs
node integration/verify-commerce.mjs <sibling-directory>
```

Replace `<sibling-directory>` with the generated snapshot directory. Add `--forms` to the second command only on a fresh simulated test session. Respect the local rate limits. Record sample sizes and reconcile current inventory counts instead of requiring an old count.

Review response headers, redirect destinations, page titles, robots directives and versioned photographs. Verify credential values are absent from browser output. Perform the [staff walkthrough](engineering-review.md#2-staff-walkthrough) and [performance comparison](../README.md#journal-performance-comparison) for UI and rendering changes.

## 5. Record the result

Include the exact revisions, environment, date, checks run, counts, skips, warnings, known limitations and next owner. Distinguish observed failures from checks that could not run. Keep raw logs and customer or staff data private. Compare the result with [local acceptance](acceptance-qa.md). Stop disposable services and retire their data and credentials when the review ends.
