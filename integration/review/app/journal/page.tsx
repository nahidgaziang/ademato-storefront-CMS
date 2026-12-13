import Link from "next/link"
import { data, date, type Card } from "../content"

export const dynamic = "force-dynamic"
export default async function Journal({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const n = Number((await searchParams).page || 1)
  const page = Number.isSafeInteger(n) && n > 0 && n <= 100000 ? n : 1
  const result = await data<{ items: Card[]; totalPages: number }>("journal?page=" + page)
  return (
    <>
      <header className="mast">
        <p className="eyebrow">The Ademato Journal</p>
        <h1>Journal</h1>
        <p>
          Field notes on collecting — investment guides, house perspectives, and the stories behind
          the references we live with.
        </p>
      </header>
      {!result ? (
        <p role="alert">The Journal is temporarily unavailable. Refresh to try again.</p>
      ) : !result.items.length ? (
        <p>No published articles on this page.</p>
      ) : (
        result.items.map((post) => (
          <Link key={post.slug} className="story" href={"/journal/" + post.slug} prefetch={false}>
            {post.cover && (
              <img
                src={post.cover.src}
                alt={post.cover.alt}
                style={{ objectPosition: post.cover.focalX + "% " + post.cover.focalY + "%" }}
              />
            )}
            <div>
              <p className="eyebrow">{post.category?.name}</p>
              <h2>{post.title}</h2>
              <p>{post.excerpt}</p>
              <small>
                {date(post.publishedAt)} · {post.readingMinutes} min read
              </small>
              <span>Read the story →</span>
            </div>
          </Link>
        ))
      )}
      <div className="pages">
        {page > 1 && <a href={"?page=" + (page - 1)}>← Previous</a>}
        {result && result.totalPages > page && <a href={"?page=" + (page + 1)}>Next →</a>}
      </div>
    </>
  )
}
