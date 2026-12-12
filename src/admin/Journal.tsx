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
  const scheduled = await scheduledArticles(
    req,
    feed.docs.map(({ id }) => id)
  )
  return (
    <main className="journal">
      <header>
        <div>
          <span className="journal-label">Ademato Watches</span>
          <h1>{own ? "My drafts" : "Journal"}</h1>
        </div>
        <Link className="journal-create" href={path + "/create"}>
          New article <span aria-hidden="true">+</span>
        </Link>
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
            <li key={article.id}>
              <Link href={path + "/" + article.id}>
                <strong>{article.title || "Untitled article"}</strong>
                <span className="journal-status">
                  {article.archivedAt
                    ? "Archived"
                    : scheduled.has(article.id)
                      ? "Scheduled"
                      : article._status === "published"
                        ? "Published"
                        : "Draft"}
                </span>
                <time dateTime={article.updatedAt}>
                  {dateFormat.format(new Date(article.updatedAt))}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
