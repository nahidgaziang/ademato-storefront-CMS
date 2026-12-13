import type { Metadata } from "next"
import { publishedArticle, publishedSEO } from "../../../../seo/published"
import { Article } from "../../Article"

export const dynamic = "force-dynamic"
type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = await publishedArticle((await params).slug)
  const { copy, byline, modified, photo } = publishedSEO(doc)
  const social = {
    title: copy.socialTitle,
    description: copy.socialDescription,
    images: photo ? [photo] : [],
  }
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: copy.canonical },
    // Staff previews are always excluded, independently of the storefront directive.
    robots: { index: false, follow: false },
    authors: byline ? [{ name: byline }] : undefined,
    openGraph: {
      ...social,
      type: "article",
      siteName: "Ademato",
      url: copy.canonical,
      publishedTime: doc.publishedAt || undefined,
      modifiedTime: modified,
    },
    twitter: { ...social, card: photo ? "summary_large_image" : "summary" },
  }
}

export default async function Page({ params }: Props) {
  const doc = await publishedArticle((await params).slug)
  const { copy, json } = publishedSEO(doc)
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, "\\u003c") }}
      />
      <aside className="seo-notice">
        <a href="/preview/journal">Journal SEO</a> · Storefront directive ·{" "}
        {doc.noIndex ? "noindex, follow" : "index, follow"}
        <br />
        Canonical · {copy.canonical}
      </aside>
      <Article doc={doc} />
    </>
  )
}
