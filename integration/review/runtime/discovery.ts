import type { Metadata, MetadataRoute } from "next"
import type { ImageData, Story } from "../app/content"

export const site = "https://www.adematowatches.com"

// Select the audience explicitly at integration time. Neither request headers
// nor a production-mode Next build can enable indexing on the review server.
export function discovery(audience: "review" | "public") {
  const published = audience === "public"
  const origin = published ? site : process.env.REVIEW_ORIGIN || "http://127.0.0.1:3100"
  if (!published && !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin))
    throw Error("Invalid review origin")

  function image(img?: ImageData | null) {
    if (!img) return undefined
    if (!/^\/editorial-media\/(?:journal|placements)\/[a-z0-9-]+\/[a-f0-9]{32}$/.test(img.src))
      throw Error("Invalid editorial image path")
    return { url: origin + img.src, alt: img.alt, width: img.width, height: img.height }
  }

  function robots(noIndex = false) {
    return { index: published && !noIndex, follow: published }
  }

  function crawlerRules(existing: MetadataRoute.Robots): MetadataRoute.Robots {
    return published
      ? { ...existing, sitemap: site + "/sitemap.xml" }
      : { rules: { userAgent: "*", disallow: "/" } }
  }

  function articleMetadata(post: Story): Metadata {
    const { seo } = post
    const photo = image(seo.socialImage)
    const social = {
      title: seo.socialTitle,
      description: seo.socialDescription,
      images: photo ? [photo] : [],
    }
    return {
      title: seo.title,
      description: seo.description,
      alternates: { canonical: seo.canonical },
      robots: robots(seo.noIndex),
      openGraph: {
        ...social,
        type: "article",
        siteName: "Ademato",
        url: seo.canonical,
        publishedTime: post.publishedAt,
        modifiedTime: post.modifiedAt,
      },
      twitter: { ...social, card: photo ? "summary_large_image" : "summary" },
    }
  }
  return { image, robots, crawlerRules, articleMetadata }
}

export const storefront = discovery("review")
