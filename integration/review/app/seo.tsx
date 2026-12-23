import type { Metadata } from "next"
import type { Story } from "./content"
import { storefront } from "../runtime/discovery"
import { type Category, type Topic, categoryHref, subcategoryHref, site } from "./catalog"

export function sectionMetadata(category: Category, page: number, sub?: Topic): Metadata {
  const topic = sub ?? category
  const title =
    topic.seoTitle || (sub ? sub.name + " — " : "") + category.name + " | Ademato Journal"
  const description =
    topic.metaDescription ||
    (sub
      ? sub.name + " from the Ademato Journal's " + category.name + " series."
      : (category.tagline ?? undefined))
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

export const articleMetadata = storefront.articleMetadata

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
        publisher: {
          "@type": "Organization",
          name: "Ademato",
          url: site,
          logo: {
            "@type": "ImageObject",
            url: site + "/optimized/logo-light.avif",
            width: 1020,
            height: 332,
          },
        },
        image: storefront.image(seo.socialImage)?.url,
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
