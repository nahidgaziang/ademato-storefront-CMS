import Link from "next/link"
import type { CSSProperties } from "react"
import type { PayloadRequest, Where } from "payload"
import { liveArticles } from "../collections/curation"
import { relationshipID } from "../collections/journal"
import { scheduledArticles } from "../collections/workflow"
import { reviewQueue } from "../collections/reviewStore"
import { reviewLabels, type ReviewState } from "../review"
import type { Media } from "../payload-types"
import { CountUp, LocalDate, Reveal } from "./Motion"
import "./journal.css"

const articles = "/admin/collections/posts"

export function Wordmark() {
  return (
    <div className="journal-brand">
      <span className="ademato-logo" role="img" aria-label="Ademato Watches" />
      <span className="journal-label">Editorial</span>
    </div>
  )
}

export function Monogram() {
  return (
    <span className="journal-monogram" aria-label="Ademato">
      A
    </span>
  )
}

export function NavBrand() {
  return (
    <div className="nav-brand">
      <Link href="/admin" aria-label="Ademato Editorial dashboard">
        <span className="ademato-logo" aria-hidden="true" />
      </Link>
      <Link className="nav-home" href="/admin">
        Dashboard
      </Link>
    </div>
  )
}

export function SignInScene() {
  return (
    <div className="sign-in-scene">
      <div className="sign-in-photo" />
      <div className="sign-in-copy">
        <span className="journal-label">The Ademato Journal</span>
        <p>Field notes on collecting</p>
      </div>
    </div>
  )
}

function photograph(value: unknown, size: "thumbnail" | "desktopHero") {
  if (!value || typeof value !== "object") return null
  const media = value as Media
  const filename = media.sizes?.[size]?.filename || media.filename
  if (!filename) return null
  const version = "?v=" + encodeURIComponent(media.updatedAt)
  return {
    src: "/api/media/file/" + encodeURIComponent(filename) + version,
    position: (media.focalX ?? 50) + "% " + (media.focalY ?? 50) + "%",
  }
}

// The article readers see first: the chosen lead, or the newest one.
async function frontPage(req: PayloadRequest) {
  const { lead } = await req.payload.findGlobal({ slug: "featured", req, depth: 0 })
  const id = relationshipID(lead)
  const find = async (where: Where) =>
    (
      await req.payload.find({
        collection: "posts",
        req,
        overrideAccess: false,
        draft: false,
        depth: 1,
        limit: 1,
        sort: "-publishedAt",
        select: { title: true, slug: true, coverImage: true },
        where,
      })
    ).docs[0]
  const chosen = id && (await find({ and: [liveArticles, { id: { equals: id } }] }))
  return chosen || (await find(liveArticles))
}

export async function Dashboard({
  initPageResult: { req },
}: {
  initPageResult: { req: PayloadRequest }
}) {
  if (!req.user) return null
  const own = req.user.role === "contributor"
  const feed = await req.payload.find({
    collection: "posts",
    req,
    user: req.user,
    overrideAccess: false,
    draft: true,
    depth: 1,
    sort: "-updatedAt",
    limit: 8,
    select: {
      title: true,
      _status: true,
      updatedAt: true,
      archivedAt: true,
      category: true,
      coverImage: true,
    },
  })
  // Count with the same access rules as the article list.
  const count = async (draft: boolean, where: Where) =>
    (
      await req.payload.find({
        collection: "posts",
        req,
        overrideAccess: false,
        draft,
        depth: 0,
        limit: 1,
        select: { title: true },
        where,
      })
    ).totalDocs
  const ids = feed.docs.map(({ id }) => id)
  const reviews = await reviewQueue(req, ids)
  const queue = reviews.filter(({ state }) => own || state === "submitted" || state === "approved")
  const states = new Map(reviews.map((item) => [item.id, item.state]))
  const scheduled = await scheduledArticles(req, [
    ...new Set([...ids, ...queue.map(({ id }) => id)]),
  ])
  const groups = own
    ? [
        { label: "Changes requested", rows: queue.filter((r) => r.state === "changes") },
        { label: "My submissions", rows: queue.filter((r) => r.state !== "changes") },
      ]
    : [
        { label: "Pending review", rows: queue.filter((r) => r.state === "submitted") },
        {
          label: "Ready to publish",
          rows: queue.filter((r) => r.state === "approved" && !scheduled.has(r.id)),
        },
        {
          label: "Scheduled",
          rows: queue.filter((r) => r.state === "approved" && scheduled.has(r.id)),
        },
      ]
  const queued = new Set(queue.map(({ id }) => id))
  const recent = feed.docs.filter(({ id }) => !queued.has(id))
  // First publication is retained after withdrawal, so check the current live rows.
  const live = new Set<number>()
  if (!own && ids.length) {
    const published = await req.payload.find({
      collection: "posts",
      req,
      overrideAccess: false,
      draft: false,
      depth: 0,
      pagination: false,
      select: { _status: true },
      where: { id: { in: ids }, _status: { equals: "published" } },
    })
    for (const doc of published.docs) live.add(doc.id)
  }
  function status(article: (typeof feed.docs)[number]) {
    if (article.archivedAt) return "Archived"
    const pending = scheduled.has(article.id)
    const state = states.get(article.id)
    if (state && !pending) return reviewLabels[state]
    if (!live.has(article.id)) return pending ? "Scheduled" : "Draft"
    const label = article._status === "draft" ? "Published · unpublished changes" : "Published"
    return pending ? label + " · scheduled" : label
  }
  const lead = own ? null : await frontPage(req)
  const cover = photograph(lead?.coverImage, "desktopHero")
  const name = req.user.name?.trim().split(/\s+/)[0]
  const drafts = await count(true, {
    _status: { equals: "draft" },
    archivedAt: { exists: false },
  })
  const review = (label: string, state: ReviewState) => ({
    label,
    value: queue.filter((row) => row.state === state).length,
    href: articles + "?review=" + state,
  })
  const figures = own
    ? [
        { label: "My drafts", value: drafts, href: articles },
        review("In review", "submitted"),
        review("Changes requested", "changes"),
        review("Approved", "approved"),
      ]
    : [
        {
          label: "Live articles",
          value: await count(false, liveArticles),
          href: "/preview/journal",
        },
        review("Pending review", "submitted"),
        review("Approved", "approved"),
        {
          label: "Drafts and edits",
          value: drafts,
          href: articles + "?where[or][0][and][0][_status][equals]=draft",
        },
      ]
  const tools = [
    ["Media library", "Photographs, alternative text and credits.", "/admin/collections/media"],
    ...(own
      ? []
      : [
          ["Featured articles", "The Journal lead and the menu story.", "/admin/globals/featured"],
          [
            "Website images",
            "Photographs across the storefront.",
            "/admin/collections/placements",
          ],
          ["Journal SEO", "Search titles, descriptions and the sitemap.", "/preview/journal"],
        ]),
    ...(req.user.role === "administrator"
      ? [["Users", "Staff accounts and roles.", "/admin/collections/users"]]
      : []),
  ]
  return (
    <main className="journal">
      <header className="journal-hero">
        <div className="journal-hero-photo" aria-hidden="true">
          {cover && <img src={cover.src} alt="" style={{ objectPosition: cover.position }} />}
        </div>
        <div className="journal-hero-copy">
          <span className="journal-label">
            {name ? "Welcome back, " + name : "Ademato Editorial"}
          </span>
          <h1>{own ? "My drafts" : "Journal"}</h1>
          <p>
            {own
              ? "Write, preview and send your stories for review."
              : "Write, review and publish the stories behind the references."}
          </p>
          <nav className="journal-actions" aria-label="Start here">
            <Link className="journal-create" href={articles + "/create"}>
              New article
            </Link>
            <Link className="journal-more" href={articles}>
              All articles
            </Link>
          </nav>
        </div>
        {lead?.slug && (
          <a className="journal-lead" href={"/preview/journal/" + lead.slug}>
            <span className="journal-label">Leading the Journal</span>
            <strong>{lead.title}</strong>
          </a>
        )}
      </header>
      <nav className="journal-figures" aria-label="Articles at a glance">
        {figures.map(({ label, value, href }) => (
          <Link key={label} href={href}>
            <strong>
              <CountUp value={value} />
            </strong>
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {groups.map(
        ({ label, rows }) =>
          rows.length > 0 && (
            <Reveal key={label} label={label} className="journal-section">
              <div className="journal-heading">
                <h2>
                  {label} <span className="journal-count">{rows.length}</span>
                </h2>
              </div>
              <ul className="journal-queue">
                {rows.map(({ id, title, state, at }) => (
                  <li key={id} data-review={state}>
                    <Link href={articles + "/" + id}>
                      <strong>{title || "Untitled article"}</strong>
                      <span className="journal-status">
                        {scheduled.has(id) ? "Scheduled" : reviewLabels[state]}
                      </span>
                      <LocalDate value={new Date(at).toISOString()} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Reveal>
          )
      )}
      <section className="journal-section" aria-label={own ? "Other drafts" : "Recent articles"}>
        <div className="journal-heading">
          <h2>{own ? "Other drafts" : "Recent articles"}</h2>
          <Link className="journal-more" href={articles}>
            View all ({feed.totalDocs})
          </Link>
        </div>
        {feed.docs.length === 0 ? (
          <div className="journal-empty">
            <h3>{own ? "No drafts yet" : "No articles yet"}</h3>
            <p>Choose New article to start writing. You can save a draft at any time.</p>
          </div>
        ) : recent.length === 0 ? (
          <p className="journal-note">All recent articles are listed above.</p>
        ) : (
          <ul className="journal-cards">
            {recent.map((article, index) => {
              const photo = photograph(article.coverImage, "thumbnail")
              const { category } = article
              return (
                <li
                  key={article.id}
                  data-live={live.has(article.id)}
                  data-review={states.get(article.id)}
                  style={{ "--step": index } as CSSProperties}
                >
                  <Link href={articles + "/" + article.id}>
                    <span className="journal-card-photo" aria-hidden="true">
                      {photo ? (
                        <img
                          src={photo.src}
                          alt=""
                          loading="lazy"
                          style={{ objectPosition: photo.position }}
                        />
                      ) : (
                        <span className="ademato-logo" />
                      )}
                    </span>
                    <span className="journal-label">
                      {category && typeof category === "object" ? category.name : "No category yet"}
                    </span>
                    <strong>{article.title || "Untitled article"}</strong>
                    <span className="journal-card-details">
                      <span className="journal-status">{status(article)}</span>
                      <LocalDate value={article.updatedAt} />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <Reveal label="Editorial tools" className="journal-tools">
        {tools.map(([label, text, href]) => (
          <Link key={href} href={href}>
            <strong>{label}</strong>
            <span>{text}</span>
          </Link>
        ))}
      </Reveal>
    </main>
  )
}
