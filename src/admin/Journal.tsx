import Link from "next/link"
import type { PayloadRequest } from "payload"
import { scheduledArticles } from "../collections/workflow"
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
  const scheduled = await scheduledArticles(req, ids)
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
    if (!live.has(article.id)) return pending ? "Scheduled" : "Draft"
    const label = article._status === "draft" ? "Published · unpublished changes" : "Published"
    return pending ? label + " · scheduled" : label
  }
  return (
    <main className="journal">
      <header>
        <div>
          <span className="journal-label">Ademato Watches</span>
          <h1>{own ? "My drafts" : "Journal"}</h1>
        </div>
        <nav className="journal-actions" aria-label="Editorial tools">
          {!own && <Link href="/admin/globals/featured">Featured articles</Link>}
          {!own && <Link href="/admin/collections/placements">Website images</Link>}
          {!own && <Link href="/preview/journal">Journal SEO</Link>}
          <Link className="journal-create" href={path + "/create"}>
            New article <span aria-hidden="true">+</span>
          </Link>
        </nav>
      </header>
      <div className="journal-heading">
        <h2>Recent articles</h2>
        <Link href={path}>View all ({feed.totalDocs})</Link>
      </div>
      {feed.docs.length === 0 ? (
        <div className="journal-empty">
          <h3>{own ? "No drafts yet" : "No articles yet"}</h3>
          <p>Choose New article to start writing. You can save a draft at any time.</p>
        </div>
      ) : (
        <ul>
          {feed.docs.map((article) => (
            <li key={article.id} data-live={live.has(article.id)}>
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
