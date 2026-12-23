# Ademato Editorial CMS

Ademato Editorial lets staff publish Journal articles, manage 24 website image placements and control search and social metadata. The CMS runs on Next.js, Payload and PostgreSQL. A separate storefront renders published content using the existing Ademato templates.

**Release status** · Isolated review. Publishing updates the connected reader without a rebuild. The original storefront and inventory sync remain independent. Hosted acceptance and production approval are pending.

## Documentation

| Audience | Start here |
| --- | --- |
| Editorial and marketing | [Staff guide](docs/staff-guide.md) for articles, photographs, search, scheduling and recovery |
| Developers | [Architecture and publication flow](docs/architecture.md) and [local setup](#local-setup) |
| Reviewers | [Local QA results and limits](docs/acceptance-qa.md) and [Engineering acceptance checklist](docs/engineering-review.md) |
| Platform and release owners | [Staging configuration, operations and rollback](docs/staging-handover.md) |
| Maintainers | [Change workflow](CONTRIBUTING.md), [test plan](docs/testing.md) and [security policy](SECURITY.md) |

## Repository layout

| Path | Purpose |
| --- | --- |
| [src](src) | Staff interface, editorial models, access controls, published API, cache delivery and migrations |
| [integration](integration) | Snapshot setup, storefront components, isolated routes and verification tools |
| [scripts](scripts) | Administrator setup, content migration and watch link indexing |
| [tests](tests) | Domain checks, HTTP workflows and scheduled publication verification |
| [docs](docs) | Staff training, technical decisions, QA evidence and release procedures |

For a first review, [start the CMS](#local-setup), [import the Journal](#import-the-existing-journal), [initialize website images](#initialize-website-images) and [connect the isolated storefront](#isolated-storefront-review). Use a separate installation for tests that change data.

## Local setup

Use Node.js 24.24.0, npm and a dedicated PostgreSQL database. PostgreSQL 17 is the tested version. Give the CMS role permission to create tables in its own database. Do not use a database superuser.

1. Run `npm ci`.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL` to the PostgreSQL connection string and `PAYLOAD_SECRET` to a private random value. Generate a secret with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Keep the same secret across restarts. Keep `CMS_ORIGIN` at `http://localhost:3001` for local use.
3. Run `npm run migrate` to apply the checked-in schema. Automatic schema changes are disabled.
4. Run `npm run create-admin` in a private terminal. Enter an email and store the generated password in a password manager. Run this command only on an empty user table. Browser registration is disabled. Staff passwords need at least 12 characters.
5. Run `npm run dev` and open [the dashboard](http://localhost:3001/admin). For a compiled local build, use `npm run build` and `npm start`.

## Isolated storefront review

The review app combines the published CMS with the public storefront templates. It reads current public inventory for arrivals, search, shop, sold archive, watch details and invoices. It needs network access to the public shop and R2 photographs. The CMS delivery credential stays on the server. **Use test details only.** Submission receipts, stock holds, photo uploads and conversion events are simulated locally.

1. Set `STOREFRONT_READ_TOKEN` and `CMS_REVALIDATION_SECRET` in the CMS's private `.env` to two independent 32-byte random lowercase hex values. Keep them separate from `PAYLOAD_SECRET`. Set `CMS_REVALIDATE_ORIGIN=http://127.0.0.1:3100` and `CMS_CF_MODE=dry-run`. Run `npm run migrate`, restart the CMS and repeat setup whenever the keys change.
2. From this CMS directory, run `node --env-file=.env integration/setup.mjs <storefront-path> <new-sibling-directory>`. Use a trusted, clean storefront checkout. The script copies tracked application files and assets without Git history, deployments or environment files. Windows skips the unused image with two vertical bars in its filename. The destination records the source revision. Running setup again against that revision refreshes the review files and server credential. Use a new directory for a different revision.
3. In the destination directory run `npm ci`, `npm run lint`, `npm run typecheck` and `npm run build`. Start the reader with `npm start`. Setup copies the [reader manifest and lockfile](integration/reader) and the shared ESLint configuration. Rerun setup and reinstall after dependency changes. Keep the generated environment files private.
4. Open [the homepage](http://127.0.0.1:3100/) or [the local Journal](http://127.0.0.1:3100/journal). Publish an article in the CMS and refresh the reader. A new draft must leave the published page unchanged. Archive it to withdraw the page. The reader verifies the current publication revisions before reusing cached JSON. If that check fails, it reads the published API directly.
5. With the Journal and website image catalog imported and both local servers running, return to the CMS directory and run `node --env-file=.env integration/verify.mjs`. This read-only check verifies the 24 catalog entries, published photographs, local fallbacks, articles, topic pages, metadata, combined sitemap and redirects. Open the desktop Editorial menu in a browser to check its featured photograph.

The setup command uses `integration/templates.mjs` to assemble the review routes and `integration/storefront.patch` to adapt the header and Journal components. It resolves the public image origin from a single shop result and saves it in the generated reader's private environment. Keep source changes here in the CMS repository. The sibling directory is generated and should never be committed. The reviewed storefront revision is `3e641c4`.

### Engineering review

Use the [staging handover](docs/staging-handover.md) for deployment preparation, acceptance and rollback.

1. From the CMS directory, run `node integration/verify-commerce.mjs <sibling-directory>` against a fresh local build. Add `--forms` to exercise the original submission handlers with synthetic inputs. Run once per fresh test session, since the storefront's rate limits still apply.
2. Try a model search, shop filters, sorting and Load more. Open available and sold products, then check the relevant invoice or sourcing link. Confirm the selected watch carries through to the invoice. Check both phone and desktop layouts.
3. Submit a test contact message and newsletter address. The reader logs an operation and a synthetic receipt. Expand **Local review** to see the last simulated conversion. Exercise the cookie preferences link in the footer. The local country endpoint simulates the US, the map is disabled and analytics scripts are excluded. External portal, social, mail and WhatsApp links still lead outside the review site.
4. Review `integration/review/tsconfig.json` and `runtime/local.ts` together. The app uses the original validators and handlers with local replacements for external writes. Product data comes from the public R2 reader with separate shard caches. There is no private Airtable fallback. The local photo route resizes share images using Sharp. Inventory invalidation, commerce webhooks and sync-worker endpoints are excluded.
5. Check product links from both Shop and Archive. The reader fetches details once per render and checks the matching record in the listing's cached SKU shard. A sale or reservation in either source blocks invoicing. A missing match, mismatched SKU or hidden record suppresses the detail. This can temporarily hide a newly listed product while the index refreshes. The commerce check samples up to three available watches and three sold watches and verifies their exact link targets.
6. At 360 and 390 pixels, check that the footer email field and Subscribe button fit without horizontal scrolling. In the CMS Articles list, scroll across the columns and confirm that the title stays visible while inspecting dates and status.

Do not deploy the review app as the production storefront. Staging still needs separate service configuration and an end-to-end test of real deliveries. Review pages are excluded from indexing. The [local sitemap](http://127.0.0.1:3100/sitemap.xml) combines the storefront, watch inventory and Journal using public canonical addresses. Social image URLs use the loopback reader. Set `REVIEW_ORIGIN` to its loopback HTTP origin if testing on a different port.

### Journal performance comparison

See the [mobile and desktop results](docs/journal-performance.md) for the measurements and follow-up work.
See the [responsive image comparison](docs/journal-optimization.md) for the follow-up benchmarks on the same CMS content.

The comparison uses the snapshot's original Journal templates and images alongside the CMS reader. Both use the same Next.js installation, local fonts, review CSS, noindex policy and simulated location. The reference build disables navigation prefetches in the header and footer because only Journal routes are mounted. The original Journal remains prerendered. The CMS reader renders published data on request. Use the comparison to investigate the complete page experience, including changes in content.

1. Prepare and start the isolated reader as above. In the CMS directory, run `node integration/prepare-baseline.mjs <sibling-directory>` once. It creates a new `journal-reference` directory in that snapshot and refuses to overwrite it.
2. In the sibling directory run `node node_modules/next/dist/bin/next build journal-reference --webpack`, then `node node_modules/next/dist/bin/next start journal-reference -H 127.0.0.1 -p 3114`.
3. Install the benchmark tool in a separate temporary directory using `npm install --prefix <tool-directory> --ignore-scripts --no-audit --no-fund lighthouse@13.8.0`. Use a local Chrome installation. Set `CHROME_PATH` to its executable if necessary.
4. Run `node integration/measure-journal.mjs <tool-directory>` from the CMS directory with ports 3001, 3100 and 3114 available to the running services. Leave the machine idle. The runner checks the site headers and page titles, then measures the Journal and Creating Icons in mobile and desktop profiles. It alternates the order across three rounds, launching a fresh browser for each measurement.
5. Use the printed temporary directory to inspect individual Lighthouse reports and `results.json`. Keep raw reports private. Compare median performance, SEO, first and largest contentful paint, total blocking time, layout shifts and transferred KiB. Timings are in milliseconds. Check warnings and request failures before accepting results. The planned crawlability failure should remain in local SEO scores.

To compare the same articles before and after a change, keep the previous isolated review build on port 3115, serve the current build on port 3100, and append `--previous` to the benchmark command. Point both review builds at the same local CMS.

### Published content API

Send server-side GET requests under `/api/storefront/` with `Authorization: Bearer <STOREFRONT_READ_TOKEN>`. The review server uses `http://127.0.0.1:3001` by default. Set `CMS_API_ORIGIN` only to a trusted loopback CMS for isolated testing. Never send the token to a browser or use a staff login for delivery.

| Path | Published data |
| --- | --- |
| `journal` | Newest-first cards. Optional `page`, `limit` (1–50), `category` and `subcategory` slug filters. |
| `journal?curated=1` | The first page includes the lead separately. All pages exclude it from the newest-first cards and include the editorial menu pick. Use without topic filters. |
| `journal/{slug}` | Article, formatted body, byline, gallery, SEO and ordered related cards. A former slug returns 308 with a storefront-relative location. Missing and withdrawn stories return 404. |
| `categories` | Topics represented by published stories. |
| `featured` | Lead card in `article`, editorial menu card in `menu` and lead selection mode in `selection` (manual or latest). Cards are null if nothing is published. |
| `placements` | Published primary images, optional phone overrides, focal coordinates and a flag indicating each slot’s original photograph. |
| `sitemap` | Self-canonical, indexable articles and their topic addresses with modification dates. |
| `revisions` | Server-only revision identifiers for published JSON. Always read uncached. |

Image references use `/editorial-media/{journal-or-placements}/{slug-or-slot}/{key}`. The review server forwards the final three segments to the authenticated API. Each read verifies that the published record still uses that file. Public asset delivery and live Cloudflare verification remain separate deployment steps.

### Editorial cache delivery

The CMS compares public dependencies inside the write transaction and records a revision for each changed tag in `editorial_cache`. This covers scheduled changes, both sides of slug moves, related cards, topic lists, the sitemap, featured selections and the 24 placement owners. The reader uses Next.js data caching for successful published JSON with a 120-second revalidation interval. Preview, images, redirects and errors bypass that cache. Review responses remain private and excluded from indexing.

The CMS polls every two seconds while `CMS_REVALIDATE_ORIGIN` is configured. It sends up to 25 tags to the reader's authenticated `POST /api/revalidate`, then delivers the matching edge tags. A 30-second lease recovers interrupted work. Failures retry with backoff up to 256 seconds. Check pending work with `SELECT tag, attempts, next_attempt FROM editorial_cache WHERE next_attempt IS NOT NULL ORDER BY next_attempt`. A newer revision supersedes an older delivery.

Local review logs the Cloudflare tag list and makes no Cloudflare requests. Use a separate staging zone for live verification. Confirm the zone supports [purge by tag](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-tags/), supply `CMS_CF_ZONE_ID` and a zone-scoped Cache Purge token in `CMS_CF_API_TOKEN` on the CMS only, and set `CMS_CF_MODE=live` there. Dry runs are acknowledged and will not replay. Test a fresh edit on staging with a cacheable public page and check an unrelated warm page. Never override private response headers on the review instance.

Before scaling, benchmark the per-write scans of public metadata and the per-render revision map against the expected catalog size. The worker expects a persistent CMS process and a loopback reader. Revisit delivery topology for distributed deployments.

## Staff workflow

| Role | Access |
| --- | --- |
| Administrator | All editor actions, rejection and reopening, account management and activity history. |
| Editor | Request changes, approve, edit drafts, publish, schedule, withdraw, delete and view revisions. |
| Contributor | Write, preview, submit and revise their own unpublished drafts. |

### Contributor review

1. Use **Save Draft**. Complete the required fields, including body text. Check the saved preview. Select **Review options** at the top of the saved draft to jump to the panel. Add an optional note and choose **Submit for review**.
2. Open **Pending review** on the editor or administrator dashboard. Check the saved article and the contributor’s note. **Request changes** requires feedback and unlocks the draft for revision. The writer can find the result under **Changes requested**, make changes, save and resubmit.
3. **Approve** locks the reviewed version and moves it to **Ready to publish**. An editor or administrator must still publish it or schedule its release. To revise the copy, request changes and repeat the review.
4. An administrator can **Reject** a pending or approved article. Give a reason and confirm. The writer can read the decision and history but cannot change or publish the rejected draft. Only an administrator can **Reopen for changes**, with a note. Requesting changes or rejecting an approval cancels pending releases.

Dashboard updates appear when staff return to or refresh the dashboard. There are no email alerts. The queues include active submissions beyond the eight recent articles. Filter the Articles list by **Review status** to find a specific decision. Once published, an article leaves the contributor’s workspace. Editors manage subsequent revisions. Staff-authored articles retain their direct publishing workflow.

Run `npm run migrate` before starting this release. The migration registers existing unpublished contributor drafts for review. Check any previously scheduled contributions before restarting the worker. The private review history follows the article through archive and restore. Permanent deletion removes the notes. The activity log retains decisions and actor IDs.

Use **New article** to write an article. You can save an incomplete draft. Before publishing, supply a title, unique lowercase slug, excerpt, article body, public author, category and matching subcategory. Changing the category clears the subcategory. Saving another draft preserves the published version. The editor keeps up to 50 revisions per article.

**Created by** records the staff account that created the article. **Author** is the public byline. **Published date** shows the public timestamp in UTC. It defaults to the first publication. Editors and administrators can set **Publication date override** to today or a past date for the byline, listing order and structured data. The picker stores midday UTC, so the day is the same for staff and readers in different time zones. It takes effect on publication. Clearing the override keeps the last published date. Use **Schedule publish** for future releases.

Administrators can open **Administration → Activity history** to review changes by staff name, role and account ID, action, time and record. Entries start when the migration is installed. They remain available after deletion of the source record. Staff cannot create, change or delete history entries through the API. To read the original wording of an article, open the article’s versions.

Changing a category or subcategory slug preserves the old URL, including the former paths of children. Old paths redirect directly to the latest address while the topic has published articles. Empty topics return 404. Previous addresses stay reserved.

Editors and administrators manage **Authors**, **Categories** and **Subcategories** under **Journal**. Contributors can select existing entries. Remove references from articles and check retained revisions before deleting an entry or moving a subcategory. Article and category slugs share the same URL space.

The Journal migration adds the Ademato Editorial byline, three categories and nine subcategories. It leaves existing articles and their revisions unchanged. Choose the new fields on older articles before publishing another revision.

Automatic password reset email is disabled during evaluation. Keep an administrator account accessible. Keep the service on loopback until a secure deployment and recovery process have been reviewed.

The dashboard shows **Published · unpublished changes** while an older version is still live. A schedule appears alongside the current publication state. Dashboard dates are UTC. A saved slug is reserved across published articles, latest drafts, categories and retired addresses. A draft can still be saved without a slug.

## Editorial selections and article blocks

Editors and administrators can open **Journal → Featured articles** to choose the Journal lead and editorial menu article independently. Saving updates the isolated reader immediately. An empty slot or a withdrawn pick uses the newest published story. The selected story appears in the desktop Editorial menu and mobile Editorial accordion.

In an article, editors and administrators can select up to two other published stories under **Related articles**. Publish the revision to apply the new order. An empty list uses the two newest other stories. Withdrawn selections are omitted from delivery. Replace or clear them before republishing.

Type `/` on an empty line in the article body and choose a block.

- **Table** uses Payload's experimental table editor. Check headers, merged cells and scrolling on a narrow screen in preview.
- **Call to action** accepts button text and a storefront path such as `/shop` or a full HTTPS address.
- **Watch listing** accepts an Ademato listing URL or a path under `/watches/`. Search by model, reference or SKU when the listing URL includes those terms.

The CMS builds the watch list from the public sitemap on the first search and renews it when a search finds it more than an hour old. The ignored `watch-links.json` file contains paths only. If the public site cannot be reached, search keeps the saved list and tries again after five minutes. `npm run refresh:watch-links` renews it at once. Verify the destination and availability before publishing. Pasting a listing URL also works without the list.

## Import the existing Journal

For initial staging setup, provision a separate database, media directory, administrator and secrets. Never copy a local review database to staging. Follow the Journal import instructions below using **`npm run seed:staging`** in place of `npm run import:journal`. The staging command first checks the source paths and slugs of existing articles and drafts against the ten originals, and stops if it detects unrelated records. Run it once in dry-run mode before enabling `JOURNAL_APPLY=1`. Use the normal placement import afterwards.

Run this one-time migration from the CMS directory in an isolated environment. Use a trusted checkout of the original storefront. The command loads its TypeScript Journal modules and Next.js redirect configuration. It needs access to the original AVIF files under `public/optimized`. It never writes to the storefront.

1. Run `npm run migrate`. Back up PostgreSQL and `uploads/` before importing.
2. Set `JOURNAL_STOREFRONT` to the absolute path of the storefront checkout and `JOURNAL_ADMIN_EMAIL` to the local administrator responsible for the import.
3. Leave `JOURNAL_APPLY` unset and run `npm run import:journal`. Review the dry run. It checks the original ten articles and cover paths, the featured article, the seeded byline and taxonomy, and the five permanent redirects to `/journal`.
4. Set `JOURNAL_APPLY=1` in the command environment and run `npm run import:journal`. The import creates published records in the selected CMS database with the original dates at midnight UTC. It reuses matching covers from the website media import. The first import initializes the lead from the first source article and the menu pick from the storefront's featured article. Subsequent imports preserve saved choices. The public site continues to use its existing content.
5. Repeat the command. Expect 10 matched, 0 created and 0 uploaded. Clear `JOURNAL_APPLY`. Check the private previews, including the Q4 article and featured article, against the storefront.

The original article and image paths are immutable import keys. The importer reuses exact matches and stops for review if staff edits, a conflicting slug or a changed original would cause a mismatch. After an interrupted run, correct the reported problem and repeat the command. Completed records are retained. For a full rollback, restore the database and upload directory together from the same backup.

Only the local import commands can bring in the original AVIF files and historical publication dates. Standard staff upload formats and automatic publication timestamps remain unchanged.

## Website images

Editors and administrators can open **Website images** on the dashboard or under **Website**. Search by location or filter by section. The gallery shows the latest saved selection, including pending changes.

| Section | Locations |
| --- | --- |
| Homepage | Main banner, dealer network, The Ademato Standard |
| Journal | Lead feature and desktop editorial menu |
| About and Team | What sets us apart, four journey photographs and six portraits |
| Wholesale | Showcase and trade portal |
| Banners | Shop, Archive and Contact |
| Editorial pages | Authenticity, Careers and Press |

1. Open a location. Review the source dimensions and the **Published** photograph. Fluid banners use representative desktop and phone frames. The editorial menu is desktop-only.
2. Under **Primary photograph**, remove the selection and choose an existing library photograph or upload a new one. This changes only this location. Add a **Mobile override** for a different phone composition. Clearing the override restores the shared primary image.
3. Switch between **Selection** and **Published** to check the crop. Check any resolution warnings. The preview uses the library focal point. The original Wholesale showcase retains its distinct desktop and phone positions.
4. **Save Draft** preserves the current published selection. **Publish changes** updates this CMS. Use **Revert to published** to discard pending edits or **Versions** to recover an older selection. Each location retains up to 20 versions.

Files used by a website image or retained version cannot be deleted, overwritten or destructively cropped in place. Prepare a separate image for a different crop. Selecting a replacement changes the filename in the preview URL. Media metadata changes are shared across uses.

### Verify website photographs

Refresh the page after publishing. A draft leaves the previous publication in place. Below 768 CSS pixels a phone override replaces the primary image, including its focal point and alternative text. The Shop background stays decorative. A failed phone image retries the primary. A missing placement or unavailable image falls back to the original AVIF in the isolated snapshot. Removing a placement therefore restores its original photograph. The original Wholesale showcase uses its responsive storefront crops. Replacements use the selected image’s focal point.

The Journal lead and desktop menu normally follow their featured stories. Publishing a separate website photograph overrides the promotional image without changing the article cover, title or destination. Re-select the original catalog photograph to resume following the story, and clear any mobile override. An unavailable Journal promotion falls back to the published article cover when possible. If the CMS is offline, the Journal shows its unavailable state and the other nine pages use local photographs.

| Page | Placements |
| --- | --- |
| [Home](http://127.0.0.1:3100/) | Banner, network and standard |
| [About](http://127.0.0.1:3100/about) | Four journey photographs, six portraits and the difference section |
| [Wholesale](http://127.0.0.1:3100/wholesale) | Showcase and portal |
| [Journal](http://127.0.0.1:3100/journal) | Lead and desktop Editorial menu |
| [Shop](http://127.0.0.1:3100/shop), [Archive](http://127.0.0.1:3100/archive), [Contact](http://127.0.0.1:3100/contact) | One banner each |
| [Authenticity](http://127.0.0.1:3100/authenticity), [Careers](http://127.0.0.1:3100/careers), [Press](http://127.0.0.1:3100/press) | One editorial photograph each |

### Initialize website images

Run the migrations. Set `JOURNAL_STOREFRONT` to the absolute storefront checkout and `JOURNAL_ADMIN_EMAIL` to an existing administrator. Run `npm run import:placements` with `PLACEMENTS_APPLY` unset to inspect the plan. Set `PLACEMENTS_APPLY=1` and run it again to create missing locations and their published starting photographs. Clear the variable afterwards.

The command copies the approved AVIF originals into private storage, checks their bytes and reuses identical Journal assets by source path. It skips existing locations, including drafts and withdrawn items. A repeat run should retain 24 locations and create no new records. The static storefront and inventory sync stay unchanged. The Journal lead and menu start with the current storefront photographs. Changing a placement does not change an article cover or its link.

## Preview and publishing

- Select **Save Draft**, then **Preview saved article** in the article sidebar. On a narrow screen the sidebar appears below the body. The preview opens the latest saved revision in a new tab. Save your changes and refresh that tab to review another revision. Only staff who can read the article can open its preview.
- **Duplicate** creates an independent draft with a new slug, creator and revision history. It shares the original image records. Check the new title and slug before publishing.
- Editors and administrators can use the arrow beside **Publish changes** on a saved article to open **Schedule publish**. Choose **Published** to publish or **Draft** to withdraw. Check the date, time and time zone before saving. The drawer starts on New York time (`admin.timezones` in `src/payload.config.ts`). Review or remove upcoming events in the same drawer.
- The queue uses the latest saved revision when the event runs. Contributors cannot change scheduled drafts. Editors should recheck the preview after editing a scheduled article. The scheduling account must still have permission when the job runs.
- **Archive** withdraws an article and cancels scheduled changes. The dashboard marks it as archived. In **Articles**, filter by **Archived** to find it. **Restore draft** returns it to editing without publishing it or reinstating old schedules.

The local Next.js server starts the Payload queue on startup and checks for due events every 15 seconds. Keep the CMS and PostgreSQL running for timely publication. Overdue events are processed after restart. Check the server logs for failed jobs. A production deployment needs a persistent worker or a separate scheduled runner. Publications appear in the connected isolated reader.

## Search and social sharing

For a captioned photograph, review the suggested description in the media editor or social preview. The suggestion uses the first caption sentence and removes common credit and introductory phrases. Select it to fill the editable field, check it against the photograph and save. Suggestions never overwrite descriptions automatically.

1. Open an article and expand **Search and social sharing (SEO)**. The search and social previews respond to edits before saving. The title, excerpt and cover supply defaults. You can override the SEO title, meta description, social copy, photograph and alternative text independently. Check the 1200 × 630 crop.
2. Add a focus phrase and optional comma-separated secondary phrases. The review checks length, headings, image descriptions, word use and internal links. Suggestions use local article text. The checks are editorial guidance and carry no ranking guarantee. Keywords stay in the CMS.
3. Review the suggested slug before applying it. Saving checks for conflicts with articles, categories and reserved addresses. Leave the canonical URL empty to follow the slug, or specify a preferred article under `https://www.adematowatches.com/journal/`. **Exclude from search results and the sitemap** sets the intended storefront directive to `noindex, follow`. It does not restrict access to an article.
4. Save a draft to keep the previous publication unchanged. After publishing, editors and administrators can open **Journal SEO** at `/preview/journal` to inspect the published title, canonical, sharing metadata and structured data. **Published addresses** records current and former slugs. After a rename, previous published addresses redirect directly to the current article with HTTP 308. Unpublished and archived articles return 404. Permanently deleting an article releases its addresses.

The schema migration registers current article addresses and unambiguous previous slugs found in retained publications. Review those records before integration. Published previews contain BlogPosting and BreadcrumbList JSON-LD. All preview URLs and social images require staff authentication. Preview pages always exclude crawlers, regardless of the intended storefront setting.

The private `/preview/journal/sitemap.xml` reads published data on request. It lists self-canonical, indexable articles and their populated categories and subcategories, splitting into parts above 40,000 URLs. Draft changes, archived articles, redirects and alternate canonicals are excluded.

### Storefront integration

The isolated build adapts the snapshot's `src/app/sitemap.ts` into a helper and serves a single `/sitemap.xml` route. The helper preserves static paths, product slugs and the hidden-watch filter. The route merges the published CMS directory on each request using the current `cms-sitemap` revision. Dates come from the source records. Static routes with no known modification date omit `lastmod`. An unavailable directory or incomplete inventory returns HTTP 503 with a 60-second retry interval. The current inventory feed publishes all eleven shards, including an empty fallback shard.

The map stays flat until adding a row would exceed 50,000 URLs or 50 MiB uncompressed. Then the root lists numbered `/sitemap.xml?part=1` files. The CMS watch picker reads either format. Run `node --test tests/discovery.test.mjs` to check both boundaries, invalid input, public metadata and importer behavior. The deployment workflow currently extracts URLs from the root only. Before crossing either limit, Engineering must update the purge step to follow the parts and verify that the edge cache distinguishes their query strings.

For the storefront handover, keep only one route for `/sitemap.xml`. Move the existing sitemap generator out of the Next.js route tree when adopting the combined route. Keep review and staging blocked from indexing. On the approved public storefront only, use `discovery("public")` from `integration/review/runtime/discovery.ts` with the existing robots rules. It uses the canonical www host, honors article indexing preferences and points to published, versioned images. Confirm those paths return the correct image anonymously and that private assets remain inaccessible. Check the public robots file, sitemap, canonical links, redirects, JSON-LD and response headers with Engineering before submitting the public sitemap in Search Console. Never submit a review or staging URL.

## Working with photographs

1. Open **Journal → Media library**. Editors and administrators can drag in still JPEG, PNG and WebP photographs. Each upload must be at most 12 MiB, 40 megapixels and 12,000 pixels on either side. Contributors can choose existing images.
2. Add descriptive **Alternative text** and, where appropriate, a caption and photo credit. Save the image. Search by filename, alternative text, caption or credit. Use the filters to narrow the results.
3. Open **Preview Sizes** to review crops. Set the focal point over the main detail of the watch. Use a separate copy for a destructive crop if you need to keep the uncropped source.
4. Select a **Cover image** in an article. Use **+ → Upload** in the text editor for an inline image. Use **Gallery** to arrange more photographs. The image fields are optional so existing articles can be edited without adding photographs.

The image detail screen shows article, revision and website usage. Where replacement is allowed, replacing a file keeps its library ID and changes the filename. That change affects all uses, including earlier revisions. Upload a separate record for a single article. Deletion is blocked while an article or retained revision references the image.

Uploaded originals are stored unchanged, including when the focal point moves. Only photographs with an EXIF rotation are saved again, upright, at quality 95. Cropping in the media editor also saves a new file. Sharp generates WebP previews (320 × 240), Journal thumbnails (1200 × 900), covers (1600 × 1200), editorial cards (1600 × 1067), desktop headers (1920 × 1080) and mobile headers (1080 × 1440). Inline AVIF images keep the original proportions within 1600 × 1600. Smaller sources may omit larger crops. Start with a photograph of at least 1920 × 1440 to cover every placement.

Local files live in `uploads/` outside the public directory. Only signed-in staff can download private library files. Back up that directory with PostgreSQL. The isolated reader serves images attached to published content. Editorial uploads leave the original storefront assets and inventory sync unchanged.

## Verification

Keep the test CMS in its own working directory with its own `uploads/` folder matching the test database. For timed jobs, use a migrated loopback database with a name ending in `_test`, imported articles, and the same test configuration as the running worker. Set `CMS_ORIGIN` and `CMS_TEST_ORIGIN` to that test server. Run `npm run payload -- run tests/schedule.ts`. The check verifies the approval requirement, cancellation on rejection, scheduled publication and withdrawal, public delivery and staff history. It removes the temporary article and contributor afterwards.

Run `npm run lint`, `npm run typecheck` and `npm run build`. After changing the schema or registered components, run `npm run generate`. For a schema change, also run `npm run payload -- migrate:create descriptive_name`, review the SQL and test it against a disposable database.

For the HTTP tests, start a separate local instance using a migrated test database and its own administrator. Set these environment variables in the test terminal before running `npm test`.

- `CMS_TEST_ORIGIN` must be a loopback HTTP address with an explicit port.
- `CMS_TEST_ADMIN_EMAIL` and `CMS_TEST_ADMIN_PASSWORD` must belong to that test instance.
- Provide the same dedicated `CMS_REVALIDATION_SECRET` to the test CMS, reader and test terminal for the authenticated callback test.
- Set the same dedicated `STOREFRONT_READ_TOKEN` on the test CMS and in the test terminal to run the published delivery test. To check the rendered pages too, start the review reader on a separate port with this test token and `CMS_API_ORIGIN` pointing at the test CMS, then set `STOREFRONT_TEST_ORIGIN` in the test terminal to the reader's loopback URL.

`npm test` runs the files one after another because they share one administrator session. The tests use the starter Journal records and temporary staff accounts, bylines, generated photographs and articles. They check access, category matching, image processing, reference protection, private previews, duplication, archive recovery, publishing and revision history. Never use an operational database for tests.

Initialize website images in the disposable database to enable the placement test. It saves a mobile override, publishes a temporary replacement, checks deletion and replacement protection, then restores the original selection. Test versions remain in that database.

For a browser regression check, select The Market and Market Updates on a draft. Switch to Know Your Rolex and immediately open Subcategory. Only The Details, Model Guides and Reference Guides should appear. Select The Details and switch back just as quickly. Only the three Market topics should appear. Save a matching topic and reload to verify it persists.

To verify the queue, schedule a complete test draft a few minutes ahead and confirm it becomes published without an open browser. Schedule a withdrawal and verify it returns to draft. Repeat with a future event, archive the article, then restore it and check that the event is gone.
