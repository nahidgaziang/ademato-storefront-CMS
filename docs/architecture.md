# Editorial architecture

**Scope** · CMS and isolated reader against storefront `3e641c4`. This describes the isolated implementation. Engineering approval, hosted staging and production cutover are pending.

The CMS owns editorial content and image choices. The storefront owns the page templates, navigation, watch inventory and commerce. An editor can publish to the running reader without a Git change, application build or restart. The original storefront still uses its own content.

## System boundary

```mermaid
flowchart LR
  Staff["Staff browser"] -->|"Session"| CMS["Next.js and Payload / port 3001"]
  CMS --> DB[("Editorial PostgreSQL")]
  CMS --> Files["Private uploads and variants"]
  Visitor["Review browser"] --> Reader["Isolated Next.js reader / port 3100"]
  Reader -->|"Published GET with read token"| CMS
  CMS -->|"POST revalidation with separate secret"| Reader
  Reader -->|"Read only"| Feed["Public inventory and photographs"]
  Reader --> Sim["Simulated commerce writes"]
  CMS -.->|"Dry run logs only"| Edge["Cloudflare purge by tag / pending staging"]
```

[Setup](../integration/setup.mjs) assembles a sibling snapshot from a trusted storefront checkout. The [route templates](../integration/templates.mjs), [component patch](../integration/storefront.patch) and [review app](../integration/review) live here. Generated files, deployment credentials and Git history stay outside this repository. Recheck the patch and repeat acceptance for a new storefront revision.

The review app reads public inventory and photos, simulates external writes and excludes production webhooks and sync workers. Its local commerce adapters, review notice and crawler policy are specific to evaluation. Engineering must integrate the editorial routes into the approved storefront build with its existing production service adapters. Preserve the original inventory cache and invalidation responsibilities.

## Data and ownership

The [CMS configuration](../src/payload.config.ts) uses Payload 3, Next.js 16, React 19, Lexical, Sharp and the PostgreSQL adapter. The tested environment uses Node.js 24.24.0 and PostgreSQL 17. [Package versions](../package.json) and the lockfile define the application build. Schema changes run through [versioned migrations](../src/migrations/index.ts) with automatic schema updates disabled.

The [reader package](../integration/reader/package.json) and [reader lockfile](../integration/reader/package-lock.json) travel with the integration. Setup installs neither packages nor services. It copies those manifests into the generated snapshot for `npm ci`. When upgrading the storefront revision, review changes to its required dependencies, the snapshot transforms and both lockfiles together.

The CMS pins patched transitive dependencies for the Lexical server DOM, Monaco sanitizer and migration tooling. The PostgreSQL adapter uses pg 8.23.1 with query pipelining for operations sharing a transaction. Review each override when upgrading Payload. The [verification plan](testing.md) covers dependency checks, migrations and application behavior.

| Record | Relationships and behavior |
| --- | --- |
| [Users](../src/collections/users.ts) and [activity](../src/collections/activity.ts) | A staff identity has one role. Activity records keep the actor, action, time and record identity independently of the source record. Versions retain the article wording. |
| [Articles](../src/collections/posts.ts) | A published story has a public author, category and matching subcategory. It can reference a cover, inline images, gallery, social image and up to two related articles. The creator is a separate staff identity. Up to 50 versions are retained. |
| [Bylines and topics](../src/collections/journal.ts) | Shared records supply names and topic navigation. Articles and top-level categories share an address space. [Topic paths](../src/collections/topicPaths.ts) preserve previous parent and child addresses. |
| [Search fields and article addresses](../src/collections/seo.ts) | Publication records the current slug. Earlier published addresses point to the same record. Permanent deletion releases the article addresses. Focus phrases remain editorial guidance. |
| [Featured articles](../src/collections/curation.ts) | The lead and menu can each point to a published story. Saving the selection takes effect immediately. An empty or withdrawn choice falls back to the newest publication. |
| [Media](../src/collections/media.ts) and [placements](../src/collections/placements.ts) | A library file can have several uses. Each named placement has a primary image and optional phone override, with up to 20 versions. Current and retained references protect files against deletion. |
| Jobs and [cache revisions](../src/cache/publication.ts) | Scheduled status changes and downstream invalidation are separate queues. A committed revision identifies the latest public data for a cache tag. |

## Access and editorial workflow

The [staff request handler](../src/proxy.ts) assigns a fresh script nonce to each admin and preview request. Both the request seen by Next.js and the browser response carry the same policy. Staff pages must remain dynamic and private. Development permits the local refresh connection and script evaluation. The compiled CMS uses nonce-authorized bootstrap scripts and same-origin scripts. The reader retains its own policy for the combination of static and dynamic pages. Both applications deny framing and set `nosniff`.

- The first administrator is provisioned by a private command on an empty user table. Administrators manage accounts, resets and activity history. Registration and password reset by email are disabled. The configured CMS origin controls CORS and CSRF origins. HTTPS enables secure cookies. Sessions use SameSite Lax and an eight-hour token lifetime. Five failed logins trigger a 15-minute lock. Every failed login gets the same message after one second. Only administrators can read, filter or sort by another person's email address or role.
- Contributors work on their own never-published drafts. Scheduled drafts are locked against contributor edits. Editors and administrators can publish, withdraw, curate and manage the library. Collection access and server hooks enforce the rules. The notice that a record is in use follows them too. Only someone who can edit a record can [hold or take over its lock](../src/collections/locks.ts). GraphQL is disabled and the generic jobs API denies client operations.
- The [workflow](../src/collections/workflow.ts) keeps draft revisions separate from published content. Staff preview reads the latest saved version subject to access checks. A scheduled change uses the latest saved revision when it runs. Archive cancels pending events. Restore returns a draft without reinstating the schedule.
- [Startup](../src/instrumentation.ts) enables the Payload scheduler in the running Node.js service. It checks every 15 seconds for up to ten jobs. An offline worker delays publication. Check pending jobs before restoring a database or switching workers.

## Publication and cache delivery

1. Audited writes compare published dependencies before and after a change in the same database transaction. Related cards, old and new paths, topic lists, menu, sitemap and affected image locations can each change independently. Draft-only edits leave the published representation in place.
2. The [reader](../integration/review/app/content.ts) gets an uncached revision map once per render. Successful published JSON uses a revision-specific Next.js cache key with 120-second revalidation. A failed revision lookup triggers a direct read. Preview, error, redirect and image responses bypass that JSON cache.
3. The [worker](../src/cache/worker.ts) polls committed changes every two seconds when configured. It leases up to 25 tags for 30 seconds. [Delivery](../src/cache/delivery.ts) requires HTTP 204 from the [reader callback](../integration/review/app/api/revalidate/route.ts) before processing edge tags. Failed batches retry after 2 to 256 seconds. An acknowledgement applies only to its leased revision.
4. [Tag mapping](../src/cache/policy.ts) scopes changes to owners. For example, `cms-slot-home-hero` affects the homepage and its image variants. Header menu and category changes can affect many pages. The aggregate `cms-featured` and `cms-placements` tags stay in Next.js. Cloudflare dry runs log and acknowledge edge tags without purging anything.

The [API contract](../README.md#published-content-api) describes the published endpoints. Server credentials travel in separate bearer headers for reading and revalidating. No staff cookie is needed by the reader. The current connections require HTTP on `127.0.0.1` with explicit ports. Changing the CMS browser origin alone cannot enable a distributed deployment.

## Images and discovery

Sharp processes staff JPEG, PNG and WebP files. Trusted imports also accept the source AVIF files. Originals and derivatives live under private `uploads/`. Public inventory R2 access does not provide editorial storage. The reader requests versioned images through `/editorial-media/` and rechecks that the published owner still uses the image. The [variant cache](../integration/review/runtime/image-variants.ts) holds at most 128 results and 12 MiB per process, with up to four concurrent transforms.

The [24 locations](../src/placementCatalog.ts) cover 3 homepage, 11 About and Team, 2 Journal, 2 Wholesale, 3 banner and 3 editorial page images. None of them uses the suggested 1200×1500 portrait size. The storefront's 4:5 frames show inventory photographs, and team photographs sit in square frames. Below 768 pixels, a configured phone image takes priority. Local originals provide fallbacks. Journal promotions can follow article covers. The Journal reports unavailable content if the CMS cannot be reached.

[Discovery](../integration/review/runtime/discovery.ts) distinguishes review and public metadata explicitly. Review remains excluded from indexing. Published metadata includes canonical, social, BlogPosting and BreadcrumbList data. Former published slugs redirect with HTTP 308 while the destination is live. Withdrawn articles return 404. The [combined sitemap](../integration/review/app/sitemap.xml/route.ts) includes storefront pages, visible inventory and eligible Journal URLs. Incomplete sources return 503 with a retry interval. See [sitemap limits and release steps](../README.md#storefront-integration).

## Migration and operational limits

Use the [staging handover](staging-handover.md) for ordered imports, service configuration and recovery. The import preserves original article dates, paths, cover references and featured choices. Source keys make repeat runs safe for matching content. Resolve any conflicting staff edits before retrying. Back up the database and media together.

Before scaling, measure the publication metadata scan per write, revision map per render, image processing memory and inventory access under expected traffic. Agree on the cache topology, worker ownership, backup targets and storage costs in the [Engineering checklist](engineering-review.md). The [local acceptance record](acceptance-qa.md) identifies the tested scope and outstanding hosted checks.

## Internal links

An internal link stores the article's ID. Drafts accept links to articles only. Publication also requires the target to be live. The delivery API resolves each ID to the current address, so a renamed target keeps working. Publication records include the target IDs, so renaming or withdrawing an article refreshes the pages that link to it. A withdrawn target leaves its text on the page without a link.

## Staff interface

`src/admin/theme.css` holds the palette, type, motion and dark theme. It overrides Payload's own styles, which sit in the `payload-default` cascade layer. `src/admin/Motion.tsx` holds the interactive parts. Motion follows the public site's timing and stops when the device asks for reduced motion. The interface uses the font packages already installed for the article preview, with no new dependency.
