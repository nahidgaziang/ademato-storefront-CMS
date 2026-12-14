import type { Metadata } from "next"
import type { Story } from "./content"
import { type Category, type Topic, categoryHref, subcategoryHref, site } from "./catalog"

export function sectionMetadata(category: Category, page: number, sub?: Topic): Metadata {
  const title = (sub ? sub.name + " — " : "") + category.name + " | Ademato Journal"
  const description = sub
    ? sub.name + " from the Ademato Journal's " + category.name + " series."
    : (category.tagline ?? undefined)
  const url =
    site +
    (sub ? subcategoryHref(category, sub) : categoryHref(category)) +
    (page > 1 ? "?page=" + page : "")
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Ademato", type: "website" },
  }
}

function photo(post: Story) {
  const img = post.seo.socialImage
  if (!img) return undefined
  const origin = process.env.REVIEW_ORIGIN || "http://127.0.0.1:3100"
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin)) throw Error("Invalid review origin")
  return { url: origin + img.src, alt: img.alt, width: img.width, height: img.height }
}

export function articleMetadata(post: Story): Metadata {
  const { seo } = post
  const image = photo(post)
  const social = {
    title: seo.socialTitle,
    description: seo.socialDescription,
    images: image ? [image] : [],
  }
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: seo.canonical },
    // Review is always private, including articles intended for indexing.
    robots: { index: false, follow: false },
    openGraph: {
      ...social,
      type: "article",
      siteName: "Ademato",
      url: seo.canonical,
      publishedTime: post.publishedAt,
      modifiedTime: post.modifiedAt,
    },
    twitter: { ...social, card: "summary_large_image" },
  }
}

export function StructuredData({ post }: { post: Story }) {
  const { category, subcategory, seo, author } = post
  const crumbs = [
    { name: "Home", item: site + "/" },
    { name: "Journal", item: site + "/journal" },
  ]
  if (category) {
    crumbs.push({ name: category.name, item: site + categoryHref(category) })
    if (subcategory)
      crumbs.push({ name: subcategory.name, item: site + subcategoryHref(category, subcategory) })
  }
  crumbs.push({ name: post.title, item: seo.url })
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: post.title,
        description: seo.description,
        mainEntityOfPage: seo.canonical,
        url: seo.url,
        datePublished: post.publishedAt,
        dateModified: post.modifiedAt,
        author: author
          ? { "@type": author === "Ademato Editorial" ? "Organization" : "Person", name: author }
          : undefined,
        publisher: { "@type": "Organization", name: "Ademato", url: site },
        image: photo(post)?.url,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((crumb, i) => ({
          "@type": "ListItem",
          position: i + 1,
          ...crumb,
        })),
      },
    ],
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }}
    />
  )
}
