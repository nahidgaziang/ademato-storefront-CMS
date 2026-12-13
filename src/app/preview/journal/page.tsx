import { staff, published } from "../../../seo/published"
import { resolveCopy } from "../../../seo/defaults"

export const dynamic = "force-dynamic"

export default async function JournalReview({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const { payload, user } = await staff()
  const page = Math.max(1, parseInt((await searchParams).page || "1", 10) || 1)
  const feed = await payload.find({
    collection: "posts",
    draft: false,
    depth: 0,
    user,
    overrideAccess: false,
    where: published,
    page,
    limit: 30,
    sort: "-updatedAt",
    select: {
      slug: true,
      title: true,
      seoTitle: true,
      metaDescription: true,
      excerpt: true,
      canonicalURL: true,
      noIndex: true,
    },
  })
  return (
    <>
      <nav>
        <a href="/admin">← Dashboard</a>
        <span>Private preview · Published articles</span>
      </nav>
      <main className="seo-list">
        <header>
          <div className="masthead">Ademato Editorial</div>
          <h1>Journal SEO</h1>
          <p>
            Review published articles before storefront integration. These previews stay private.
          </p>
          <a href="/preview/journal/sitemap.xml">View Journal sitemap XML</a>
          {" · "}
          <a href="/admin/collections/journal-paths">Published addresses</a>
        </header>
        {!feed.totalDocs && <p>No published articles yet.</p>}
        {feed.docs.map((doc) => {
          const copy = resolveCopy(doc)
          return (
            <section key={doc.id}>
              <div className="section">
                {doc.noIndex
                  ? "Noindex"
                  : copy.url === copy.canonical
                    ? "Sitemap eligible"
                    : "Alternate canonical"}
              </div>
              <h2>
                <a href={"/preview/journal/" + doc.slug}>{copy.title}</a>
              </h2>
              <p>{copy.description}</p>
              <small>
                {copy.canonical} · <a href={"/admin/collections/posts/" + doc.id}>Edit article</a>
              </small>
            </section>
          )
        })}
        {feed.hasPrevPage && <a href={"?page=" + feed.prevPage}>← Previous </a>}
        {feed.hasNextPage && <a href={"?page=" + feed.nextPage}>Next →</a>}
      </main>
    </>
  )
}
