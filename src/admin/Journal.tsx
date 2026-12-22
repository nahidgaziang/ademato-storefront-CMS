import Link from "next/link"
import type { PayloadRequest } from "payload"
import { scheduledArticles } from "../collections/workflow"
import { reviewQueue } from "../collections/reviewStore"
import { reviewLabels } from "../review"
import "./journal.css"

export function Wordmark() {
  return (
    <div className="journal-brand">
      ADEMATO<span>EDITORIAL</span>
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

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export async function Dashboard({
  initPageResult: { req },
}: {
  initPageResult: { req: PayloadRequest }
}) {
  if (!req.user) return null
  const feed = await req.payload.find({
    collection: "posts",
    req,
    user: req.user,
    overrideAccess: false,
    draft: true,
    depth: 0,
    sort: "-updatedAt",
    limit: 8,
    select: { title: true, _status: true, updatedAt: true, archivedAt: true },
  })
  const path = "/admin/collections/posts"
  const own = req.user.role === "contributor"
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
  return (
    <main className="journal">
      <header>
        <div>
          <span className="journal-label">Ademato Editorial</span>
          <h1>{own ? "My drafts" : "Journal"}</h1>
        </div>
        <nav className="journal-actions" aria-label="Editorial tools">
          <Link href={path}>Articles</Link>
          <Link href="/admin/collections/media">Media library</Link>
          {!own && <Link href="/admin/globals/featured">Featured articles</Link>}
          {!own && <Link href="/admin/collections/placements">Website images</Link>}
          {!own && <Link href="/preview/journal">Journal SEO</Link>}
          {req.user.role === "administrator" && <Link href="/admin/collections/users">Users</Link>}
          <Link className="journal-create" href={path + "/create"}>
            New article <span aria-hidden="true">+</span>
          </Link>
        </nav>
      </header>
      {groups.map(
        ({ label, rows }) =>
          rows.length > 0 && (
            <section key={label} aria-label={label}>
              <div className="journal-heading">
                <h2>
                  {label} <span className="journal-count">{rows.length}</span>
                </h2>
              </div>
              <ul>
                {rows.map(({ id, title, state, at }) => (
                  <li key={id} data-review={state}>
                    <Link href={path + "/" + id}>
                      <strong>{title || "Untitled article"}</strong>
                      <span className="journal-status">
                        {scheduled.has(id) ? "Scheduled" : reviewLabels[state]}
                      </span>
                      <time dateTime={new Date(at).toISOString()}>
                        {dateFormat.format(new Date(at))} UTC
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
      )}
      <div className="journal-heading">
        <h2>{own ? "Other drafts" : "Recent articles"}</h2>
        <Link href={path}>View all ({feed.totalDocs})</Link>
      </div>
      {feed.docs.length === 0 ? (
        <div className="journal-empty">
          <h3>{own ? "No drafts yet" : "No articles yet"}</h3>
          <p>Choose New article to start writing. You can save a draft at any time.</p>
        </div>
      ) : (
        <ul>
          {!recent.length && <li>All recent articles are listed above.</li>}
          {recent.map((article) => (
            <li
              key={article.id}
              data-live={live.has(article.id)}
              data-review={states.get(article.id)}
            >
              <Link href={path + "/" + article.id}>
                <strong>{article.title || "Untitled article"}</strong>
                <span className="journal-status">{status(article)}</span>
                <time dateTime={article.updatedAt} title="Last updated in UTC">
                  {dateFormat.format(new Date(article.updatedAt))} UTC
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
