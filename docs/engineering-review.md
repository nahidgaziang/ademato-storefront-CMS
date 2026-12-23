# Engineering review and acceptance

**Status** · Local QA covers the head of `fix/editorial-review-findings` against storefront `3e641c4`. Results are in the [acceptance record](acceptance-qa.md). Manual acceptance, a review of the candidate branch, hosted demonstration and release approval remain open. Record each result against the exact revisions under review. A local pass alone cannot close a hosted check.

| Review item | Record before approval |
| --- | --- |
| Candidate | CMS commit, storefront commit, branch and pull request link |
| Environment | Staging URLs, build identifiers, migration version, date and time zone |
| Participants | Engineering reviewer, editorial tester, platform owner and release owner |
| Evidence | Redacted test reports, screenshots, test record identifiers and issue links |
| Decision | Approve, request changes or defer, with reviewer and date |

## 1. Reproduce the candidate

- [ ] Review the [architecture](architecture.md), outstanding infrastructure choices and [staging handover](staging-handover.md). Confirm no credentials, uploads, local databases, snapshot files or unrelated storefront changes are in the diff.
- [ ] Follow [local setup](../README.md#local-setup) and [isolated storefront review](../README.md#isolated-storefront-review). Use a separate disposable database and upload directory for all write tests. Check migration order, dry runs and repeat imports. Expect 10 original articles, 3 categories, 9 subcategories and 24 placements on a fresh seed. Check original text, dates, headings, bylines, slugs, featured choices and cover images against the source.
- [ ] Run [verification](../README.md#verification) with both test origins and the test token set. Record typecheck, compiled builds, automated pass and skip counts and the separate timed publication test. Inspect any skipped test before accepting coverage.
- [ ] Run `node --env-file=.env integration/verify.mjs` on the seeded review pair and `node integration/verify-commerce.mjs <sibling-directory> --forms` on a fresh local test session. Use synthetic details. Reconcile counts with current inventory and any extra review articles.
- [ ] Compare results to the [acceptance record](acceptance-qa.md). Resolve or document the repeated heading in the existing Rolex collecting review story and the PostgreSQL client warning. Keep demonstration content out of the staging import.

## 2. Staff walkthrough

Have an editorial tester use the [staff guide](staff-guide.md) independently. Use a new test article, disposable photographs and two staff roles. Record the URLs and original feature and image choices for cleanup.

| Action | Expected evidence |
| --- | --- |
| Contributor saves a draft, switches categories quickly and opens preview | Matching subcategories persist after reload. Unrelated contributors and signed-out visitors cannot read the draft or preview. Publication is unavailable to the contributor. |
| Contributor submits, editor returns with feedback and writer resubmits | Pending review, Changes requested and My submissions show the correct state. Returned drafts unlock. Pending submissions cannot change or go live. |
| Administrator rejects, then reopens with a reason | Contributor sees the reason. Only an administrator can reopen. Rejection cancels pending releases and survives archive and restore. |
| Editor approves, then publishes or schedules the reviewed copy | Approval alone keeps the article private. Stale decisions and changed publication requests fail. Public responses exclude review notes. |
| Reviewer opens a locked article on mobile and desktop | Review shortcut moves focus to feedback. The SEO panel opens by mouse or keyboard. Locked inputs and suggestion actions cannot change the reviewed version. |
| Writer enters a reserved slug | The field and SEO panel warn before save without exposing another writer’s title. The server still refuses duplicate saves. |
| Staff filter the Articles list by review status | The decision remains distinct from publication status. A contributor sees only their own drafts. Mobile rows show primary fields with optional details and sorting. |
| Editor adds a cover, gallery, table, quotation, watch link, button and internal link | Saved preview follows storefront typography and crops. One H1, a logical heading sequence and readable table on a phone. Invalid links and duplicate slugs produce actionable errors. |
| Editor reviews search and social defaults, then publishes | A new URL works directly without a rebuild. Inspect server-rendered HTML, related stories, Journal, category, subcategory, sitemap and article metadata. Cards omit full article bodies. |
| Save an edit as a draft, then publish a changed slug | The prior publication stays visible until publish. The old path redirects directly to the new one with 308. Check the five legacy redirects and a missing path. |
| Schedule a release and withdrawal without an open browser | Confirm the chosen times, published and withdrawn states, actor history and sitemap changes. A withdrawn story returns 404. Confirm archive cancels a pending event and restore returns a draft. |
| Duplicate, restore a revision and archive the test copy | The copy has a separate history and address. Check restored text and publication status. Confirm only authorized staff can delete a disposable copy. |
| Change featured picks and a website location | Lead and menu choices are independent. Compare draft and published crops, phone override, focal point and fallback. Old image URLs stop serving withdrawn files. Referenced files are protected. |
| Restore test selections and withdraw test stories | Verify the original features, placements and expected sitemap entries. Confirm no pending test events remain. |

## 3. Hosted staging demonstration

Use the [staging acceptance procedure](staging-handover.md#staging-acceptance) on approved, access-controlled hosts. Repeat the staff walkthrough there and capture the following evidence.

- [ ] **Access and privacy.** Confirm HTTPS, staff roles, account recovery, session handling, server-side permissions and audit records. Review rich-text rendering and upload validation. Verify private originals and preview URLs remain protected, delivery tokens stay server-side and staging is excluded from indexing.
- [ ] **Media and caching.** Check all [24 locations](../README.md#verify-website-photographs) and real device image quality. Capture before and after responses for a changed article, topic, feature, placement, resized image and sitemap. Confirm Next.js revalidation and a successful staging Cloudflare purge. Show an unrelated cached page remains warm after a placement-only change.
- [ ] **Search.** Check the canonical host, robots policy, indexing override, social image, author, publisher, timestamps, BlogPosting and BreadcrumbList. Verify only eligible URLs appear in the combined sitemap and that product URLs remain intact. Test public metadata in isolation without opening staging to crawlers.
- [ ] **Commerce.** Confirm inventory sync remains independent. Test search, filters, pagination, available, reserved and sold products, invoice selection, sourcing, contact, newsletter and consent behavior. Use approved test integrations and recipients. Record delivery receipts without customer details.
- [ ] **Design and performance.** Compare CMS, preview and storefront on actual phones and desktop browsers, including Safari and a Chromium browser. Check keyboard navigation, screen reader labels, focus, zoom, narrow tables and all banner crops. Repeat [performance measurements](../README.md#journal-performance-comparison) and investigate regressions against the same content and hardware.
- [ ] **Resilience.** Test worker restart, overdue jobs, delivery retries, CMS outage fallbacks and incomplete inventory behavior. Restore the matched database and media into separate resources. Reconcile counts, files, roles, published responses, redirects and queued events. Record recovery time.

## 4. Release decision

| Owner | Decision needed | Status |
| --- | --- | --- |
| Editorial | Accept workflow, imported content and photography. Confirm approved bylines and redirects. | Pending |
| Engineering | Approve the pull request, access controls, service connections, caching and hosted demonstration. | Pending |
| Platform | Confirm hosting, operating costs, monitoring, worker ownership, restore evidence and rollback readiness. | Pending |
| Release owner | Record approved revisions, change window, named rollback contact and production authorization. | Pending |

Keep production unchanged until the outstanding decisions are recorded. After an approved cutover, verify anonymous public images, canonical host, crawlable HTML, robots and sitemap. Coordinate submission of only the public sitemap in Search Console. Monitor publication lag, delivery failures, inventory and form receipts. Compare field Core Web Vitals when data is available.
