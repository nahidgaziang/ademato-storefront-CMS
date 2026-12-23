# CMS acceptance review

16 December 2026 · Local review of the revised Ademato Storefront CMS assignment

The CMS and isolated reader were built from the work on `feature/journal-optimization` against storefront revision `3e641c4`. The original storefront was left unchanged. The local checks below use a disposable PostgreSQL 17 database, private uploads and separate loopback servers. The reader uses real public inventory and simulated customer submissions. Hosted acceptance is outstanding.

## Evidence by work package

| Assignment area | What was checked | Result |
| --- | --- | --- |
| Administration and articles | Staff permissions, ownership, drafts, preview, duplicate, validation, version restore, deletion, archive, publication date, related articles, curation and activity history | Passed local tests. A contributor created a draft in the browser. An editor published, archived and restored it. |
| Editor | Switched directly from The Market to Know Your Rolex and chose The Details. Checked title, excerpt, body, suggested slug, focus phrase, preview and estimated reading time. Automated cases cover tables, action buttons and watch links. | Correct topics appeared after the switch and survived reload. A short article displayed a one-minute estimate. The watch index refreshed from 4,781 public URLs. |
| Scheduling | Queued a future publication followed by a withdrawal. Checked the API, rendered page and actor history for each event. | Passed both transitions with the CMS running. Hosted worker operation still needs verification. |
| Media | Upload processing, draft isolation, replacement, focal points, phone override, deletion protection, retained versions, image variants and withdrawal | All 24 published slots and local fallback assets were checked. The desktop Editorial menu showed its feature. The gallery search narrowed 24 entries to the main banner and both crop views worked. |
| Search and discovery | Titles, descriptions, canonical links, sharing images, article and breadcrumb JSON-LD, redirects, missing paths, indexability, accurate modification dates, sitemap limits and private previews | The fresh seed produced 4,814 unique sitemap URLs. Publishing the additional test article raised the count to 4,815. The Journal, category and subcategory each linked to the article. Five legacy redirects and five missing or invalid paths passed. |
| Migration and rendering | Fresh installation, type checking, both compiled builds, schema migrations, dry runs, seed and repeat import | All 10 migrations applied. Imported 10 original articles, 3 categories, 9 subcategories and 24 placements. The second run created no articles, placements or uploads. |
| Caching | Next.js delivery, retries, tag mapping, old and new slugs, resized variants, sitemap updates, failed acknowledgements and withdrawn assets | Local invalidation passed. Cloudflare used dry runs and simulated responses. The hosted zone was never purged. |
| Access and recovery | Anonymous denial, contributor rights, private media, activity records, revision protection and a paired cold restore | Restored 13 table counts, the four browser workflow events and all 234 upload hashes into separate resources. This checks a local cold copy. Managed backups still need a hosted restore test. |
| Storefront | Inventory, search, pagination, availability reconciliation, product actions, legacy watch routing, customer pages and portal redirects | Six sampled product links and 13 simulated submission checks passed. No customer message, order, analytics event or actual stock hold was sent. |

## Issues corrected during review

- Long breadcrumbs pushed the account control off narrow CMS screens. The current record label now truncates inside the header. Publication status and timestamps wrap.
- The review notice covered article content. It now sits above the storefront header and scrolls away. The byline and date group wrap separately on narrow screens.
- The private preview used a wider title, omitted the drop cap and displayed a different gallery layout. It now matches the reader's title width, opening paragraph, image treatment, reading-time minimum and UTC publication date format.
- Password help now directs staff to an administrator. The contributor form omits the unavailable publication date override. Staff avatars no longer depend on Gravatar.
- Pages without their own title inherited a Journal title. They now use the original storefront default. The dashboard, SEO cards, action spacing and focus indicators were also adjusted.
- A timed-out public inventory shard caused a valid watch redirect to return 404 and the incomplete sitemap to return 503. The isolated reader now retries a failed shard once and keeps failed reads out of the cache. A genuinely incomplete sitemap still returns 503. Missing inventory cannot authorize an invoice.
- Lighthouse flagged low contrast on the footer copyright line. Matching the disclaimer's contrast removed the finding on the two tested pages.

## Final review build

The refreshed review site retained its own 11 published articles and 24 image placements. Its combined sitemap contained 4,815 unique URLs including 4,781 watches. A separate inventory shard timed out on the final run. The retry recovered and both storefront verifiers passed.

One Lighthouse 13.8.0 run per page and device on the final local reader gave the following lab results. The article was Creating Icons. All four runs completed without failed browser requests.

| Profile | Page | Performance | Accessibility | LCP | Blocking time | Layout shift |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Phone | Journal | 93 | 100 | 2.381 s | 237 ms | 0.0678 |
| Phone | Article | 98 | 100 | 2.251 s | 66 ms | 0.0031 |
| Desktop | Journal | 100 | 100 | 0.515 s | 4 ms | 0.0072 |
| Desktop | Article | 100 | 100 | 0.556 s | 0 ms | 0.0015 |

SEO scored 69 on all four checks. Crawlability was the only failed SEO audit, as intended for private review. Compare against the [earlier multi-run measurements](journal-optimization.md) on stable staging hardware, especially mobile Journal blocking time. An automated accessibility score does not replace manual assistive technology testing.

The existing review article “The Art of Collecting Rolex Watches” starts its body with an H6 after the page H1. Review the repeated heading in the editor before release. The existing content was left intact.

## Full review, 22 December 2026

This pass repeated every staff task in a browser and over HTTP, using a disposable PostgreSQL 16 database, Node.js 24.24.0 and storefront revision `3e641c4`. It started from a clean clone and also upgraded, rolled back and upgraded an existing database again. The second run of each import created nothing.

Problems found and corrected:

- A page left open could replace newer work without notice. Someone could edit, be taken over by a colleague who saved, then save their older copy. The CMS now refuses that save, explains why and leaves the text on the page to copy. Editing after your own unpublish no longer reports a conflict with another person.
- An address such as `www.example.org` was accepted in the link panel and then removed from the published page without notice. `/shop?q=a+b` was rewritten into an unusable address on save. The panel now explains a bad address, publishing names the link, and valid addresses are kept as written.
- An article could not be unpublished once an article it linked to or listed as related had been withdrawn. Newer rules on excerpts, reading times and links had the same effect on older articles. Those rules now apply when an article is published, never when it is withdrawn, archived or restored as a draft.
- A scheduled release could fail later because of a link to an unpublished article. The scheduling panel now refuses it and gives the reason.
- A publication date chosen east of Greenwich could appear a day early. The override now stores a day instead of a clock time.
- Icon buttons, list checkboxes and choice boxes had no names for screen readers or tooltips. The account page scrolled sideways on phones. The close button in the phone menu covered the logo. The automated accessibility findings fell from 145 to 5 across 21 staff screens.
- The watch listing block squeezed its labels beside the boxes, and the caption suggestion button had no styling. An unsupported file such as an SVG was described as damaged. New authors and topics did not fill in their own slug. Unnamed staff accounts appeared without a label in the activity history.

- In the review storefront, the price, similar watch, concierge and sell forms did nothing when a field was wrong. The forms library could not read the errors of the newer validation library. It is now a compatible version, and the commerce verifier checks for this.

An access review on 22 December 2026 tightened four rules:

- Editors can no longer filter or sort by the email addresses and roles of other staff.
- An editing lock now needs permission to edit that record, and only its holder can release it.
- Failed sign-ins get one message after the same delay.
- The measurements stored with a photograph always come from the file.

All 35 automated cases then passed with none skipped, and two of them cover these rules. The lock made by opening an edit page was checked separately against the running CMS.

Checked without further problems: access for each role and for visitors on every collection, account lockout and password rules, response headers, hostile text and uploads, the review flow, versions, bulk actions, featured articles, website images, search metadata, structured data, the sitemap, redirects and withdrawal. The 21 staff screens and the public Journal had no page-level overflow at six widths.

Known limits:

- Payload copies a button or watch listing into the article a moment after it changes. Saving within that moment leaves the change unsaved. The page shows it as unsaved and warns before closing.
- The notice that someone else is editing gives an account number, not a name, because editors cannot read other staff accounts.
- If one account signs in from several places in the same instant, only the last session stays open.
- Five automated accessibility findings remain in Payload's own tabs and image buttons.
- The browser checks used Chromium only.
- The Sold Archive page in the storefront links to the similar watch form without a watch. That form then cannot be sent and shows no message. The storefront needs to accept the request without a watch or show the reason. The storefront code was not changed here.

The shop was checked with the live inventory on the same day. The verifier found 4,977 watch addresses and 5,010 sitemap entries, and passed its product links and 15 simulated submissions. In the browser, 17 shop and company pages had no errors, missing photographs or page-level overflow at 390, 768 and 1440 pixels. Search, filters, sorting, further results, product photographs and every form worked. A watch chosen from the refreshed list in the CMS opened its live product page from the published article.

## Final pass, 23 December 2026

This pass installed the branch from GitHub into an empty database and compared it with the assignment section by section. All 274 text blocks in the ten original articles, with their headings, dates and addresses, matched the storefront source. The five older redirects still work.

Changes made:

- The watch list renews itself when staff search. It previously changed only when someone ran a command, so new watches were missing from the picker. The picker now also says when it is searching and when nothing matches.
- A photograph's page names the articles that use it and links to them. It previously gave a count. Contributors see the names of their own drafts only.
- The CMS no longer sends Payload's anonymous usage data.
- WebP originals are stored unchanged. Payload compressed them again on upload, on a copy and each time the focal point moved. The earlier correction covered JPEG and PNG only. The migrated AVIF originals were compared with the storefront files and all 32 matched.

All 37 automated cases passed with none skipped. The staff walkthroughs, the timed publication test and both storefront verifiers were repeated. The accessibility check still reports the five findings in Payload's own controls. The hosted checks below remain open.

## Coverage and limits

The responsive sweep covered 30 screens at 320, 360, 390, 768, 1024 and 1440 CSS pixels in Chromium. It checked page-level overflow and image failures, with screenshot inspection of key screens and separate interactive checks. No page-level horizontal overflow remained in that sweep. Long filenames and document names may use an ellipsis. The staff list retains its own horizontal scrolling area.

The automated cases passed with zero skips. Each review above gives its own count. The scheduling check, integration verifier and commerce verifier run separately. See [verification instructions](../README.md#verification) and [the storefront review](../README.md#isolated-storefront-review). Use disposable data for all write tests. A PostgreSQL client warning about overlapping queries appeared during the tests. Review it before a future driver upgrade.

## Release work

1. Confirm the architecture and costs with Engineering, consolidate the staff instructions into the final non-technical guide and submit the reviewed feature branch through a pull request.
2. Approve the hosted CMS and reader connection, persistent worker, PostgreSQL, secrets, staff recovery and private media storage. The review service currently uses loopback and local files. Confirm whether editorial uploads will use R2.
3. Follow the [staging handover](staging-handover.md). Demonstrate editing, publish and withdrawal, targeted Next.js and Cloudflare invalidation, delivery to approved test recipients, media access and backup recovery.
4. Complete physical device and cross-browser checks, validate public SEO settings and obtain Engineering approval. Keep staging excluded from indexing. Submit only the approved public sitemap in Search Console after release.

Local acceptance does not establish hosted performance, real-user Core Web Vitals, production security or Engineering sign-off.
