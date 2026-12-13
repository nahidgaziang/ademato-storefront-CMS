import config from "@payload-config"
import { getPayload, type Where } from "payload"
import { headers } from "next/headers"
import { cache } from "react"
import { notFound, permanentRedirect } from "next/navigation"
import { retired } from "../collections/journal"
import type { Post } from "../payload-types"
import { journal, resolveCopy, site } from "./defaults"

export const published: Where = { _status: { equals: "published" }, archivedAt: { exists: false } }

export async function staff() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !["administrator", "editor"].includes(user.role)) notFound()
  return { payload, user }
}

export const publishedArticle = cache(async (slug: string) => {
  const { payload, user } = await staff()
  if (retired.has(slug)) permanentRedirect("/preview/journal")
  const [path] = (
    await payload.find({
      collection: "journal-paths",
      user,
      overrideAccess: false,
      depth: 0,
      where: { slug: { equals: slug } },
      limit: 1,
    })
  ).docs
  if (!path || typeof path.article !== "number") notFound()
  const doc = await payload.findByID({
    collection: "posts",
    id: path.article,
    user,
    overrideAccess: false,
    draft: false,
    disableErrors: true,
    depth: 1,
  })
  if (!doc || doc._status !== "published" || doc.archivedAt) notFound()
  if (doc.slug !== slug) permanentRedirect("/preview/journal/" + doc.slug)
  return doc
})

export function publishedSEO(doc: Post) {
  const copy = resolveCopy(doc)
  const byline = doc.author && typeof doc.author === "object" ? doc.author.name : undefined
  const image = doc.socialImage || doc.coverImage
  const origin = new URL(process.env.CMS_ORIGIN || "http://localhost:3001").origin
  const photo =
    image && typeof image === "object"
      ? {
          url: origin + "/preview/social/" + image.id + "?v=" + encodeURIComponent(image.updatedAt),
          width: 1200,
          height: 630,
          alt: doc.socialAlt?.trim() || image.alt,
        }
      : undefined
  const modified = doc.publicModifiedAt || doc.updatedAt
  const crumbs = [
    { name: "Home", item: site + "/" },
    { name: "Journal", item: journal },
  ]
  if (doc.category && typeof doc.category === "object") {
    const url = journal + "/" + doc.category.slug
    crumbs.push({ name: doc.category.name, item: url })
    if (doc.subcategory && typeof doc.subcategory === "object") {
      crumbs.push({ name: doc.subcategory.name, item: url + "/" + doc.subcategory.slug })
    }
  }
  crumbs.push({ name: doc.title, item: copy.url })
  const json = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: doc.title,
        description: copy.description,
        mainEntityOfPage: copy.canonical,
        url: copy.url,
        datePublished: doc.publishedAt || undefined,
        dateModified: modified,
        author: byline
          ? { "@type": byline === "Ademato Editorial" ? "Organization" : "Person", name: byline }
          : undefined,
        publisher: { "@type": "Organization", name: "Ademato", url: site },
        image: photo?.url,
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
  return { copy, byline, modified, photo, json }
}
